#!/usr/bin/env node
// Proves export-mock.mjs writes exactly the API v1 shapes (db/API-v1.md §2 + §6) and that every value traces
// back to the database. Also checks the committed mock in db/mock/ so it cannot drift from the contract.
//   node db/scripts/test-export-mock.mjs        exit 0 = every case behaved
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';

const HERE = import.meta.dirname;
const ROOT = path.resolve(HERE, '../..');
const REAL = path.join(HERE, 'fixtures/real');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mock-test-'));

// ── a small validator for the TypeScript shapes in API-v1 ───────────────────────────
// spec: 'string' | 'number' | 'boolean' | 'null' | ['enum', ...values] | { key: spec, 'key?': spec } | [spec] (array)
// | { $or: [spec, …] } | { $record: spec } (any keys). Unknown keys are errors: the mock must not invent fields.
function check(v, spec, at, errs) {
  if (typeof spec === 'string') {
    const t = v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v;
    if (t !== spec) errs.push(`${at}: expected ${spec}, got ${t}`);
    return;
  }
  if (Array.isArray(spec) && spec[0] === 'enum') { if (!spec.slice(1).includes(v)) errs.push(`${at}: ${JSON.stringify(v)} not in ${spec.slice(1).join('|')}`); return; }
  if (Array.isArray(spec)) { if (!Array.isArray(v)) { errs.push(`${at}: expected array`); return; } v.forEach((x, i) => check(x, spec[0], `${at}[${i}]`, errs)); return; }
  if (spec.$or) { const tries = spec.$or.map((s) => { const e = []; check(v, s, at, e); return e; }); if (tries.every((e) => e.length)) errs.push(...tries.sort((a, b) => a.length - b.length)[0]); return; }
  if (!v || typeof v !== 'object' || Array.isArray(v)) { errs.push(`${at}: expected object`); return; }
  if (spec.$record) { for (const [k, x] of Object.entries(v)) check(x, spec.$record, `${at}.${k}`, errs); return; }
  const keys = new Map(Object.keys(spec).map((k) => [k.replace(/\?$/, ''), { spec: spec[k], opt: k.endsWith('?') }]));
  for (const [k, { spec: s, opt }] of keys) {
    if (!(k in v)) { if (!opt) errs.push(`${at}.${k}: missing`); continue; }
    if (opt && v[k] === undefined) continue;
    check(v[k], s, `${at}.${k}`, errs);
  }
  for (const k of Object.keys(v)) if (!keys.has(k)) errs.push(`${at}.${k}: not in the API shape`);
}

