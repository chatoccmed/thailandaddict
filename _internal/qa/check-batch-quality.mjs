#!/usr/bin/env node
// check-batch-quality — Stream 9 batch acceptance gate (B1).
//
// WHY: Stream 1 will add ~3,000 deep pages × several languages. The existing gates prove the
// pages are *built* (page-coverage only checks "> 2 KB") — nothing proves they are *worth
// indexing*. A site that suddenly gains thousands of thin or near-identical pages can be judged
// thin as a whole. This gate checks ONE BATCH of new/changed content files against the whole
// existing corpus of the same language, before the control room deploys it.
//
// WHAT IT CHECKS (each one is a FAIL unless marked warn):
//   thin       body text below the minimum (TH: Thai characters · EN: words) — th/en only;
//              translations are length-checked against their twin by validate-article-twin
//   items      a ranking page with fewer than RANK_MIN real entries ("top-6 honest" is fine)
//   neardup    body too similar to another page of the same language (sampled shingles, Jaccard)
//   template   too much of the body is sentences that recur across many other pages
//   title      <title> or meta description identical to another page of the same language
//   entity     the same place already has another page (same placeId / Agoda hotel / name+city)
//   outbound   fewer than LINKS_OUT_MIN internal links to real pages, or any dead internal link
//   inbound    fewer than LINKS_IN_MIN other pages link to it (orphan risk) — source mode counts
//              committed content + public/*.html snapshots; --dist counts the real build
//   place      (warn) a non-ranking page with no `place` block (PLACE-SCHEMA-v1) — becomes a FAIL
//              when Stream 2's db/scripts/check-place.mjs exists and is wired in
//
// THRESHOLDS: the numbers in T below are PROPOSED (STREAM-9-quality.md §5, owner question Q1).
// Change them here only, in the same commit as the decision that changed them.
//
// USAGE (repo root; read-only — writes nothing unless --json is given):
//   node _internal/qa/check-batch-quality.mjs <content json files…>
//   node _internal/qa/check-batch-quality.mjs --since <git-rev>     # files Added/Modified since rev
//   node _internal/qa/check-batch-quality.mjs --all th|en [--json out.json]   # baseline, report only
//   node _internal/qa/check-batch-quality.mjs --selftest            # proves every check can go red
//   options: --dist <astro/dist dir>  count inbound links from a real build
//            --json <path>            write the full result (put it in a scratch dir, NOT the repo)
//            --only <c1,c2>           run only these checks · --quiet  print failures only
// EXIT: 0 pass · 15 batch has failures · 2 usage error

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import v8 from 'node:v8';

// A locale corpus (~7k pages with shingle indexes) needs ~4.5 GB; node's default
// heap on this Mac is ~4 GB and the gate died with "heap out of memory" on the
// first real batch (2026-12-03). Re-run ourselves once with an 8 GB heap — the
// same figure astro/package.json gives the production build.
if (v8.getHeapStatistics().heap_size_limit < 6 * 1024 ** 3 && !process.env.TA_BQ_REEXEC) {
  const r = spawnSync(process.execPath, ['--max-old-space-size=8192', ...process.execArgv, ...process.argv.slice(1)],
    { stdio: 'inherit', env: { ...process.env, TA_BQ_REEXEC: '1' } });
  process.exit(r.status ?? 1);
}

const ROOT = path.resolve(import.meta.dirname, '../..');
const CONTENT = path.join(ROOT, 'astro/src/content');
const PUBLIC = path.join(ROOT, 'astro/public');
const LOCALES = ['th', 'en', 'zh', 'ru', 'ko', 'ja', 'hi', 'he', 'ar'];
const COLLS = ['articles', 'reviews', 'roundups'];

