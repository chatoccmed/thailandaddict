#!/usr/bin/env node
// ingest.mjs — build the local ta_content SQLite from the repo (Stream 2 · backlog #6).
//
//   node db/scripts/ingest.mjs [--province nan ...] [--out db/out/ta_content.sqlite] [--today YYYY-MM-DD]
//                              [--places-root _internal/places] [--content-root astro/src/content] [--json]
//
// What it does, in order:
//   1. runs db/scripts/check-place.mjs on the chosen province folders. Any error → stop, write nothing
//      (exit 1). Confidence is NOT computed here: it is taken from the checker's output, so the checker
//      stays the one place that decides confidence (PLACE-SCHEMA §7).
//   2. creates a fresh database from db/schema/00*.sql (01xx = ta_user, never mixed in).
//   3. loads provinces, places, i18n (th/en), ids, contacts, images, sources, facts (+ fact_sources),
//      hours, search rows, ranked lists (cards with placeId), meta.
//   4. checks the result: PRAGMA foreign_key_check, every place row has a fact for status.
//
// The output (db/out/) is gitignored: it is rebuilt from the repo, never edited by hand. Nothing is sent to
// Cloudflare — creating D1 and loading it there is a separate, owner-approved step (backlog #10).
// Needs Node ≥ 22.13 (node:sqlite, built in). Exit 0 = ok · 1 = checker or load error · 2 = bad usage.
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { TTL, recheckDate } from './lib/confidence.mjs';   // one TTL table, shared with check-place.mjs

const ROOT = path.resolve(import.meta.dirname, '../..');
const args = process.argv.slice(2);
const opts = (f) => args.flatMap((a, i) => (a === f && args[i + 1] ? [args[i + 1]] : []));
const opt = (f, d) => opts(f)[0] ?? d;
const JSON_OUT = args.includes('--json');
const TODAY = opt('--today', new Date().toISOString().slice(0, 10));
const PLACES_ROOT = path.resolve(ROOT, opt('--places-root', '_internal/places'));
const CONTENT_ROOT = path.resolve(ROOT, opt('--content-root', 'astro/src/content'));
const OUT = path.resolve(ROOT, opt('--out', 'db/out/ta_content.sqlite'));
const LOCALES = ['th', 'en', 'zh', 'ru', 'ko', 'ja', 'hi', 'he', 'ar'];
if (!/^\d{4}-\d{2}-\d{2}$/.test(TODAY)) { console.error('--today must be YYYY-MM-DD'); process.exit(2); }
if (!fs.existsSync(PLACES_ROOT)) { console.error(`places root not found: ${PLACES_ROOT}`); process.exit(2); }

let provinces = opts('--province');
if (!provinces.length) provinces = fs.readdirSync(PLACES_ROOT).filter((d) => fs.statSync(path.join(PLACES_ROOT, d)).isDirectory()).sort();
for (const p of provinces) if (!fs.existsSync(path.join(PLACES_ROOT, p))) { console.error(`no folder ${path.join(PLACES_ROOT, p)}`); process.exit(2); }

const log = (...a) => { if (!JSON_OUT) console.log(...a); };
const rel = (p) => path.relative(ROOT, p);

// ── 1. checker gate ─────────────────────────────────────────────────────────────────
// --no-pages only when the places root is not the repo's own (tests); the real run also checks that
// every page named in pages.th/en carries the same placeId.
const checkArgs = [path.join(import.meta.dirname, 'check-place.mjs'), ...provinces.map((p) => path.join(PLACES_ROOT, p)), '--json', '--today', TODAY];
if (PLACES_ROOT !== path.join(ROOT, '_internal/places')) checkArgs.push('--no-pages');
let report;
try { report = JSON.parse(execFileSync(process.execPath, checkArgs, { encoding: 'utf8', maxBuffer: 64 << 20 })); }
catch (e) {
  try { report = JSON.parse(e.stdout); } catch { console.error('check-place.mjs did not run:', e.message); process.exit(1); }
}
if (report.errors > 0) {
  console.error(`check-place.mjs found ${report.errors} error(s) — nothing ingested. Fix them first:`);
  for (const f of report.files) for (const e of f.errors) console.error(`  ${f.file}: [${e.code}] ${e.msg}`);
  for (const g of report.global) console.error(`  [${g.code}] ${g.msg}`);
  process.exit(1);
}
const computedById = new Map(report.files.map((f) => [f.id, f.computed]));

