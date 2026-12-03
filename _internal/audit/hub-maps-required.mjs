#!/usr/bin/env node
/* =============================================================================
   hub-maps-required.mjs — every page that had a map must still have one

   WHY (Stream 9 B3, 2026-12-03)
   live-verify-{eat,areas,hotels} compared against "before" snapshots kept in
   _internal/audit/cache/ — gitignored, so a fresh clone or another machine had
   none, and those checks quietly checked less while still printing "passed".
   This replaces that dependency with a list COMMITTED to git:
   _internal/audit/hub-maps-required.json = every page of a build that shows a
   map, with its pin count. The check fails when a listed page is gone or no
   longer shows a map. It covers more than the old snapshots did (any page that
   loses its map, not only pages that had just gained one).

   Two map forms exist in the HTML:
     · hub snapshots (gen-hubs / localize):  window.__CMAP__=[{…"la","ln"…}];</script>  (short keys)
     · Astro layouts (Roundup/Article):      <script>(function(){const pins = [{…}]
   A page counts as "has a map" when one of those arrays parses and holds ≥1
   point with numeric lat/lng.

   REGENERATE THE LIST whenever pages gain maps on purpose (e.g. Stream 1 adds a
   province) or a map is removed on purpose (e.g. pin coverage fell below the
   60 % floor in MAP-DATA-POLICY). It only READS a build; never build into a
   deploy worktree just for this:
     node _internal/audit/hub-maps-required.mjs --gen --dist <astro/dist of a build> --commit <commit that build came from>
   then commit _internal/audit/hub-maps-required.json and say why in the message.

   USAGE
     node _internal/audit/hub-maps-required.mjs                 # check <repo>/astro/dist
     node _internal/audit/hub-maps-required.mjs --dist <dir>    # check another build (read-only)
     node _internal/audit/hub-maps-required.mjs --live [--sample N] [--delay ms]
                                     # check the live site: N random listed pages (default 120),
                                     # one request at a time, 300 ms apart — never a burst
     node _internal/audit/hub-maps-required.mjs --gen --dist <dir> --commit <sha>
     node _internal/audit/hub-maps-required.mjs --selftest      # proves the check goes red
   EXIT: 0 pass · 1 a listed page lost its map / is gone · 2 usage or list missing
   ========================================================================== */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const LIST = process.env.TA_MAPS_LIST || path.join(HERE, 'hub-maps-required.json');
const SITE = 'https://thailandaddict.com';
const argv = process.argv.slice(2);
const has = f => argv.includes(f);
const arg = (f, d) => { const i = argv.indexOf(f); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const LOCALES = new Set(['en', 'zh', 'ru', 'ko', 'ja', 'hi', 'he', 'ar']);

/* Read the JSON array that starts at `start` (the '['), respecting strings. */
function arrayAt(s, start) {
  let depth = 0, inStr = false, esc = false;
  for (let i = start; i < s.length; i++) {
    const c = s[i];
    if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true;
    else if (c === '[') depth++;
    else if (c === ']' && --depth === 0) return s.slice(start, i + 1);
  }
  return null;
}
/** Number of map points on a page, or 0 when it shows no (readable) map. */
export function mapPoints(html) {
  for (const marker of ['window.__CMAP__=', 'const pins = ']) {
    let at = html.indexOf(marker);
    while (at >= 0) {
      const b = html.indexOf('[', at + marker.length);
      if (b === at + marker.length) {
        const raw = arrayAt(html, b);
        try {
          const arr = JSON.parse(raw);
          // +null === 0 and +'' === 0, so a bare Number.isFinite(+v) counts a pin with no coordinates
          const num = v => (typeof v === 'number' || (typeof v === 'string' && v.trim() !== '')) && Number.isFinite(+v);
          const n = Array.isArray(arr) ? arr.filter(p => p && num(p.lat ?? p.la) && num(p.lng ?? p.ln)).length : 0;
          if (n > 0) return n;
        } catch { /* fall through to the next occurrence */ }
      }
      at = html.indexOf(marker, at + 1);
    }
  }
  return 0;
}
const keyOf = rel => { const p = rel.replace(/\.html$/, '').split('/'); return p.length > 1 && LOCALES.has(p[0]) ? `${p[0]}:${p.slice(1).join('/')}` : `th:${p.join('/')}`; };
const relOf = key => { const [loc, page] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)]; return (loc === 'th' ? '' : loc + '/') + page + '.html'; };
const urlOf = key => SITE + '/' + relOf(key).replace(/\.html$/, '').replace(/^index$/, '');