// ── thresholds (PROPOSED — see header) ─────────────────────────────────────────
const T = {
  thinTh: 1200,          // Thai characters in the body of a non-ranking page
  thinEn: 250,           // English words in the body of a non-ranking page
  rankMin: 5,            // real entries on a ranking page
  dupFail: 0.5,          // Jaccard ≥ this vs any other page = send back (≥ 0.7 is reported as "duplicate")
  dupHard: 0.7,
  templateDocs: 10,      // a sentence found on ≥ this many OTHER pages counts as template
  templateMax: 0.15,     // max share of body characters that may be template sentences
  linksOutMin: 3,
  linksInMin: 2,
};

// ── args ───────────────────────────────────────────────────────────────────────
const argv = process.argv.slice(2);
const opt = { files: [], since: null, all: null, dist: null, json: null, only: null, quiet: false, selftest: false };
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '--since') opt.since = argv[++i];
  else if (a === '--all') opt.all = argv[++i];
  else if (a === '--dist') opt.dist = argv[++i];
  else if (a === '--json') opt.json = argv[++i];
  else if (a === '--only') opt.only = new Set(argv[++i].split(','));
  else if (a === '--quiet') opt.quiet = true;
  else if (a === '--selftest') opt.selftest = true;
  else if (a.startsWith('--')) usage(`unknown option ${a}`);
  else opt.files.push(a);
}
function usage(msg) { console.error(`check-batch-quality: ${msg}\n(see the header of this file for usage)`); process.exit(2); }
if (opt.all && !LOCALES.includes(opt.all)) usage(`--all needs a locale (${LOCALES.join('|')})`);

// ── helpers ────────────────────────────────────────────────────────────────────
const collLocale = c => (c.includes('-') ? c.split('-')[1] : 'th');
const collDir = (c, loc) => (loc === 'th' ? c : `${c}-${loc}`);
const stripHtml = s => s.replace(/<[^>]*>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim();
const norm = s => stripHtml(String(s || '')).toLowerCase().replace(/\s+/g, ' ').trim();

// keys whose string values are NOT body prose (navigation, media, ids, metadata, booking UI)
const NON_PROSE = /^(slug|type|cluster|placeId|place|href|url|src|img|image|images|icon|emoji|heroEmoji|keywords|metaDesc|ogTitle|ogDesc|twDesc|schemaDesc|title|h1|eyebrow|heroEyebrow|readTime|chips|label|width|value|score|stars|rank|rankColor|badge|badgeColor|badgeMid|badgeLoc|gallery|galleryAlts|alt|alts|toc|related|rail|quickAnswerHtml|breadcrumb|breadcrumbSchema|heroStats|compareCols|secLabel|streetAddress|addressLocality|addressCountry|priceRange|starRating|ratingCount|ratingBars|lat|lng|geo|sources|tags|mrtTag|dividerText|navReviewLabel|navReviewHref|typeEn|typeFull)$/i;
const NON_PROSE_RE = /(Href|Url|Img|Credit|Date|Label|^crumb|^region|^country|^parent|^nav|^qi|^hi[A-Z]|^booking|^agoda|^trip|^klook|^price|^heroSub|^map)/;

function bodyText(json) {
  const out = [];
  (function walk(v, key) {
    if (typeof v === 'string') { if (!key || (!NON_PROSE.test(key) && !NON_PROSE_RE.test(key))) { const t = stripHtml(v); if (t) out.push(t); } return; }
    if (Array.isArray(v)) { for (const x of v) walk(x, key); return; }
    if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { if (NON_PROSE.test(k) || NON_PROSE_RE.test(k)) continue; walk(x, k); }
  })(json, null);
  return out;
}

function links(json) {
  const set = new Set();
  (function walk(v, key) {
    if (typeof v === 'string') {
      if (key && /href|url/i.test(key) && !/\s/.test(v)) set.add(v);
      for (const m of v.matchAll(/href=["']([^"']+)["']/g)) set.add(m[1]);
      return;
    }
    if (Array.isArray(v)) { for (const x of v) walk(x, key); return; }
    if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, k);
  })(json, null);
  return set;
}

