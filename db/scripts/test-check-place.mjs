#!/usr/bin/env node
// Proves check-place.mjs catches what it claims to catch (VERIFICATION-POLICY §6.4: a checker must be shown
// to fail on bad input before anyone trusts its "pass"). Each case mutates the good fixture, writes it into a
// temp folder and asserts the expected error code appears. Also pins the confidence arithmetic.
//   node db/scripts/test-check-place.mjs        exit 0 = every case behaved
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const HERE = import.meta.dirname;
const CHECK = path.join(HERE, 'check-place.mjs');
const GOOD = JSON.parse(fs.readFileSync(path.join(HERE, 'fixtures/nan/nan-cafe-fixture-good.json'), 'utf8'));
const TODAY = '2026-12-10';
const clone = () => structuredClone(GOOD);

function run(files, today = TODAY) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'check-place-'));
  try {
    for (const [rel, obj] of Object.entries(files)) {
      const p = path.join(dir, rel);
      fs.mkdirSync(path.dirname(p), { recursive: true });
      fs.writeFileSync(p, typeof obj === 'string' ? obj : JSON.stringify(obj, null, 2));
    }
    let out, status = 0;
    try { out = execFileSync(process.execPath, [CHECK, dir, '--no-pages', '--json', '--today', today], { encoding: 'utf8' }); }
    catch (e) { out = e.stdout; status = e.status; }
    return { status, report: JSON.parse(out) };
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
const one = (p, rel = `nan/${p.id}.json`) => run({ [rel]: p });
const warns = (r) => r.report.files.flatMap((f) => f.warnings.map((w) => w.code));
const codes = (r) => r.report.files.flatMap((f) => f.errors.map((e) => e.code)).concat(r.report.global.map((g) => g.code));

const UR = { id: 's9', type: 'user-report', tier: 'B', publisher: 'thailandaddict-user-reports', url: null, seenAt: '2026-12-03', postedAt: '2026-12-02', quote: '3 reports: temporarily-closed, 2026-11-30..2026-12-02', supports: ['status'] };
const withUR = (p, patch = {}) => { p.sources.push({ ...UR, ...patch }); p.status.src = [...p.status.src, 's9']; return p; };
const mustFail = [
  ['not JSON', 'json', () => ({ 'nan/nan-cafe-x.json': '{ broken' })],
  ['wrong schema', 'schema', (p) => { p.schema = 'place/2'; }],
  ['unknown top-level key (typo)', 'unknown-key', (p) => { p.hourz = {}; }],
  ['id ≠ file name', 'id-filename', null, () => { const p = clone(); return { 'nan/nan-cafe-other.json': p }; }],
  ['id without province-category prefix', 'id-format', (p) => { p.id = 'cafe-fixture-good'; }, (p) => ({ 'nan/cafe-fixture-good.json': p })],
  ['duplicate id in two folders', 'id-duplicate', null, () => ({ 'nan/nan-cafe-fixture-good.json': clone(), 'x/nan/nan-cafe-fixture-good.json': clone() })],
  ['category not in the 6', 'category', (p) => { p.category = 'restaurant'; }],
  ['subcategory not in §3.1', 'subcategory', (p) => { p.subcategory = 'hipster'; }],
  ['province ≠ folder', 'province-folder', null, () => ({ 'pai/nan-cafe-fixture-good.json': clone() })],
  ['missing name.en', 'required', (p) => { delete p.name.en; }],
  ['missing sources', 'required', (p) => { p.sources = []; }],
  ['verifiedAt in the future', 'date-future', (p) => { p.verifiedAt = '2027-01-01'; }],
  ['Google as a tier-E source', 'google-source', (p) => { p.sources[2].tier = 'E'; }],
  ['Google Maps URL as a source', 'google-source', (p) => { p.sources[2].url = 'https://www.google.com/maps/place/x'; }],
  ['http (not https) source', 'source-url', (p) => { p.sources[0].url = 'http://example.org/a'; }],
  ['seenAt in the future', 'date-future', (p) => { p.sources[0].seenAt = '2026-12-31'; }],
  ['postedAt after seenAt', 'source-date', (p) => { p.sources[0].postedAt = '2026-12-05'; }],
  ['quote over 25 words (Thai, no spaces)', 'quote-long', (p) => { p.sources[0].quote = 'ร้านเปิดทุกวันตั้งแต่เช้าจนถึงเย็นมีเครื่องดื่มหลายแบบให้เลือกทั้งกาแฟชาและน้ำผลไม้สดราคาไม่แพงบรรยากาศดีมีที่จอดรถกว้างขวางพนักงานบริการดีมาก'; }],
  ['src points at a missing source', 'src-dangling', (p) => { p.hours.src = ['s9']; }],
  ['value without src', 'src-missing', (p) => { delete p.price.src; }],
  ['road-level pin', 'geo-precision', (p) => { p.geo.precision = 'road'; }],
  ['pin outside Thailand', 'geo-outside', (p) => { p.geo.lat = 35.68123; }],
  ['pin with too few decimals', 'geo-precision-digits', (p) => { p.geo.lat = 18.71; }],
  ['pin on the province centroid', 'geo-centroid', (p) => { p.geo.lat = 18.78000; p.geo.lng = 100.77000; }],
  ['pin sourced from a review site', 'geo-source', (p) => { p.geo.src = ['s2']; p.sources[1].supports.push('geo'); }],
  ['osm pin without element id', 'geo-osm', (p) => { delete p.geo.osm; }],
  ['days as "mon-fri" string', 'hours-days', (p) => { p.hours.weekly[0].d = ['mon-fri']; }],
  ['invalid time', 'hours-time', (p) => { p.hours.weekly[0].close = '25:00'; }],
  ['open day also in closedDays', 'hours-conflict', (p) => { p.hours.closedDays = ['sat']; }],
  ['lastEntry not a time', 'hours-time', (p) => { p.hours.lastEntry = '5pm'; }],
  ['lastEntry outside opening hours', 'hours-last-entry', (p) => { p.hours.lastEntry = '23:30'; }],
  ['unknown key inside hours (typo)', 'unknown-key', (p) => { p.hours.lastentry = '16:00'; }],
  ['price min > max', 'price-range', (p) => { p.price.min = 500; }],
  ['price level 5', 'price-level', (p) => { p.price.level = 5; }],
  ['price without per', 'price-per', (p) => { delete p.price.per; }],
  ['boolean instead of yes/no/unknown', 'tri-state', (p) => { p.filters.vegetarian = { v: true, src: ['s2'] }; }],
  ['unknown filter key', 'unknown-key', (p) => { p.filters.wheelchair = { v: 'yes', src: ['s2'] }; }],
  ['halal yes from a review site', 'halal-evidence', (p) => { p.filters.halal = { v: 'yes', src: ['s2'] }; }],
  ['closed from one publisher', 'closed-evidence', (p) => { p.status = { v: 'closed', src: ['s1'] }; }],
  ['user report not tier B', 'user-report-shape', (p) => { withUR(p, { tier: 'A' }); }],
  ['user report with its own publisher (would count users separately)', 'user-report-shape', (p) => { withUR(p, { publisher: 'user-123' }); }],
  ['user report with a url back to the report', 'user-report-shape', (p) => { withUR(p, { url: 'ta:report/abc' }); }],
  ['user report quote with a phone number', 'user-report-shape', (p) => { withUR(p, { quote: 'owner says call 081-234-5678' }); }],
  ['writer set confidence by hand', 'computed-mismatch', (p) => { p.confidence = 'high'; }],
];

let fail = 0;
const ok = (cond, label, extra = '') => { if (cond) console.log(`  ✔ ${label}`); else { fail++; console.log(`  ✖ ${label} ${extra}`); } };

console.log('good fixture');
const g = one(clone());
ok(g.status === 0 && g.report.errors === 0, 'passes with 0 errors', JSON.stringify(g.report.files[0]?.errors));
const c = g.report.files[0].computed;
ok(c.fieldConfidence.status === 'high', 'status: FB (A) + review site (F), 2 publishers → high', c.fieldConfidence.status);
ok(c.fieldConfidence.hours === 'medium', 'hours: one tier-A publisher → medium', c.fieldConfidence.hours);
ok(c.fieldConfidence.geo === 'low', 'geo: OSM only → low (not part of page level)', c.fieldConfidence.geo);
ok(c.fieldConfidence['filters.vegetarian'] === 'low', 'vegetarian: one review site → low', c.fieldConfidence['filters.vegetarian']);
ok(c.confidence === 'medium', 'page = lowest of status/hours/price → medium', c.confidence);

console.log('independence + expiry');
{ const p = clone(); p.sources[1].publisher = 'fixture-fb'; const r = one(p);
  ok(r.report.files[0].computed.fieldConfidence.status === 'medium', 'same publisher twice counts once → medium, not high'); }
{ const r = one(clone(), undefined); const late = run({ 'nan/nan-cafe-fixture-good.json': clone() }, '2027-06-01');
  const lc = late.report.files[0].computed;
  ok(lc.fieldConfidence.hours === 'unknown' && lc.confidence === 'unknown', 'hours source 182 days old (TTL 90) → unknown, page unknown', JSON.stringify(lc));
  ok(lc.fieldConfidence.geo === 'low', 'geo has no TTL → still low'); void r; }
{ const p = clone(); p.confidence = 'medium'; p.fieldConfidence = c.fieldConfidence; p.fieldVerifiedAt = c.fieldVerifiedAt;
  ok(one(p).report.errors === 0, 'computed fields that match the checker are accepted'); }

console.log('freshness from postedAt + social posts');
{ const p = clone(); p.sources[0].postedAt = '2025-07-10'; p.sources[0].supports.push('price'); p.price.src = ['s1'];
  const r = one(p).report.files[0];
  ok(r.computed.fieldConfidence.price === 'unknown', 'price from a post dated 2025-07 (seen today) is expired → unknown', r.computed.fieldConfidence.price); }
{ const p = clone(); delete p.sources[0].postedAt; const r = one(p); const fc = r.report.files[0].computed.fieldConfidence;
  ok(fc.status === 'low', 'status: undated FB page is not counted → only the review site → low', fc.status);
  ok(fc.hours === 'medium', 'hours: undated FB page still counts for hours (page info, aged by seenAt)', fc.hours);
  ok(warns(r).includes('social-no-date'), 'warns social-no-date'); }
{ const r = one(clone()); ok(warns(r).includes('social-url-not-post'), 'dated FB source whose url is a page root → social-url-not-post');
  const p = clone(); p.sources[0].url = 'https://www.facebook.com/fixture/posts/pfbid0abc';
  ok(!warns(one(p)).includes('social-url-not-post'), 'post permalink → no warning');
  const q = clone(); q.sources[0].url = 'https://www.instagram.com/p/AbC123/'; q.sources[0].type = 'instagram';
  ok(!warns(one(q)).includes('social-url-not-post'), 'instagram /p/ link → no warning'); }
{ const p = clone(); p.sources[1].type = 'blog'; ok(one(p).report.errors === 0, 'type blog is accepted'); }

console.log('user reports (API-v1 §6.9)');
{ const r = one(withUR(clone()));
  ok(r.report.errors === 0, 'aggregate user-report source (tier B, shared publisher, url null) passes', JSON.stringify(r.report.files[0].errors));
  ok(r.report.files[0].computed.fieldConfidence.status === 'high', 'status: FB (A) + review site + user reports = 3 publishers → high');
  const p = withUR(clone()); p.status.src = ['s2', 's9'];
  ok(one(p).report.files[0].computed.fieldConfidence.status === 'medium', 'review site + user reports (no tier A) → medium, not high');
  const q = withUR(clone()); q.status.src = ['s9'];
  ok(one(q).report.files[0].computed.fieldConfidence.status === 'low', 'user reports alone (any number of users) → low');
  const z = withUR(clone()); z.status = { v: 'closed', src: ['s9'] };
  ok(codes(one(z)).includes('closed-evidence'), 'closed from user reports alone → closed-evidence'); }

console.log('real Nan files (frozen snapshot)');
{ const realDir = path.join(HERE, 'fixtures/real');
  const snap = JSON.parse(fs.readFileSync(path.join(HERE, 'real-nan-expected.json'), 'utf8'));
  let out, status = 0;
  try { out = execFileSync(process.execPath, [CHECK, realDir, '--no-pages', '--json', '--today', snap.today], { encoding: 'utf8' }); }
  catch (e) { out = e.stdout; status = e.status; }
  const rep = JSON.parse(out);
  ok(status === 0 && rep.errors === 0, `${rep.files.length} real files pass with 0 errors`, JSON.stringify(rep.files.flatMap((x) => x.errors)));
  for (const fr of rep.files) {
    const want = snap.expected[fr.id];
    ok(want && JSON.stringify(want) === JSON.stringify({ confidence: fr.computed.confidence, fieldConfidence: fr.computed.fieldConfidence }), `${fr.id} confidence unchanged`, JSON.stringify(fr.computed.fieldConfidence));
  }
}

console.log('must fail');
for (const [label, code, mutate, place] of mustFail) {
  let files;
  if (place && !mutate) files = place();
  else if (typeof mutate === 'function' && mutate.length === 0) files = mutate();
  else { const p = clone(); mutate(p); files = place ? place(p) : { [`nan/${GOOD.id}.json`]: p }; }
  const r = run(files);
  ok(r.status === 1 && codes(r).includes(code), `${label} → ${code}`, `(got exit ${r.status}, codes ${JSON.stringify(codes(r))})`);
}

console.log(fail ? `\n${fail} case(s) FAILED` : '\nall cases behaved');
process.exit(fail ? 1 : 0);