// ── helpers ─────────────────────────────────────────────────────────────────────────
const DOW = { mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6, sun: 7 };
const METHOD = { desk: 'page-sourced', 'owner-reply': 'venue-reply', field: 'field-check', 'user-report': 'user-report' };
const FILTER_COL = { halal: 'f_halal', vegetarian: 'f_vegetarian', vegan: 'f_vegan', kidFriendly: 'f_kids', accessible: 'f_accessible', petFriendly: 'f_pets' };
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const toMin = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
// every repo file the database is built from, by repo path → text. Its hash is the data version, so the same
// data always gets the same version (the API's ETag) whatever commit the checkout is on.
const inputs = new Map();
const readJson = (p) => { try { const t = fs.readFileSync(p, 'utf8'); const j = JSON.parse(t); inputs.set(rel(p), t); return j; } catch { return null; } };
const without = (o, ...keys) => { const c = { ...o }; for (const k of keys) delete c[k]; return c; };
// page titles carry display markup ('10 Top Attractions<br>in <span class="hi">Nan</span>'); the API serves plain text
const ENT = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ' };
// A <br> becomes a space, except next to Chinese/Japanese/Korean text, which is written without spaces.
const CJK = /[぀-ヿ㐀-鿿가-힯＀-￯]/;
const plainText = (s) => String(s).replace(/<[^>]*>/g, (tag) => (/^<br\b/i.test(tag) ? '\u0000' : ''))
  .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (m) => ENT[m])
  .replace(/\s*\u0000\s*/g, (m, at, str) => (CJK.test(str[at - 1] || '') || CJK.test(str[at + m.length] || '') ? '' : ' '))
  .replace(/\s+/g, ' ').trim();
// licence named at the end of a card credit: 'ภาพโดย X / Wikimedia Commons (CC BY-SA 3.0)' → 'CC BY-SA 3.0'
// Seen across the site's cards: (CC BY-SA 4.0) (CC0) (Public domain) (สาธารณสมบัติ) (PD). Anything else in the
// brackets — (Flickr) (เว็บไซต์ทางการ) a person's name — is not a licence → null (the image still has its credit).
function licenseOf(credit) {
  const t = (String(credit || '').match(/\(([^()]*)\)\s*$/) || [])[1]?.trim();
  if (!t) return null;
  if (/^CC(?:0|[ -])/i.test(t)) return t;
  if (/public domain|สาธารณสมบัติ|^PD$/i.test(t)) return 'Public domain';
  return null;
}
const locDir = (type, loc) => (loc === 'th' ? type : `${type}-${loc}`);
const urlPath = (loc, slug) => (loc === 'th' ? `/${slug}` : `/${loc}/${slug}`);
function findPage(loc, slug) {
  for (const t of ['articles', 'reviews', 'roundups']) {
    const p = path.join(CONTENT_ROOT, locDir(t, loc), slug + '.json');
    if (fs.existsSync(p)) return { file: p, json: readJson(p) };
  }
  return null;
}
// next re-check date: lib/confidence.mjs recheckDate() (same window as the confidence rule)
const expiresAt = (field, srcIds, sourcesById) => recheckDate(field, srcIds, sourcesById, TODAY);

// ── 2. fresh database ───────────────────────────────────────────────────────────────
fs.mkdirSync(path.dirname(OUT), { recursive: true });
for (const ext of ['', '-wal', '-shm', '-journal']) fs.rmSync(OUT + ext, { force: true });
const db = new DatabaseSync(OUT);
const schemaDir = path.join(ROOT, 'db/schema');
const ddl = fs.readdirSync(schemaDir).filter((f) => /^00\d\d_.*\.sql$/.test(f)).sort();   // 01xx = ta_user: never here
for (const f of ddl) { const t = fs.readFileSync(path.join(schemaDir, f), 'utf8'); inputs.set(rel(path.join(schemaDir, f)), t); db.exec(t); }
db.exec('PRAGMA foreign_keys = ON');