// href → internal slug, or null for external/asset/worker routes
function hrefSlug(h) {
  let s = String(h).trim();
  if (/^(mailto:|tel:|javascript:|#|data:)/i.test(s)) return null;
  const abs = s.match(/^https?:\/\/(?:www\.)?thailandaddict\.com(\/.*)?$/i);
  if (abs) s = abs[1] || '/';
  else if (/^[a-z]+:\/\//i.test(s) || s.startsWith('//')) return null;
  s = s.replace(/[?#].*$/, '').replace(/^\.?\//, '');
  const first = s.split('/')[0];
  if (LOCALES.includes(first)) s = s.slice(first.length + 1);
  if (/^(go|api|t|images|img|css|js|fonts|_proto)\//.test(s)) return null;
  if (s === '' ) return 'index';
  if (/\.[a-z0-9]+$/i.test(s) && !/\.html$/i.test(s)) return null;      // asset
  s = s.replace(/\.html$/i, '').replace(/\/$/, '');
  return s.includes('/') ? null : s;
}

function fnv(str) { let h = 0x811c9dc5; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); } return h >>> 0; }
const CHAR_LOCALES = new Set(['th', 'zh', 'ja']);
function shingles(text, loc) {
  const set = new Set();
  const t = text.toLowerCase();
  if (CHAR_LOCALES.has(loc)) {
    const s = t.replace(/[^\p{L}\p{M}\p{N}]+/gu, '');
    const k = loc === 'th' ? 20 : 8;
    for (let i = 0; i + k <= s.length; i++) { const h = fnv(s.slice(i, i + k)); if (h % 4 === 0) set.add(h); }
  } else {
    const w = t.split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);
    for (let i = 0; i + 5 <= w.length; i++) { const h = fnv(w.slice(i, i + 5).join(' ')); if (h % 4 === 0) set.add(h); }
  }
  return set;
}
function segments(parts, loc) {
  const segs = [];
  for (const p of parts) {
    const pieces = loc === 'th' ? p.split(/\s+/) : p.split(/(?<=[.!?。！？])\s+|\s*[·•|]\s*/);
    for (const x of pieces) { const n = x.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ''); if (n.length >= (loc === 'th' ? 25 : 40)) segs.push(n); }
  }
  return segs;
}
const thaiChars = s => (s.match(/[ก-๎]/g) || []).length;
const enWords = s => (s.match(/[A-Za-z][A-Za-z'’-]*/g) || []).length;

const RANK_KINDS = new Set(['restaurant', 'hotel', 'entry', 'activity', 'attraction', 'place']);
function pageKind(coll, json) {
  if (coll.startsWith('roundups')) return 'ranking';
  if (coll.startsWith('reviews')) return 'page';
  return /ranking$/.test(json.type || '') ? 'ranking' : 'page';
}
function rankItems(json) {
  if (Array.isArray(json.entries)) return json.entries.length;
  // two engines: one block per entry (`restaurant`, …) or a `ranked` block holding items[]
  return (json.blocks || []).reduce((n, b) => n + (RANK_KINDS.has(b.kind) ? 1 : b.kind === 'ranked' ? (b.items || []).length : 0), 0);
}
function entityKeys(coll, json) {
  const keys = [];
  const pid = json.placeId || json.place?.id;
  if (pid) keys.push(`place:${pid}`);
  if (coll.startsWith('reviews')) {
    const ag = String(json.bookingAgoda || '').match(/agoda\.com\/(?:[a-z-]+\/)?([^/?#]+)\/hotel\//i);
    if (ag) keys.push(`agoda:${ag[1].toLowerCase()}`);
    const hid = String(json.bookingAgoda || '').match(/[?&]hid=(\d+)/);
    if (hid) keys.push(`agoda-hid:${hid[1]}`);
    if (json.name) keys.push(`name:${norm(json.name).replace(/[^\p{L}\p{N}]+/gu, '')}|${json.cluster || ''}`);
  }
  return keys;
}

// ── corpus ─────────────────────────────────────────────────────────────────────
function readDoc(file) {
  const rel = path.relative(CONTENT, path.resolve(file)).split(path.sep);
  if (rel.length !== 2 || rel[0].startsWith('..')) return { error: `not a content file under astro/src/content/<collection>/: ${file}` };
  const [coll, base] = rel;
  if (!COLLS.includes(coll.split('-')[0]) || !base.endsWith('.json')) return { error: `not a content json: ${file}` };
  let json;
  try { json = JSON.parse(fs.readFileSync(path.resolve(file), 'utf8')); } catch (e) { return { error: `cannot parse ${file}: ${e.message}` }; }
  return makeDoc(coll, base.replace(/\.json$/, ''), json, path.relative(ROOT, path.resolve(file)));
}
function makeDoc(coll, slug, json, file) {
  const loc = collLocale(coll);
  const parts = bodyText(json);
  const body = parts.join('\n');
  return {
    coll, loc, slug: json.slug || slug, file, json, kind: pageKind(coll, json),
    parts, body, shingles: shingles(body, loc), segs: segments(parts, loc),
    title: norm(json.title), meta: norm(json.metaDesc),
    out: new Set([...links(json)].map(hrefSlug).filter(Boolean)),
    rawLinks: [...links(json)], entity: entityKeys(coll, json),
  };
}

const corpusCache = new Map();
// lean = the corpus is only compared against (batch mode): drop the parsed JSON and
// full text, keeping shingles, segments, titles, links and entity keys. Without this
// one locale alone peaked at ~4.4 GB RSS — over the default heap once a batch held
// TH + EN. --all keeps everything, because there the corpus IS the batch.
function corpus(loc, lean = false) {
  if (corpusCache.has(loc)) return corpusCache.get(loc);
  const docs = [], skipped = [];
  for (const c of COLLS) {
    const dir = path.join(CONTENT, collDir(c, loc));
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir)) {
      if (!f.endsWith('.json')) continue;
      const d = readDoc(path.join(dir, f));
      if (d.error) { skipped.push(d.error); continue; }
      if (lean) { d.json = null; d.parts = null; d.body = null; d.rawLinks = null; }
      docs.push(d);
    }
  }
  const c = { loc, docs, skipped, index: null };
  corpusCache.set(loc, c);
  return c;
}
function prepare(c) {
  if (c.index) return c;
  const index = new Map();              // shingle → doc indexes
  const segDocs = new Map();            // segment → number of docs containing it
  const titles = new Map(), metas = new Map(), entities = new Map(), inbound = new Map();
  c.docs.forEach((d, i) => {
    for (const h of d.shingles) { let a = index.get(h); if (!a) index.set(h, a = []); a.push(i); }
    for (const s of new Set(d.segs)) segDocs.set(s, (segDocs.get(s) || 0) + 1);
    if (d.title) (titles.get(d.title) || titles.set(d.title, []).get(d.title)).push(d.slug);
    if (d.meta) (metas.get(d.meta) || metas.set(d.meta, []).get(d.meta)).push(d.slug);
    for (const k of d.entity) (entities.get(k) || entities.set(k, []).get(k)).push(d.slug);
    for (const t of d.out) if (t !== d.slug) (inbound.get(t) || inbound.set(t, new Set()).get(t)).add(`content:${d.slug}`);
  });
  Object.assign(c, { index, segDocs, titles, metas, entities, inbound });
  addHubInbound(c);
  return c;
}
function publicSlugs() {
  const s = new Set(['index', 'trip', 'my-list', 'font-compare']);
  for (const loc of LOCALES) {
    const dir = loc === 'th' ? PUBLIC : path.join(PUBLIC, loc);
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir)) if (f.endsWith('.html')) s.add(f.replace(/\.html$/, ''));
  }
  return s;
}
let VALID = null;
function validSlugs() {
  if (VALID) return VALID;
  VALID = publicSlugs();
  for (const loc of LOCALES) for (const c of COLLS) {
    const dir = path.join(CONTENT, collDir(c, loc));
    if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir)) if (f.endsWith('.json')) VALID.add(f.replace(/\.json$/, ''));
  }
  return VALID;
}
function htmlLinks(file) {
  const out = new Set();
  let s; try { s = fs.readFileSync(file, 'utf8'); } catch { return out; }
  for (const m of s.matchAll(/href=["']([^"']+)["']/g)) { const t = hrefSlug(m[1]); if (t) out.add(t); }
  return out;
}
function addHubInbound(c) {
  // source mode: hub snapshots in astro/public (or <loc>/) · dist mode: every page of that locale in the build
  const base = opt.dist ? path.resolve(opt.dist) : PUBLIC;
  const dir = c.loc === 'th' ? base : path.join(base, c.loc);
  if (!fs.existsSync(dir)) return;
  const contentSlugs = new Set(c.docs.map(d => d.slug));
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith('.html')) continue;
    const from = f.replace(/\.html$/, '');
    if (!opt.dist && contentSlugs.has(from)) continue;   // source mode: content pages already counted from JSON
    for (const t of htmlLinks(path.join(dir, f))) if (t !== from) (c.inbound.get(t) || c.inbound.set(t, new Set()).get(t)).add(`${opt.dist ? 'page' : 'hub'}:${from}`);
  }
}