function walk(dir, base = '', out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = base ? base + '/' + e.name : e.name;
    if (e.isDirectory()) { if (!/^(_astro|_proto|images|img|css|js|fonts|feeds|data)$/.test(e.name)) walk(path.join(dir, e.name), rel, out); }
    else if (e.name.endsWith('.html')) out.push(rel);
  }
  return out;
}

/* ---------------- --gen ---------------- */
function gen(dist, commit) {
  if (!commit) { console.error('--gen needs --commit <sha of the commit the build came from>'); process.exit(2); }
  let full = commit, date = null;
  try {
    full = execFileSync('git', ['rev-parse', commit], { cwd: ROOT, encoding: 'utf8' }).trim();
    date = execFileSync('git', ['log', '-1', '--format=%cI', full], { cwd: ROOT, encoding: 'utf8' }).trim();
  } catch { console.error(`unknown commit ${commit}`); process.exit(2); }
  const pages = {};
  for (const rel of walk(dist).sort()) {
    const n = mapPoints(fs.readFileSync(path.join(dist, rel), 'utf8'));
    if (n > 0) pages[keyOf(rel)] = n;
  }
  const out = {
    what: 'Every page of the build below that shows a map (hub __CMAP__ or layout pins), with its point count. hub-maps-required.mjs fails when a listed page is gone or shows no map.',
    sourceCommit: full, sourceCommitDate: date, generatedAt: new Date().toISOString(),
    howToRegenerate: 'node _internal/audit/hub-maps-required.mjs --gen --dist <astro/dist of a build> --commit <commit that build came from> — read-only on the build; commit this file with the reason (new province, map removed on purpose, …)',
    count: Object.keys(pages).length, pages,
  };
  const dest = arg('--out', LIST);
  fs.writeFileSync(dest, JSON.stringify(out, null, 1) + '\n');
  console.log(`wrote ${path.relative(ROOT, dest) || dest} — ${out.count} pages with a map, from ${full.slice(0, 8)} (${date})`);
}

/* ---------------- check ---------------- */
function loadList() {
  if (!fs.existsSync(LIST)) { console.error(`✗ list missing: ${LIST} — it is committed to git; regenerate with --gen (see header)`); process.exit(2); }
  return JSON.parse(fs.readFileSync(LIST, 'utf8'));
}
async function check() {
  const list = loadList();
  const keys = Object.keys(list.pages);
  console.log(`hub-maps-required — ${keys.length} pages from ${list.sourceCommit.slice(0, 8)} (${list.sourceCommitDate}) must still show a map`);
  const fails = [];
  let checked = 0;
  if (has('--live')) {
    const n = Math.min(+arg('--sample', 120), keys.length), delay = +arg('--delay', 300);
    const pick = [...keys].sort(() => Math.random() - 0.5).slice(0, n);
    for (const k of pick) {
      let body = '', status = 0;
      try {
        const r = await fetch(urlOf(k) + '?mapcheck=' + Date.now(), { headers: { 'User-Agent': 'thailandaddict-live-verify/1.0', 'Sec-Fetch-Mode': 'navigate', 'Cache-Control': 'no-cache' }, redirect: 'manual', signal: AbortSignal.timeout(30000) });
        status = r.status; body = status === 200 ? await r.text() : '';
      } catch (e) { status = 'ERR ' + e.message; }
      checked++;
      if (status !== 200) fails.push(`${urlOf(k)} → ${status}`);
      else if (!mapPoints(body)) fails.push(`${urlOf(k)} → 200 but no map (had ${list.pages[k]} points)`);
      await new Promise(r => setTimeout(r, delay));
    }
    console.log(`  live sample: ${checked} of ${keys.length} pages, ${delay} ms apart`);
  } else {
    const dist = path.resolve(arg('--dist', path.join(ROOT, 'astro', 'dist')));
    if (!fs.existsSync(dist)) { console.error(`✗ no build at ${dist}`); process.exit(2); }
    for (const k of keys) {
      const f = path.join(dist, relOf(k));
      checked++;
      if (!fs.existsSync(f)) { fails.push(`${relOf(k)} is gone from the build (had a map with ${list.pages[k]} points)`); continue; }
      if (!mapPoints(fs.readFileSync(f, 'utf8'))) fails.push(`${relOf(k)} no longer shows a map (had ${list.pages[k]} points)`);
    }
    console.log(`  build: ${dist} · ${checked} listed pages read`);
  }
  for (const f of fails.slice(0, 30)) console.log('  ✗ ' + f);
  if (fails.length > 30) console.log(`  … and ${fails.length - 30} more`);
  if (fails.length) {
    console.log(`\n${fails.length} check(s) failed · ${checked - fails.length} passed`);
    console.log('If a page lost its map ON PURPOSE (merged, removed, pins below the 60 % floor), regenerate the list — see the header of this script.');
    process.exit(1);
  }
  console.log(`\nall ${checked} checks passed`);
}