const all = (sql, ...p) => db.prepare(sql).all(...p);
const one = (sql, ...p) => db.prepare(sql).get(...p);
const ins = (table, cols) => db.prepare(`INSERT INTO ${table} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`);
const q = {
  province: ins('provinces', ['slug', 'kind', 'lat', 'lng']),
  name: ins('i18n_names', ['entity', 'key', 'locale', 'name']),
  place: ins('places', ['id', 'category', 'subcategory', 'province', 'status', 'lat', 'lng', 'price_level', 'f_halal', 'f_vegetarian', 'f_kids', 'f_accessible', 'f_vegan', 'f_pets', 'confidence', 'source_count', 'verified_at', 'hero_img', 'content_ref', 'schema_ver', 'updated_at']),
  i18n: ins('place_i18n', ['place_id', 'locale', 'name', 'address', 'district', 'zone', 'summary', 'url_path']),
  ext: ins('place_external_ids', ['place_id', 'system', 'ext_id']),
  contact: ins('place_contacts', ['place_id', 'phone', 'website', 'facebook', 'instagram', 'line']),
  image: ins('place_images', ['place_id', 'pos', 'src', 'alt', 'credit', 'credit_href', 'license']),
  source: ins('sources', ['id', 'type', 'tier', 'publisher', 'url', 'seen_at', 'posted_at', 'quote']),
  fact: db.prepare('INSERT INTO facts (place_id, field, value, method, confidence, verified_at, expires_at) VALUES (?,?,?,?,?,?,?) RETURNING id'),
  factSrc: ins('fact_sources', ['fact_id', 'source_id']),
  hours: db.prepare('INSERT OR IGNORE INTO hours (place_id, dow, open_min, close_min) VALUES (?,?,?,?)'),
  search: ins('place_search', ['place_id', 'locale', 'name', 'address', 'summary']),
  list: ins('lists', ['id', 'province', 'kind', 'updated_at']),
  listI18n: ins('list_i18n', ['list_id', 'locale', 'title', 'url_path']),
  listItem: ins('list_items', ['list_id', 'rank', 'place_id', 'card_name']),
  meta: ins('meta', ['k', 'v']),
  partner: ins('partners', ['id', 'name', 'kind', 'link_mode', 'status', 'app_use', 'terms_url', 'terms_checked_at', 'disclosure_key']),
};

// category labels (small, fixed; the app shows these as filter chips)
const CAT_NAMES = { eat: ['ร้านอาหาร', 'Restaurants'], cafe: ['คาเฟ่', 'Cafés'], see: ['ที่เที่ยว', 'Things to see'], shop: ['ช้อปปิ้ง', 'Shopping'], stay: ['ที่พัก', 'Places to stay'], kids: ['เที่ยวกับเด็ก', 'With kids'] };

const stats = { partners: 0, provinces: 0, places: 0, facts: 0, sources: 0, hours: 0, lists: 0, listItems: 0, listItemsLinked: 0, search: 0, images: 0 };
const warnings = [];
const provinceCoords = readJson(path.join(ROOT, '_internal/province-coords.json')) || {};