// ── evaluate one doc against its corpus ───────────────────────────────────────
function evaluate(d, c, batchSlugs) {
  const fails = [], warns = [], m = {};
  const on = k => !opt.only || opt.only.has(k);
  // thin / items
  if (d.kind === 'ranking') {
    m.items = rankItems(d.json);
    if (on('items') && m.items < T.rankMin) fails.push(['items', `ranking page has ${m.items} entries (min ${T.rankMin})`]);
  } else if (d.loc === 'th' || d.loc === 'en') {
    m.size = d.loc === 'th' ? thaiChars(d.body) : enWords(d.body);
    const min = d.loc === 'th' ? T.thinTh : T.thinEn;
    if (on('thin') && m.size < min) fails.push(['thin', `body ${m.size} ${d.loc === 'th' ? 'Thai characters' : 'words'} (min ${min})`]);
  }
  // near-duplicate
  if (on('neardup') && d.shingles.size >= 20) {
    const counts = new Map();
    for (const h of d.shingles) { const post = c.index.get(h); if (!post || post.length > 400) continue; for (const i of post) counts.set(i, (counts.get(i) || 0) + 1); }
    let best = 0, bestSlug = null;
    for (const [i, n] of counts) {
      const o = c.docs[i]; if (o.slug === d.slug || n < d.shingles.size * 0.1) continue;
      let inter = 0; for (const h of d.shingles) if (o.shingles.has(h)) inter++;
      const j = inter / (d.shingles.size + o.shingles.size - inter);
      if (j > best) { best = j; bestSlug = o.slug; }
    }
    m.maxSim = +best.toFixed(3); m.simTo = bestSlug;
    if (best >= T.dupFail) fails.push(['neardup', `${best >= T.dupHard ? 'duplicate of' : 'too similar to'} ${bestSlug} (Jaccard ${best.toFixed(2)}, max ${T.dupFail})`]);
  }
  // template sentences
  if (on('template') && d.segs.length) {
    // segDocs counts this page too when it is already on disk — subtract it so "other pages" is honest
    const inCorpus = c.docs.some(o => o.file === d.file);
    let tpl = 0, all = 0;
    for (const s of d.segs) { all += s.length; const n = (c.segDocs.get(s) || 0) - (inCorpus ? 1 : 0); if (n >= T.templateDocs) tpl += s.length; }
    m.template = all ? +(tpl / all).toFixed(3) : 0;
    if (m.template > T.templateMax) fails.push(['template', `${Math.round(m.template * 100)}% of the body is sentences found on ≥${T.templateDocs} other pages (max ${Math.round(T.templateMax * 100)}%)`]);
  }
  // title / meta
  if (on('title')) {
    const others = (map, key) => (key ? (map.get(key) || []).filter(s => s !== d.slug) : []);
    const ot = others(c.titles, d.title), om = others(c.metas, d.meta);
    if (!d.title) fails.push(['title', 'no title']);
    if (ot.length) fails.push(['title', `same <title> as ${ot.slice(0, 3).join(', ')}`]);
    if (om.length) fails.push(['title', `same meta description as ${om.slice(0, 3).join(', ')}`]);
  }
  // entity
  if (on('entity')) for (const k of d.entity) {
    const o = (c.entities.get(k) || []).filter(s => s !== d.slug);
    if (o.length) fails.push(['entity', `same place as ${o.slice(0, 3).join(', ')} (${k.split(':')[0]})`]);
  }
  // outbound
  if (on('outbound')) {
    const valid = validSlugs();
    const targets = [...d.out].filter(t => t !== d.slug);
    const dead = targets.filter(t => !valid.has(t) && !batchSlugs.has(t));
    m.out = targets.filter(t => t !== 'index' && !dead.includes(t)).length;
    if (dead.length) fails.push(['outbound', `dead internal link(s): ${dead.slice(0, 5).join(', ')}`]);
    if (m.out < T.linksOutMin) fails.push(['outbound', `${m.out} internal links out (min ${T.linksOutMin})`]);
  }
  // inbound
  if (on('inbound')) {
    const from = [...(c.inbound.get(d.slug) || [])].filter(x => x !== `content:${d.slug}`);
    m.in = from.length;
    if (m.in < T.linksInMin) fails.push(['inbound', `${m.in} page(s) link here (min ${T.linksInMin}) — add it to its hub / ranking page`]);
  }
  // place (warn only until Stream 2's check-place.mjs is wired in)
  if (on('place') && d.kind === 'page' && d.coll.startsWith('articles') && d.loc === 'th' && !d.json.place)
    warns.push(['place', 'no `place` block (PLACE-SCHEMA-v1) — facts cannot be verified or loaded into D1']);
  return { file: d.file, slug: d.slug, loc: d.loc, kind: d.kind, metrics: m, fails, warns };
}