/* ---------------- --selftest ---------------- */
function selftest() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'maps-required-'));
  const dist = path.join(tmp, 'dist'), list = path.join(tmp, 'list.json');
  const W = (rel, body) => { fs.mkdirSync(path.dirname(path.join(dist, rel)), { recursive: true }); fs.writeFileSync(path.join(dist, rel), body); };
  const HUB = '<script>window.__CMAP__=[{"t":"e","n":"a;b","la":18.77,"ln":100.77},{"n":"c","la":18.8,"ln":100.8}];</script>';
  const LAYOUT = '<script>(function(){const pins = [{"rank":"1","name":"x ] y","lat":13.7,"lng":100.5}];\nvar map = L.map(\'rmap\')})()</script>';
  const run = (...a) => spawnSync(process.execPath, [fileURLToPath(import.meta.url), ...a], { env: { ...process.env, TA_MAPS_LIST: list }, encoding: 'utf8' });
  const results = [];
  const expect = (name, r, want) => { const ok = r.status === want; results.push(ok); console.log(`  ${ok ? '✓' : '✗'} ${name}${ok ? '' : `  (exit ${r.status}, want ${want})\n${r.stdout}${r.stderr}`}`); };
  try {
    W('city-nan.html', HUB); W('en/city-nan.html', HUB); W('top10-hotels-nan.html', LAYOUT); W('about.html', '<p>no map</p>');
    W('zh/x.html', '<script>window.__CMAP__=[];</script>');                 // empty map = no map
    const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
    const g = run('--gen', '--dist', dist, '--commit', head, '--out', list);
    const L = JSON.parse(fs.readFileSync(list, 'utf8'));
    expect('gen lists exactly the 3 pages with a map (both map forms, empty map ignored)', { status: JSON.stringify(Object.keys(L.pages).sort()) === JSON.stringify(['en:city-nan', 'th:city-nan', 'th:top10-hotels-nan']) && L.sourceCommit === head && g.status === 0 ? 0 : 1 }, 0);
    expect('clean build → pass', run('--dist', dist), 0);
    W('en/city-nan.html', '<p>map removed</p>');
    expect('listed hub page without its map → FAIL', run('--dist', dist), 1);
    W('en/city-nan.html', HUB);
    W('top10-hotels-nan.html', LAYOUT.replace('"lat":13.7', '"lat":null'));
    expect('layout map whose pins have no coordinates → FAIL', run('--dist', dist), 1);
    W('top10-hotels-nan.html', LAYOUT);
    fs.rmSync(path.join(dist, 'city-nan.html'));
    expect('listed page gone from the build → FAIL', run('--dist', dist), 1);
    W('city-nan.html', HUB);
    expect('restored → pass again', run('--dist', dist), 0);
    W('en/city-nan.html', HUB.replace(/"la":[0-9.]+/g, '"la":null'));
    expect('hub map whose points lost "la" → FAIL', run('--dist', dist), 1);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  const bad = results.filter(x => !x).length;
  console.log(bad ? `hub-maps-required --selftest: ${bad} FAILED` : `hub-maps-required --selftest: ALL ${results.length} PASS`);
  process.exit(bad ? 1 : 0);
}

if (has('--selftest')) selftest();
else if (has('--gen')) gen(path.resolve(arg('--dist', path.join(ROOT, 'astro', 'dist'))), arg('--commit', null));
else await check();