db.exec('BEGIN');
try {
  for (const [k, [th, en]] of Object.entries(CAT_NAMES)) { q.name.run('category', k, 'th', th); q.name.run('category', k, 'en', en); }

  // ── 3a. provinces (town centre is for distance only — never copied onto a place) ──
  for (const p of provinces) {
    const c = provinceCoords[p];
    q.province.run(p, 'province', c?.lat ?? null, c?.lng ?? null);
    stats.provinces++;
  }

  // ── 3b. places ──
  const placeIds = new Set();
  for (const prov of provinces) {
    const dir = path.join(PLACES_ROOT, prov);
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) {
      const p = readJson(path.join(dir, f));
      const comp = computedById.get(p.id);
      if (!comp) throw new Error(`${f}: checker returned no computed confidence`);
      const fc = comp.fieldConfidence || {}, fv = comp.fieldVerifiedAt || {};
      const sourcesById = new Map((p.sources || []).map((s) => [s.id, s]));
      const publishers = new Set((p.sources || []).filter((s) => s.tier !== 'E').map((s) => s.publisher));

      // pages: TH page gives summary + hero image for both locales' cards
      const pages = {};
      for (const loc of ['th', 'en']) if (p.pages?.[loc]) pages[loc] = findPage(loc, p.pages[loc]);
      const thPage = pages.th?.json;
      const geoOk = p.geo && ['poi', 'site'].includes(p.geo.precision);   // checker already enforces; belt and braces
      const fval = (k) => p.filters?.[k]?.v || 'unknown';

      q.place.run(p.id, p.category, p.subcategory ?? null, prov, p.status?.v || 'unknown',
        geoOk ? p.geo.lat : null, geoOk ? p.geo.lng : null, p.price?.level ?? null,
        fval('halal'), fval('vegetarian'), fval('kidFriendly'), fval('accessible'), fval('vegan'), fval('petFriendly'),
        comp.confidence, publishers.size, p.verifiedAt ?? null, null /* hero_img: set from place_images after lists load */,
        rel(path.join(dir, f)), p.schema, p.verifiedAt || TODAY);
      placeIds.add(p.id);
      stats.places++;

      for (const loc of ['th', 'en']) {
        const name = p.name?.[loc];
        if (!name) continue;
        const page = pages[loc]?.json;
        const summary = page?.metaDesc ?? null;
        q.i18n.run(p.id, loc, name, p.address?.[loc] ?? null, p.district?.[loc] ?? null, p.zone?.[loc] ?? null, summary,
          pages[loc] ? urlPath(loc, p.pages[loc]) : null);
        q.search.run(p.id, loc, [name, loc === 'th' ? p.name?.local : null].filter(Boolean).join(' · '), p.address?.[loc] ?? '', summary ?? '');
        stats.search++;
      }

      const ext = { ...(p.externalIds || {}) };
      if (p.bookable?.agodaHid) ext.agoda_hid = p.bookable.agodaHid;
      const SYS = { googlePlaceId: 'google_place_id' };
      for (const [k, v] of Object.entries(ext)) if (v != null && v !== '') q.ext.run(p.id, SYS[k] || k, String(v));

      if (isObj(p.contact) && Object.values(p.contact).some(Boolean)) {
        const c = p.contact;
        q.contact.run(p.id, c.phone ?? null, c.website ?? null, c.facebook ?? null, c.instagram ?? null, c.line ?? null);
      }
      // images: credited only (the credit + licence must travel with the picture into the app).
      // The page hero first, then media[] from the place file; list-card photos are added in 3c.
      let pos = 0;
      const imgs = [thPage?.heroImg ? { src: thPage.heroImg, alt: thPage.h1 ? plainText(thPage.h1) : null, credit: thPage.heroCredit, creditHref: thPage.heroCreditHref } : null, ...(p.media || [])];
      const seenImg = new Set();
      for (const m of imgs) {
        if (!m?.src || seenImg.has(m.src)) continue;
        seenImg.add(m.src);
        if (!m.credit) { warnings.push(`${p.id}: image ${m.src} has no credit → not loaded`); continue; }
        q.image.run(p.id, pos++, m.src, m.alt ?? null, m.credit, m.creditHref ?? null, m.license ?? licenseOf(m.credit));
        stats.images++;
      }

      for (const s of p.sources || []) {
        q.source.run(`${p.id}#${s.id}`, s.type, s.tier, s.publisher, s.url ?? null, s.seenAt, s.postedAt ?? null, s.quote ?? null);
        stats.sources++;
      }

      // facts: one row per field that has a value (a block whose only content is v:'unknown' and no src is skipped)
      const facts = [];
      for (const k of ['status', 'geo', 'hours', 'price', 'food', 'visit']) if (isObj(p[k])) facts.push([k, p[k]]);
      for (const grp of ['filters', 'practical']) for (const [k, v] of Object.entries(p[grp] || {})) {
        if (isObj(v) && (v.v !== 'unknown' || v.src?.length)) facts.push([`${grp}.${k}`, v]);
      }
      const method = METHOD[p.method] || 'page-sourced';
      for (const [field, block] of facts) {
        const src = block.src || [];
        const { id } = q.fact.get(p.id, field, JSON.stringify(without(block, 'src')), src.length ? method : 'legacy-unsourced',
          fc[field] || 'unknown', fv[field] ?? null, expiresAt(field, src, sourcesById));
        for (const s of new Set(src)) q.factSrc.run(id, `${p.id}#${s}`);
        stats.facts++;
      }

      for (const row of p.hours?.weekly || []) {
        for (const d of row.d) { q.hours.run(p.id, DOW[d], toMin(row.open), toMin(row.close)); stats.hours++; }
      }
    }
  }

  // ── 3c. ranked lists: TH articles/roundups whose blocks carry placeId + rank ──
  const KIND = [[/cafes?/, 'cafes'], [/restaurants?/, 'restaurants'], [/attractions?|things-to-do/, 'attractions'], [/kids|family/, 'kids'], [/activit/, 'activities'], [/hotels?/, 'hotels-popular']];
  for (const type of ['articles', 'roundups']) {
    const dir = path.join(CONTENT_ROOT, type);
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) {
      const raw = fs.readFileSync(path.join(dir, f), 'utf8');
      if (!raw.includes('"placeId"')) continue;
      const j = JSON.parse(raw);
      const cards = (j.blocks || []).filter((b) => isObj(b) && b.rank != null && b.name);
      const linked = cards.filter((b) => b.placeId);
      if (!linked.length) continue;
      // the list belongs to the province of its linked places; skip lists outside this ingest
      const provs = new Set(linked.map((b) => b.placeId.split('-')[0]));
      const prov = [...provs].find((x) => provinces.includes(x));
      if (!prov) continue;
      const slug = f.replace(/\.json$/, '');
      inputs.set(rel(path.join(dir, f)), raw);
      const kind = (KIND.find(([re]) => re.test(slug)) || [null, 'other'])[1];
      q.list.run(slug, prov, kind, j.modifiedDate || j.publishedDate || null);
      stats.lists++;
      for (const loc of LOCALES) {
        const tj = loc === 'th' ? j : readJson(path.join(CONTENT_ROOT, locDir(type, loc), f));
        if (tj?.h1 || tj?.title) q.listI18n.run(slug, loc, plainText(tj.h1 || tj.title), urlPath(loc, slug));
      }
      const seen = new Set();
      for (const b of cards) {
        const rank = Number(b.rank);
        if (seen.has(rank)) { warnings.push(`${slug}: rank ${rank} appears twice — second card skipped`); continue; }
        seen.add(rank);
        let pid = b.placeId || null;
        if (pid && !placeIds.has(pid)) { warnings.push(`${slug} rank ${rank}: placeId ${pid} has no place file in this ingest → stored as unlinked`); pid = null; }
        q.listItem.run(slug, rank, pid, String(b.name));
        stats.listItems++; if (pid) stats.listItemsLinked++;
        // card photos (libImg + gallery) are credited images the site already shows for this place → place_images.
        // Only credited ones: an image with no credit line cannot carry its licence into the app.
        if (pid) {
          const have = new Set(all('SELECT src FROM place_images WHERE place_id = ?', pid).map((r) => r.src));
          let pos = one('SELECT coalesce(max(pos) + 1, 0) n FROM place_images WHERE place_id = ?', pid).n;
          const imgs = [b.libImg ? { src: b.libImg, credit: b.libCredit, creditHref: b.libCreditHref } : null, ...(Array.isArray(b.gallery) ? b.gallery : [])];
          for (const m of imgs) {
            if (!m?.src || have.has(m.src)) continue;
            if (!m.credit) { warnings.push(`${slug} rank ${rank}: image ${m.src} has no credit → not loaded`); continue; }
            q.image.run(pid, pos++, m.src, null /* alt: the exporter uses the place name in the served locale */, m.credit, m.creditHref ?? null, licenseOf(m.credit));
            have.add(m.src); stats.images++;
          }
        }
      }
    }
  }

  // card image for every place = its first credited image (denormalised for list queries)
  db.exec('UPDATE places SET hero_img = (SELECT src FROM place_images i WHERE i.place_id = places.id ORDER BY pos LIMIT 1)');

  // ── 3c2. partners (db/seed/partners.json, written by Stream 7 · API-v1 §6.13). Only the `partners` array is
  // data; top-level keys starting with "_" are notes. The 0003 CHECKs (insurance held, link modes…) apply as rows go in.
  const seedPartners = readJson(path.join(path.resolve(ROOT, opt('--seed-root', 'db/seed')), 'partners.json'));
  if (seedPartners) {
    if (!Array.isArray(seedPartners.partners)) throw new Error('db/seed/partners.json: no "partners" array');
    for (const r of seedPartners.partners) {
      const extra = Object.keys(r).filter((k) => !['id', 'name', 'kind', 'link_mode', 'status', 'app_use', 'terms_url', 'terms_checked_at', 'disclosure_key'].includes(k));
      if (extra.length) throw new Error(`partners.json ${r.id}: unknown key(s) ${extra.join(', ')}`);
      try { q.partner.run(r.id, r.name, r.kind, r.link_mode, r.status ?? 'pending', r.app_use ?? 'unknown', r.terms_url ?? null, r.terms_checked_at ?? null, r.disclosure_key ?? 'aff.generic'); }
      catch (e) { throw new Error(`partners.json ${r.id}: ${e.message}`); }
      stats.partners++;
    }
  }

  // ── 3d. meta ──
  let sha = 'unknown';
  try { sha = execFileSync('git', ['-C', ROOT, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim(); } catch { /* not a checkout */ }
  const h = crypto.createHash('sha256');
  for (const k of [...inputs.keys()].sort()) h.update(k + '\0' + inputs.get(k) + '\0');
  const dataVersion = `${TODAY}.${h.digest('hex').slice(0, 10)}`;   // date the confidence was computed for + data hash
  for (const [k, v] of Object.entries({ data_version: dataVersion, ingested_at: new Date().toISOString(), git_sha: sha, today: TODAY, provinces: JSON.stringify(provinces), schema_files: JSON.stringify(ddl), input_files: String(inputs.size) })) q.meta.run(k, v);
  stats.dataVersion = dataVersion;
  db.exec('COMMIT');
} catch (e) {
  db.exec('ROLLBACK');
  db.close();
  for (const ext of ['', '-wal', '-shm', '-journal']) fs.rmSync(OUT + ext, { force: true });
  console.error('ingest failed, nothing written:', e.message);
  process.exit(1);
}

// ── 4. self-check ───────────────────────────────────────────────────────────────────
const problems = [];
const fk = db.prepare('PRAGMA foreign_key_check').all();
if (fk.length) problems.push(`foreign_key_check: ${fk.length} broken reference(s) ${JSON.stringify(fk.slice(0, 3))}`);
const noStatus = db.prepare("SELECT id FROM places WHERE id NOT IN (SELECT place_id FROM facts WHERE field='status')").all();
if (noStatus.length) problems.push(`places without a status fact: ${noStatus.map((r) => r.id).join(', ')}`);
const sourcedNoLink = db.prepare("SELECT place_id, field FROM facts WHERE method <> 'legacy-unsourced' AND id NOT IN (SELECT fact_id FROM fact_sources)").all();
if (sourcedNoLink.length) problems.push(`facts marked sourced but with no source rows: ${sourcedNoLink.length}`);
// offers use one polymorphic target (0003_offers.sql), so SQL cannot check it: every live offer must point at
// something that exists in this database
const CHECKLIST = ['esim', 'insurance', 'airport-transfer', 'car'];
const orphanOffers = db.prepare(`SELECT id, target_kind, target_id FROM offers WHERE status = 'live' AND NOT (
  (target_kind = 'place' AND target_id IN (SELECT id FROM places)) OR (target_kind = 'leg' AND target_id IN (SELECT id FROM legs))
  OR (target_kind = 'province' AND target_id IN (SELECT slug FROM provinces)) OR (target_kind = 'checklist' AND target_id IN (${CHECKLIST.map(() => '?').join(',')})))`).all(...CHECKLIST);
if (orphanOffers.length) problems.push(`offers pointing at nothing: ${orphanOffers.map((o) => `${o.id} → ${o.target_kind}:${o.target_id}`).join(', ')}`);
db.exec('PRAGMA optimize');
db.close();

const bytes = fs.statSync(OUT).size;
if (JSON_OUT) console.log(JSON.stringify({ out: rel(OUT), bytes, stats, warnings, problems }, null, 2));
else {
  log(`ingest → ${rel(OUT)} (${(bytes / 1024).toFixed(0)} KB) · data version ${stats.dataVersion}`);
  log(`  provinces ${stats.provinces} · places ${stats.places} · facts ${stats.facts} · sources ${stats.sources} · hours rows ${stats.hours} · search rows ${stats.search} · images ${stats.images} (credited only)`);
  log(`  partners ${stats.partners} (db/seed/partners.json)`);
  log(`  lists ${stats.lists} · cards ${stats.listItems} (${stats.listItemsLinked} linked to a place)`);
  for (const w of warnings) log(`  ⚠ ${w}`);
  for (const p of problems) log(`  ✖ ${p}`);
}
process.exit(problems.length ? 1 : 0);