// ── batch selection ────────────────────────────────────────────────────────────
function filesSince(rev) {
  const out = execFileSync('git', ['diff', '--name-only', '--diff-filter=AM', rev, '--', 'astro/src/content'], { cwd: ROOT, encoding: 'utf8' });
  return out.split('\n').filter(f => f.endsWith('.json')).map(f => path.join(ROOT, f));
}

function runBatch(docs) {
  const batchSlugs = new Set(docs.map(d => d.slug));
  const results = [];
  // One locale at a time, releasing the previous corpus: holding th + en (7k docs
  // each, with shingle indexes) in one process passed the 4 GB default heap and
  // crashed on the first real two-language batch (Nan pilot, 2026-12-03).
  let held = null;
  for (const d of [...docs].sort((a, b) => a.loc.localeCompare(b.loc))) {
    if (held && held !== d.loc) corpusCache.delete(held);
    held = d.loc;
    const c = prepare(corpus(d.loc, true));
    // a batch file that is new (not yet in the committed tree on disk) still competes with the corpus
    results.push(evaluate(d, c, batchSlugs));
  }
  return results;
}

function print(results, header) {
  const failed = results.filter(r => r.fails.length);
  console.log(`check-batch-quality — ${header}`);
  console.log(`  thresholds (PROPOSED, owner Q1): thin TH ${T.thinTh} chars / EN ${T.thinEn} words · ranking ≥${T.rankMin} · similarity <${T.dupFail} · template ≤${T.templateMax * 100}% · links out ≥${T.linksOutMin} / in ≥${T.linksInMin}${opt.dist ? ` · inbound from build ${opt.dist}` : ' · inbound from source (content + public snapshots)'}`);
  for (const r of results) {
    if (opt.quiet && !r.fails.length) continue;
    const mm = Object.entries(r.metrics).map(([k, v]) => `${k}=${v}`).join(' ');
    console.log(`  ${r.fails.length ? '✗' : '✓'} ${r.file}  [${r.kind}] ${mm}`);
    for (const [k, msg] of r.fails) console.log(`      ✗ ${k}: ${msg}`);
    for (const [k, msg] of r.warns) console.log(`      ! ${k}: ${msg}`);
  }
  const byCheck = {};
  for (const r of results) for (const [k] of r.fails) byCheck[k] = (byCheck[k] || 0) + 1;
  console.log(`\n  ${results.length} file(s) · ${failed.length} with failures${Object.keys(byCheck).length ? ' · ' + Object.entries(byCheck).map(([k, v]) => `${k} ${v}`).join(' · ') : ''}`);
  return failed.length;
}

