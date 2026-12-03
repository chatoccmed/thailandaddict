#!/usr/bin/env node
// export-mock.mjs — cut API v1 mock JSON for the app from the local ta_content SQLite (Stream 2 · backlog #7).
//
//   node db/scripts/ingest.mjs --province nan                       # build db/out/ta_content.sqlite first
//   node db/scripts/export-mock.mjs [--province nan] [--db db/out/ta_content.sqlite] [--out db/mock] [--lang th,en]
//
// Every value comes from the database, which ingest built from the repo. Nothing is typed in by hand, so the app
// tests against the same data the website shows. The only values not taken from data are in meta.json (app
// version / flags / notices). They are config and are listed under "configNotData" in index.json.
// Shapes = db/API-v1.md §2 + §6 (PlaceCard, PlaceDetail, FactRecord, RankedList, Meta), wrapped in the §0 envelope.
// db/scripts/test-export-mock.mjs checks every file against those shapes.
//
// Output (one folder per province, rewritten whole on every run):
//   index.json                         endpoint → file map for the app's mock router
//   meta.json                          GET /api/v1/meta
//   places.<lang>.json                 GET /api/v1/places?province=<p>&lang=<lang>   (PlaceCard[])
//   places/<id>.<lang>.json            GET /api/v1/places/:id?lang=<lang>            (PlaceDetail)
//   places/<id>.facts.json             GET /api/v1/places/:id/facts                  (FactRecord[])
//   lists.<lang>.json                  GET /api/v1/lists?province=<p>&lang=<lang>    (RankedList[])
//   lists/<id>.<lang>.json             GET /api/v1/lists/:id?lang=<lang>             (RankedList)
// Exit 0 = written · 1 = database missing/empty · 2 = bad usage.
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const ROOT = path.resolve(import.meta.dirname, '../..');
const args = process.argv.slice(2);
const opt = (f, d) => { const i = args.indexOf(f); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const DB = path.resolve(ROOT, opt('--db', 'db/out/ta_content.sqlite'));
const OUT_ROOT = path.resolve(ROOT, opt('--out', 'db/mock'));
const LANGS = opt('--lang', 'th,en').split(',');
const ALL_LOCALES = ['th', 'en', 'zh', 'ru', 'ko', 'ja', 'hi', 'he', 'ar'];
const SITE = 'https://thailandaddict.com';
const IMG_BASE = 'https://img.thailandaddict.com';   // = IMG_BASE in the layouts
const OSM_ATTR = '© OpenStreetMap contributors (ODbL) — https://www.openstreetmap.org/copyright';
if (LANGS.some((l) => !ALL_LOCALES.includes(l))) { console.error(`--lang must be from ${ALL_LOCALES.join(',')}`); process.exit(2); }
if (!fs.existsSync(DB)) { console.error(`no database at ${DB} — run db/scripts/ingest.mjs first`); process.exit(1); }

const db = new DatabaseSync(DB, { readOnly: true });
const all = (s, ...p) => db.prepare(s).all(...p);
const one = (s, ...p) => db.prepare(s).get(...p);
const META = Object.fromEntries(all('SELECT k, v FROM meta').map((r) => [r.k, r.v]));
const TODAY = META.today;
const provinces = opt('--province', null) ? [opt('--province')] : all('SELECT slug FROM provinces ORDER BY slug').map((r) => r.slug);
if (!TODAY || !provinces.length) { console.error('database has no meta.today or no provinces — re-run ingest'); process.exit(1); }

// ── helpers ─────────────────────────────────────────────────────────────────────────
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const compact = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null));
const fallbacks = (lang) => [...new Set([lang, 'en', 'th'])];          // API-v1 §0: text falls back to en, then th
const loc = (v, lang) => {                                              // {th,en} or a plain string
  if (v == null) return undefined;
  if (!isObj(v)) return String(v);
  for (const l of fallbacks(lang)) if (v[l]) return v[l];
  return undefined;
};
const imgUrl = (src) => (/^https?:\/\//.test(src) ? src : IMG_BASE + (src.startsWith('/') ? src : '/' + src));
const facts = (pid) => Object.fromEntries(all('SELECT * FROM facts WHERE place_id = ?', pid).map((f) => [f.field, { ...f, value: JSON.parse(f.value) }]));
const publishersOf = (factId) => one('SELECT count(DISTINCT s.publisher) n FROM fact_sources fs JOIN sources s ON s.id = fs.source_id WHERE fs.fact_id = ?', factId).n;
const stale = (expiresAt) => expiresAt != null && expiresAt <= TODAY;

function verificationOfFact(f) {
  return { confidence: f.confidence, sourceCount: publishersOf(f.id), verifiedAt: f.verified_at ?? null, stale: stale(f.expires_at) };
}
// page badge (PLACE-SCHEMA §7): confidence = checker's page level · date = oldest field date among status/hours/price
// · publishers across the place's sources · stale when any of those three fields is past its re-check date
function verificationOfPlace(p, fx) {
  const core = ['status', 'hours', 'price'].map((k) => fx[k]).filter(Boolean);
  const dates = core.map((f) => f.verified_at).filter(Boolean).sort();
  return { confidence: p.confidence, sourceCount: p.source_count, verifiedAt: dates[0] ?? null, stale: core.some((f) => stale(f.expires_at)) };
}
function i18nRow(pid, lang) {
  const rows = Object.fromEntries(all('SELECT * FROM place_i18n WHERE place_id = ?', pid).map((r) => [r.locale, r]));
  for (const l of fallbacks(lang)) if (rows[l]) return { row: rows[l], got: l, th: rows.th };
  return { row: null, got: lang, th: rows.th };
}
const FILTERS = { halal: 'f_halal', vegetarian: 'f_vegetarian', vegan: 'f_vegan', kids: 'f_kids', accessible: 'f_accessible', pets: 'f_pets' };
const FILTER_FIELD = { halal: 'halal', vegetarian: 'vegetarian', vegan: 'vegan', kids: 'kidFriendly', accessible: 'accessible', pets: 'petFriendly' };

// alt: the stored alt is Thai (page h1) or empty → other locales get the place name in that locale.
// credit: card credits are written 'ภาพโดย <author> / <site> (<licence>)' → 'Photo: …' outside Thai; the author,
// site and licence stay exactly as written (they are the attribution the licence asks for).
function image(r, lang, name) {
  const src = imgUrl(r.src);
  const credit = r.credit && lang !== 'th' ? r.credit.replace(/^ภาพโดย\s*/, 'Photo: ') : r.credit;
  return compact({ src, alt: (lang === 'th' ? r.alt : null) ?? name, credit, creditHref: r.credit_href, license: r.license,
    variants: { thumb: src, card: src, hero: src } });            // §6.5: one file until the resize method is decided
}

function placeCard(p, lang, fx = facts(p.id)) {
  const { row, got, th } = i18nRow(p.id, lang);
  const geo = fx.geo && ['poi', 'site'].includes(fx.geo.value.precision) && p.lat != null
    ? { lat: p.lat, lng: p.lng, precision: fx.geo.value.precision } : undefined;
  const firstImg = one('SELECT * FROM place_images WHERE place_id = ? ORDER BY pos LIMIT 1', p.id);
  const webRow = one('SELECT url_path FROM place_i18n WHERE place_id = ? AND locale = ?', p.id, lang);
  return compact({
    id: p.id, category: p.category, subcategory: p.subcategory, province: p.province,
    name: row?.name ?? th?.name, lang: got, nameTh: th?.name,
    summary: row?.summary,
    image: firstImg ? (({ variants, creditHref, ...rest }) => rest)(image(firstImg, lang, row?.name ?? th?.name)) : undefined,   // card image shape has no variants/creditHref
    geo,
    priceLevel: p.price_level,
    filters: Object.fromEntries(Object.entries(FILTERS).map(([k, col]) => [k, p[col]])),
    status: p.status,
    verification: verificationOfPlace(p, fx),
    webUrl: webRow?.url_path ? SITE + webRow.url_path : undefined,   // only a page in this locale, never a fallback
  });
}

function placeDetail(p, lang) {
  const fx = facts(p.id);
  const card = placeCard(p, lang, fx);
  const { row, th } = i18nRow(p.id, lang);
  const out = { ...card };
  if (row?.address) out.address = row.address;
  if (th?.address) out.addressTh = th.address;
  if (row?.district) out.district = row.district;
  if (row?.zone) out.zone = row.zone;

  if (fx.hours) {
    const v = fx.hours.value;
    out.hours = compact({
      weekly: Array.isArray(v.weekly) && v.weekly.length ? v.weekly.map((w) => ({ d: w.d, open: w.open, close: w.close })) : undefined,
      closedDays: Array.isArray(v.closedDays) && v.closedDays.length ? v.closedDays : undefined,
      lastEntry: v.lastEntry,
      exceptions: Array.isArray(v.exceptions) && v.exceptions.length
        ? v.exceptions.map((e) => compact({ from: e.from, to: e.to, closed: !!e.closed, open: e.open, close: e.close, note: loc(e.note, lang) })) : undefined,
      note: loc(v.note, lang),
      verification: verificationOfFact(fx.hours),
    });
  }
  if (fx.price) {
    const v = fx.price.value;
    const entry = isObj(v.entry) ? compact({ thai: v.entry.thai, foreigner: v.entry.foreigner, child: v.entry.child, note: loc(v.entry.note, lang) }) : undefined;
    out.price = compact({ level: v.level, min: v.min, max: v.max, currency: 'THB', per: v.per,
      entry: entry && Object.keys(entry).length ? entry : undefined, verification: verificationOfFact(fx.price) });
  }
  const notes = compact(Object.fromEntries(Object.entries(FILTER_FIELD).map(([k, f]) => [k, loc(fx[`filters.${f}`]?.value?.note, lang)])));
  if (Object.keys(notes).length) out.filterNotes = notes;

  const c = one('SELECT * FROM place_contacts WHERE place_id = ?', p.id);
  if (c) { const cc = compact({ phone: c.phone, website: c.website, facebook: c.facebook, instagram: c.instagram, line: c.line }); if (Object.keys(cc).length) out.contact = cc; }

  const practical = compact(Object.fromEntries(['parking', 'reservation', 'englishMenu', 'cashOnly'].map((k) => [k, fx[`practical.${k}`]?.value?.v])));
  if (Object.keys(practical).length) out.practical = practical;
  const pnotes = compact(Object.fromEntries(['parking', 'reservation', 'englishMenu', 'cashOnly'].map((k) => [k, loc(fx[`practical.${k}`]?.value?.note, lang)])));
  if (Object.keys(pnotes).length) out.practicalNotes = pnotes;

  if (fx.food) {
    const v = fx.food.value;
    const food = compact({ cuisine: loc(v.cuisine, lang),
      foodType: isObj(v.foodType) ? loc(v.foodType, lang) : (lang === 'th' ? v.foodType : undefined),   // a Thai-only label is not served as English
      mustOrder: Array.isArray(v.mustOrder) && v.mustOrder.length ? v.mustOrder.map((m) => loc(m, lang)).filter(Boolean) : undefined });
    if (Object.keys(food).length) out.food = food;
  }
  if (fx.visit) {
    const v = fx.visit.value;
    const visit = compact({ minutes: v.minutes, bestTime: loc(v.bestTime, lang) });
    if (Object.keys(visit).length) out.visit = visit;
  }
  out.images = all('SELECT * FROM place_images WHERE place_id = ? ORDER BY pos', p.id).map((r) => image(r, lang, card.name));
  const ext = Object.fromEntries(all("SELECT system, ext_id FROM place_external_ids WHERE place_id = ? AND system IN ('osm','google_place_id')", p.id)
    .map((r) => [r.system === 'google_place_id' ? 'googlePlaceId' : r.system, r.ext_id]));
  out.externalIds = ext;
  out.lists = all('SELECT li.list_id id, li.rank FROM list_items li WHERE li.place_id = ? ORDER BY li.list_id', p.id)
    .map((r) => ({ id: r.id, title: listTitle(r.id, lang), rank: r.rank }));
  out.tags = p.tags ? JSON.parse(p.tags) : [];
  out.attribution = fx.geo?.value?.via === 'osm' && card.geo ? [OSM_ATTR] : [];
  return out;
}

function factRecords(pid) {
  return all('SELECT * FROM facts WHERE place_id = ? ORDER BY field', pid).map((f) => ({
    field: f.field, value: JSON.parse(f.value), confidence: f.confidence, verifiedAt: f.verified_at ?? null,
    method: f.method, conflict: !!f.conflict,
    sources: all('SELECT s.* FROM fact_sources fs JOIN sources s ON s.id = fs.source_id WHERE fs.fact_id = ? ORDER BY s.id', f.id)
      .map((s) => compact({ type: s.type, tier: s.tier, publisher: s.publisher, url: s.url, seenAt: s.seen_at, postedAt: s.posted_at, quote: s.quote })),
  }));
}

function listTitle(id, lang) {
  const rows = Object.fromEntries(all('SELECT locale, title FROM list_i18n WHERE list_id = ?', id).map((r) => [r.locale, r.title]));
  for (const l of fallbacks(lang)) if (rows[l]) return rows[l];
  return id;
}
function rankedList(l, lang) {
  const web = one('SELECT url_path FROM list_i18n WHERE list_id = ? AND locale = ?', l.id, lang);
  return compact({
    id: l.id, province: l.province, kind: l.kind, title: listTitle(l.id, lang), updatedAt: l.updated_at,
    webUrl: web?.url_path ? SITE + web.url_path : undefined,
    items: all('SELECT * FROM list_items WHERE list_id = ? ORDER BY rank', l.id).map((it) => {
      const p = it.place_id ? one('SELECT * FROM places WHERE id = ?', it.place_id) : null;
      return { rank: it.rank, card: p ? placeCard(p, lang) : null, cardName: it.card_name };
    }),
  });
}

// ── write ───────────────────────────────────────────────────────────────────────────
const envelope = (data, lang, attribution = []) => ({ data, meta: { dataVersion: META.data_version, lang, attribution: [...new Set(attribution)] }, next: null });
const attrOfCards = (cards) => (cards.some((c) => c?.geo && osmGeo.has(c.id)) ? [OSM_ATTR] : []);
const osmGeo = new Set(all("SELECT place_id FROM facts WHERE field = 'geo' AND json_extract(value, '$.via') = 'osm'").map((r) => r.place_id));

let files = 0;
for (const prov of provinces) {
  const dir = path.join(OUT_ROOT, prov);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(path.join(dir, 'places'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'lists'), { recursive: true });
  const write = (rel, obj) => { fs.writeFileSync(path.join(dir, rel), JSON.stringify(obj, null, 2) + '\n'); files++; };

  const places = all('SELECT * FROM places WHERE province = ? ORDER BY category, id', prov);
  const lists = all('SELECT * FROM lists WHERE province = ? ORDER BY id', prov);
  const routes = {};

  const meta = {
    dataVersion: META.data_version, locales: ALL_LOCALES,
    minAppVersion: '0.0.0', latestAppVersion: '0.0.0', flags: {}, notices: [],
    counts: { places: places.length, lists: lists.length,
      facts: one('SELECT count(*) n FROM facts f JOIN places p ON p.id = f.place_id WHERE p.province = ?', prov).n,
      sources: one("SELECT count(DISTINCT s.id) n FROM sources s JOIN fact_sources fs ON fs.source_id = s.id JOIN facts f ON f.id = fs.fact_id JOIN places p ON p.id = f.place_id WHERE p.province = ?", prov).n },
    attribution: [OSM_ATTR],
    packs: { index: '/api/v1/packs', countryVersion: META.data_version },
  };
  write('meta.json', envelope(meta, 'en', [OSM_ATTR]));
  routes['GET /api/v1/meta'] = 'meta.json';

  for (const lang of LANGS) {
    const cards = places.map((p) => placeCard(p, lang));
    write(`places.${lang}.json`, envelope(cards, lang, attrOfCards(cards)));
    routes[`GET /api/v1/places?province=${prov}&lang=${lang}`] = `places.${lang}.json`;
    for (const p of places) {
      const d = placeDetail(p, lang);
      write(`places/${p.id}.${lang}.json`, envelope(d, lang, d.attribution));
      routes[`GET /api/v1/places/${p.id}?lang=${lang}`] = `places/${p.id}.${lang}.json`;
    }
    const rl = lists.map((l) => rankedList(l, lang));
    write(`lists.${lang}.json`, envelope(rl, lang, attrOfCards(rl.flatMap((l) => l.items.map((i) => i.card)))));
    routes[`GET /api/v1/lists?province=${prov}&lang=${lang}`] = `lists.${lang}.json`;
    for (const l of rl) {
      write(`lists/${l.id}.${lang}.json`, envelope(l, lang, attrOfCards(l.items.map((i) => i.card))));
      routes[`GET /api/v1/lists/${l.id}?lang=${lang}`] = `lists/${l.id}.${lang}.json`;
    }
  }
  for (const p of places) {
    const fr = factRecords(p.id);
    write(`places/${p.id}.facts.json`, envelope(fr, 'en', osmGeo.has(p.id) ? [OSM_ATTR] : []));
    routes[`GET /api/v1/places/${p.id}/facts`] = `places/${p.id}.facts.json`;
  }
  write('index.json', {
    about: `Mock API v1 responses for ${prov}, cut by db/scripts/export-mock.mjs from the local ta_content database (data version ${META.data_version}). Every value comes from the repo's place files and pages. Do not edit by hand: re-run ingest + export.`,
    shapes: 'db/API-v1.md §2 + §6',
    configNotData: ['meta.json: minAppVersion, latestAppVersion, flags, notices (app config, set at launch)'],
    langs: LANGS,
    routes,
  });
}
db.close();
console.log(`export-mock → ${path.relative(ROOT, OUT_ROOT)}/{${provinces.join(',')}} · ${files} files · data version ${META.data_version} · langs ${LANGS.join(',')}`);