const Locale = ['enum', 'th', 'en', 'zh', 'ru', 'ko', 'ja', 'hi', 'he', 'ar'];
const Tri = ['enum', 'yes', 'no', 'unknown'];
const Confidence = ['enum', 'high', 'medium', 'low', 'unknown'];
const Day = ['enum', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const Verification = { confidence: Confidence, sourceCount: 'number', verifiedAt: { $or: ['string', 'null'] }, stale: 'boolean' };
const Image = { src: 'string', 'alt?': 'string', 'credit?': 'string', 'creditHref?': 'string', 'license?': 'string', variants: { thumb: 'string', card: 'string', hero: 'string' } };
const PlaceCard = {
  id: 'string', category: ['enum', 'eat', 'cafe', 'see', 'shop', 'stay', 'kids'], 'subcategory?': 'string', province: 'string',
  name: 'string', lang: Locale, nameTh: 'string', 'summary?': 'string',
  'image?': { src: 'string', 'alt?': 'string', 'credit?': 'string', 'license?': 'string' },
  'geo?': { lat: 'number', lng: 'number', precision: ['enum', 'poi', 'site'] },
  'distanceM?': 'number', 'priceLevel?': ['enum', 1, 2, 3, 4],
  filters: { halal: Tri, vegetarian: Tri, vegan: Tri, kids: Tri, accessible: Tri, pets: Tri },
  status: ['enum', 'open', 'temporarily-closed', 'closed', 'unknown'], 'openNow?': { $or: ['boolean', 'null'] },
  verification: Verification, 'webUrl?': 'string',
};
const PlaceDetail = {
  ...PlaceCard,
  'address?': 'string', 'addressTh?': 'string', 'district?': 'string', 'zone?': 'string',
  'hours?': { 'weekly?': [{ d: [Day], open: 'string', close: 'string' }], 'closedDays?': [Day], 'lastEntry?': 'string',
    'exceptions?': [{ from: 'string', to: 'string', closed: 'boolean', 'open?': 'string', 'close?': 'string', 'note?': 'string' }],
    'note?': 'string', verification: Verification },
  'price?': { 'level?': ['enum', 1, 2, 3, 4], 'min?': 'number', 'max?': 'number', currency: ['enum', 'THB'],
    'per?': ['enum', 'person', 'drink', 'night', 'entry', 'item', 'hour'],
    'entry?': { 'thai?': 'number', 'foreigner?': 'number', 'child?': 'number', 'note?': 'string' }, verification: Verification },
  'filterNotes?': { 'halal?': 'string', 'vegetarian?': 'string', 'vegan?': 'string', 'kids?': 'string', 'accessible?': 'string', 'pets?': 'string' },
  'contact?': { 'phone?': 'string', 'website?': 'string', 'facebook?': 'string', 'instagram?': 'string', 'line?': 'string' },
  'practical?': { 'parking?': Tri, 'reservation?': ['enum', 'yes', 'no', 'unknown', 'recommended'], 'englishMenu?': Tri, 'cashOnly?': Tri },
  'practicalNotes?': { 'parking?': 'string', 'reservation?': 'string', 'englishMenu?': 'string', 'cashOnly?': 'string' },
  'food?': { 'cuisine?': 'string', 'foodType?': 'string', 'mustOrder?': ['string'] },
  'visit?': { 'minutes?': 'number', 'bestTime?': 'string' },
  images: [Image], externalIds: { 'osm?': 'string', 'googlePlaceId?': 'string' },
  lists: [{ id: 'string', title: 'string', rank: 'number' }], tags: ['string'], attribution: ['string'],
};
const FactRecord = { field: 'string', value: { $or: ['object', 'string', 'number', 'boolean'] }, confidence: Confidence,
  verifiedAt: { $or: ['string', 'null'] }, method: 'string', conflict: 'boolean',
  sources: [{ type: 'string', tier: ['enum', 'A', 'B', 'C', 'D', 'F'], publisher: 'string', 'url?': 'string', seenAt: 'string', 'postedAt?': 'string', 'quote?': 'string' }] };
const RankedList = { id: 'string', province: 'string', kind: 'string', title: 'string', 'updatedAt?': 'string', 'webUrl?': 'string',
  items: [{ rank: 'number', card: { $or: [PlaceCard, 'null'] }, cardName: 'string' }] };
const Meta = { dataVersion: 'string', locales: [Locale], minAppVersion: 'string', latestAppVersion: 'string', flags: { $record: 'boolean' },
  notices: [{ id: 'string', severity: ['enum', 'info', 'warn', 'critical'], text: 'string', 'url?': 'string', 'from?': 'string', 'to?': 'string' }],
  counts: { $record: 'number' }, attribution: ['string'], packs: { index: 'string', countryVersion: 'string' } };
const Envelope = (data) => ({ data, meta: { dataVersion: 'string', lang: Locale, attribution: ['string'] }, next: 'null' });

const specFor = (rel) => {
  if (rel === 'meta.json') return Envelope(Meta);
  if (/^places\.\w+\.json$/.test(rel)) return Envelope([PlaceCard]);
  if (/^places\/.+\.facts\.json$/.test(rel)) return Envelope([FactRecord]);
  if (/^places\/.+\.\w+\.json$/.test(rel)) return Envelope(PlaceDetail);
  if (/^lists\.\w+\.json$/.test(rel)) return Envelope([RankedList]);
  if (/^lists\/.+\.\w+\.json$/.test(rel)) return Envelope(RankedList);
  return null;
};
function validateDir(dir) {
  const errs = []; let n = 0;
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
  for (const f of walk(dir)) {
    const rel = path.relative(dir, f);
    if (rel === 'index.json') continue;
    const spec = specFor(rel);
    if (!spec) { errs.push(`${rel}: unexpected file`); continue; }
    check(JSON.parse(fs.readFileSync(f, 'utf8')), spec, rel, errs); n++;
  }
  return { errs, n };
}

let fail = 0;
const ok = (cond, label, extra = '') => { if (cond) console.log(`  ✔ ${label}`); else { fail++; console.log(`  ✖ ${label} ${extra}`); } };
const run = (script, a) => execFileSync(process.execPath, [path.join(HERE, script), ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

try {
  console.log('frozen real Nan cafés → SQLite → mock');
  const dbf = path.join(tmp, 'c.sqlite'), out = path.join(tmp, 'mock');
  run('ingest.mjs', ['--places-root', REAL, '--out', dbf, '--today', '2026-12-03', '--json']);
  run('export-mock.mjs', ['--db', dbf, '--out', out]);
  const dir = path.join(out, 'nan');
  const { errs, n } = validateDir(dir);
  ok(errs.length === 0, `${n} files match the API v1 shapes`, errs.slice(0, 5).join('\n    '));

  const db = new DatabaseSync(dbf, { readOnly: true });
  const ids = db.prepare('SELECT id FROM places ORDER BY id').all().map((r) => r.id);
  const read = (rel) => JSON.parse(fs.readFileSync(path.join(dir, rel), 'utf8'));
  const cardsEn = read('places.en.json').data, cardsTh = read('places.th.json').data;
  ok(cardsEn.length === ids.length && cardsTh.length === ids.length, `places list has all ${ids.length} places in th and en`);
  const i18n = Object.fromEntries(db.prepare('SELECT place_id, locale, name FROM place_i18n').all().map((r) => [`${r.place_id}/${r.locale}`, r.name]));
  ok(cardsEn.every((c) => c.name === i18n[`${c.id}/en`] && c.nameTh === i18n[`${c.id}/th`]), 'every card name = the database name (en + nameTh)');
  const conf = Object.fromEntries(db.prepare('SELECT id, confidence, status FROM places').all().map((r) => [r.id, r]));
  ok(cardsEn.every((c) => c.verification.confidence === conf[c.id].confidence && c.status === conf[c.id].status), 'confidence and status = the database');
  ok(cardsEn.every((c) => !c.geo || ['poi', 'site'].includes(c.geo.precision)), 'no pin below poi/site precision');
  ok(cardsEn.every((c) => !c.webUrl || c.webUrl.startsWith('https://thailandaddict.com/en/')), 'en webUrl points at an /en/ page only');

  const er = 'nan-cafe-erabica-coffee';
  const d = read(`places/${er}.en.json`).data;
  const hrs = db.prepare('SELECT count(*) n FROM hours WHERE place_id = ?').get(er).n;
  ok(d.hours?.weekly?.reduce((s, w) => s + w.d.length, 0) === hrs, `Erabica: weekly hours cover the same ${hrs} day rows as the hours table`);
  const facts = read(`places/${er}.facts.json`).data;
  ok(facts.length === db.prepare('SELECT count(*) n FROM facts WHERE place_id = ?').get(er).n, 'facts file has one record per fact row');
  ok(facts.every((f) => f.method === 'legacy-unsourced' || f.sources.length > 0), 'every sourced fact lists its sources');
  ok(facts.every((f) => f.sources.every((s) => s.tier !== 'E')), 'no Google (tier E) source in the facts');
  ok(d.attribution.some((a) => a.includes('OpenStreetMap contributors')) === !!d.geo, 'OSM attribution present exactly when an OSM pin is served');
  ok(!JSON.stringify(read(`places/${er}.th.json`)).includes('"lang":"en"'), 'th file serves th text');
  db.close();

  console.log('must fail (the validator is not a rubber stamp)');
  const card = structuredClone(cardsEn[0]);
  const e1 = []; check({ ...card, popularity: 9 }, PlaceCard, 'x', e1); ok(e1.some((e) => e.includes('popularity')), 'an invented field is rejected');
  const e2 = []; check({ ...card, filters: { ...card.filters, halal: 'maybe' } }, PlaceCard, 'x', e2); ok(e2.length > 0, 'a filter value outside yes/no/unknown is rejected');
  const e3 = []; check({ ...card, geo: { lat: 1, lng: 2, precision: 'road' } }, PlaceCard, 'x', e3); ok(e3.length > 0, 'a road-level pin is rejected');
  const e4 = []; const c4 = { ...card }; delete c4.verification; check(c4, PlaceCard, 'x', e4); ok(e4.some((e) => e.includes('verification')), 'a card without verification is rejected');
  const e5 = []; check({ field: 'status', value: {}, confidence: 'high', verifiedAt: null, method: 'x', conflict: false, sources: [{ type: 'g', tier: 'E', publisher: 'google', seenAt: '2026-01-01' }] }, FactRecord, 'x', e5);
  ok(e5.length > 0, 'a tier-E source in a fact record is rejected');

  console.log('committed mock (db/mock/)');
  const committed = path.join(ROOT, 'db/mock');
  if (fs.existsSync(committed)) {
    for (const prov of fs.readdirSync(committed).filter((x) => fs.statSync(path.join(committed, x)).isDirectory())) {
      const r = validateDir(path.join(committed, prov));
      ok(r.errs.length === 0, `db/mock/${prov}: ${r.n} files match the API v1 shapes`, r.errs.slice(0, 5).join('\n    '));
    }
  } else ok(true, 'no committed mock yet');
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }

console.log(fail ? `\n${fail} case(s) FAILED` : '\nall cases behaved');
process.exit(fail ? 1 : 0);