// ── selftest: every check must be able to go red, and a healthy page must stay green ──
function selftest() {
  const c = prepare(corpus('th'));
  const pick = c.docs.find(d => d.slug === 'top10-popular-restaurants-nan') || c.docs.find(d => d.kind === 'ranking');
  const deep = c.docs.filter(d => d.kind === 'page' && d.coll === 'articles' && thaiChars(d.body) > 3000)[0];
  const clone = (d, slug, patch) => {
    const j = JSON.parse(JSON.stringify(d.json)); j.slug = slug; Object.assign(j, patch(j) || {});
    return makeDoc(d.coll, slug, j, `<selftest:${slug}>`);
  };
  const fresh = s => `ทดสอบ ${s} ${'ข้อความใหม่ไม่ซ้ำใคร'.repeat(3)} ${Date.now()}`;
  const cases = [
    { name: 'thin page', expect: 'thin', doc: clone(deep, 'zz-selftest-thin', j => ({ title: fresh('t1'), metaDesc: fresh('m1'), blocks: [{ kind: 'p', html: 'สั้นมาก' }], faq: [], intro: 'สั้น' })) },
    { name: 'copy of an existing page', expect: 'neardup', doc: clone(deep, 'zz-selftest-copy', () => ({ title: fresh('t2'), metaDesc: fresh('m2'), placeId: undefined })) },
    { name: 'same <title> as an existing page', expect: 'title', doc: clone(deep, 'zz-selftest-title', () => ({ metaDesc: fresh('m3') })) },
    { name: 'same place as an existing page', expect: 'entity', doc: clone(deep, 'zz-selftest-entity', () => ({ title: fresh('t4'), metaDesc: fresh('m4'), placeId: deep.json.placeId || 'nan-see-wat-phumin' })) },
    { name: 'dead link + no links out', expect: 'outbound', doc: clone(deep, 'zz-selftest-links', () => ({ title: fresh('t5'), metaDesc: fresh('m5'), related: [{ href: 'no-such-page-zz.html', title: 'x' }], blocks: [{ kind: 'p', html: 'x' }] })) },
    { name: 'nobody links to it', expect: 'inbound', doc: clone(deep, 'zz-selftest-orphan', () => ({ title: fresh('t6'), metaDesc: fresh('m6') })) },
    { name: 'ranking with 3 entries', expect: 'items', doc: clone(pick, 'zz-selftest-rank', j => ({ title: fresh('t7'), metaDesc: fresh('m7'), blocks: j.blocks.filter(b => !RANK_KINDS.has(b.kind)).concat(j.blocks.filter(b => RANK_KINDS.has(b.kind)).slice(0, 3)) })) },
    { name: 'page built from template sentences', expect: 'template', doc: (() => {
        const common = [...c.segDocs].filter(([, n]) => n >= T.templateDocs * 2).slice(0, 200).map(([s]) => s);
        return clone(deep, 'zz-selftest-template', () => ({ title: fresh('t8'), metaDesc: fresh('m8'), blocks: [{ kind: 'p', html: common.join(' ') }], faq: [] }));
      })() },
  ];
  let bad = 0;
  console.log('check-batch-quality --selftest (every check must go red on a known-bad page)');
  console.log(`  base pages: deep=${deep.slug} · ranking=${pick.slug}`);
  for (const k of cases) {
    const r = evaluate(k.doc, c, new Set([k.doc.slug]));
    const hit = r.fails.some(([x]) => x === k.expect);
    if (!hit) bad++;
    console.log(`  ${hit ? '✓' : '✗ MISSED'} ${k.name} → ${k.expect}${hit ? '' : `  (got: ${r.fails.map(f => f[0]).join(',') || 'nothing'})`}`);
  }
  // green control: real pages that should pass — at least one must be fully green or the gate is "always red"
  const controls = c.docs.filter(d => d.kind === 'page' && d.coll === 'articles').slice(0, 400).map(d => evaluate(d, c, new Set()));
  const green = controls.filter(r => !r.fails.length).length;
  console.log(`  ${green ? '✓' : '✗'} green control: ${green}/${controls.length} existing TH article pages pass every check`);
  if (!green) bad++;
  console.log(bad ? `\nSELFTEST FAILED (${bad})` : '\nSELFTEST PASS');
  process.exit(bad ? 15 : 0);
}

// ── main ───────────────────────────────────────────────────────────────────────
if (opt.selftest) selftest();
else {
  let results, header;
  if (opt.all) {
    const c = prepare(corpus(opt.all));
    results = c.docs.map(d => evaluate(d, c, new Set()));
    header = `baseline, every ${opt.all} page (${c.docs.length}) — report only, exit 0`;
    if (c.skipped.length) console.log(`  skipped ${c.skipped.length} unreadable: ${c.skipped.slice(0, 3).join(' | ')}`);
    const q = arr => { const s = arr.filter(x => x != null).sort((a, b) => a - b); return s.length ? [0.1, 0.25, 0.5, 0.75, 0.9].map(p => s[Math.floor(p * (s.length - 1))]).join(' / ') : '-'; };
    for (const kind of ['page', 'ranking']) {
      const rs = results.filter(r => r.kind === kind);
      console.log(`  ${kind} (${rs.length}) p10/p25/p50/p75/p90 — size ${q(rs.map(r => r.metrics.size))} · maxSim ${q(rs.map(r => r.metrics.maxSim))} · template ${q(rs.map(r => r.metrics.template))} · out ${q(rs.map(r => r.metrics.out))} · in ${q(rs.map(r => r.metrics.in))}`);
    }
    opt.quiet = true;
  } else {
    const files = [...opt.files.map(f => path.resolve(f)), ...(opt.since ? filesSince(opt.since) : [])];
    if (!files.length) usage('no files (give paths, --since <rev>, --all <loc> or --selftest)');
    const docs = [];
    for (const f of files) { const d = readDoc(f); if (d.error) { console.error(`  ✗ ${d.error}`); process.exitCode = 15; } else docs.push(d); }
    results = runBatch(docs);
    header = `batch of ${docs.length} file(s)`;
  }
  const nFail = print(results, header);
  if (opt.json) { fs.writeFileSync(opt.json, JSON.stringify({ generatedAt: new Date().toISOString(), thresholds: T, dist: opt.dist, results }, null, 1)); console.log(`  wrote ${opt.json}`); }
  if (!opt.all && nFail) { console.log('\ncheck-batch-quality: FAIL — send the batch back with the list above.'); process.exitCode = 15; }
  else if (!opt.all) console.log('\ncheck-batch-quality: PASS');
}
