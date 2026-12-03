#!/usr/bin/env node
// check-place.mjs — deterministic checker for place files (_internal/streams/PLACE-SCHEMA-v1.md, schema "place/1").
//
//   node db/scripts/check-place.mjs [paths…] [--write] [--today YYYY-MM-DD] [--no-pages] [--json]
//
//   paths     files or folders (default: _internal/places). Folders are walked for *.json.
//   --write   write the computed fields (confidence, fieldConfidence, fieldVerifiedAt) back into each file
//             that has no errors. Without it, a stale or hand-set value is an error, so writers never
//             set confidence themselves (PLACE-SCHEMA §0.4).
//   --today   fixed "today" for tests (dates after it count as "in the future").
//   --no-pages skip the cross-check against astro/src/content (placeId on pages/cards).
//   --json    machine-readable report.
//
// Exit 0 = no errors (warnings allowed) · 1 = errors · 2 = bad usage.
// Confidence follows VERIFICATION-POLICY §2, computed by code, never by AI or by the writer:
//   per field, take the sources it cites (src) that are inside the field's TTL, group them by publisher
//   (same publisher = one source), then
//   high   = ≥2 independent publishers and ≥1 of them tier A
//   medium = ≥1 tier A, or ≥2 independent non-A publishers
//   low    = exactly one non-A publisher
//   unknown = none
// Tier E (Google) is rejected as a source of any value.

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '../..');

// ── vocabulary (PLACE-SCHEMA-v1 §1, §3, §5) ──────────────────────────────────────────
const CATEGORIES = ['eat', 'cafe', 'see', 'shop', 'stay', 'kids'];
const SUBCATEGORIES = {
  eat: ['northern-thai', 'isan', 'southern-thai', 'central-thai', 'seafood', 'noodle', 'streetfood', 'vegetarian', 'halal', 'international', 'fine-dining', 'buffet', 'night-market-food'],
  cafe: ['specialty-coffee', 'bakery', 'dessert', 'view-cafe', 'garden-cafe', 'tea'],
  see: ['temple', 'museum', 'nature', 'waterfall', 'viewpoint', 'park', 'beach', 'island', 'cave', 'historic', 'activity', 'community'],
  shop: ['night-market', 'market', 'walking-street', 'mall', 'souvenir', 'handicraft', 'local-product'],
  stay: ['hotel', 'resort', 'hostel', 'homestay', 'villa', 'apartment'],
  kids: ['water-park', 'zoo', 'aquarium', 'play-center', 'farm', 'science'],
};
const STATUS = ['open', 'temporarily-closed', 'closed', 'unknown'];
const METHODS = ['desk', 'owner-reply', 'field', 'user-report'];
const SOURCE_TYPES = ['official-site', 'facebook', 'instagram', 'line', 'gov', 'operator', 'michelin', 'cicot', 'jci', 'venue-reply', 'field-check', 'user-report', 'ota-feed', 'osm', 'mapillary', 'review-site', 'blog', 'news'];
const SOCIAL = ['facebook', 'instagram', 'line'];
// Coordinates come only from open maps, the venue itself or a field check (MAP-DATA-POLICY). Review sites,
// blogs, news and OTA pages are not sources of a pin: their maps are usually someone else's (often Google) data.
const GEO_SOURCE_TYPES = ['osm', 'mapillary', 'official-site', 'facebook', 'instagram', 'line', 'venue-reply', 'field-check', 'gov'];
const USER_REPORT_PUBLISHER = 'thailandaddict-user-reports';
// email, link, or a phone-like digit run (ISO dates removed first: "2026-12-01..03" is fine)
const USER_REPORT_PII = { test: (q) => /@|https?:|www\./i.test(q) || /\d[\d\s-]{7,}\d/.test(q.replace(/\d{4}-\d{2}-\d{2}/g, ' ')) };
const TIERS = ['A', 'B', 'C', 'D', 'E', 'F'];
const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const PRICE_PER = ['person', 'drink', 'entry', 'night', 'item', 'hour'];
const GEO_PRECISION = ['poi', 'site'];
const GEO_VIA = ['osm', 'overpass', 'nominatim', 'mapillary', 'venue', 'field'];
const TRI = ['yes', 'no', 'unknown'];
const FILTERS = ['halal', 'vegetarian', 'vegan', 'kidFriendly', 'accessible', 'petFriendly'];
const PRACTICAL = ['parking', 'reservation', 'englishMenu', 'cashOnly'];
const RISKY_FILTERS = ['halal', 'accessible'];
const TOP_KEYS = ['schema', 'id', 'category', 'subcategory', 'province', 'district', 'zone', 'name', 'address', 'pages', 'method',
  'status', 'geo', 'hours', 'price', 'filters', 'practical', 'food', 'visit', 'contact', 'bookable', 'externalIds', 'media', 'social',
  'sources', 'verifiedAt', 'confidence', 'fieldConfidence', 'fieldVerifiedAt'];
const COMPUTED = ['confidence', 'fieldConfidence', 'fieldVerifiedAt'];
// Days a source stays valid for a field (VERIFICATION-POLICY §4). Fields the policy does not list yet
// (filters, practical, food, visit) get placeholders until the owner sets a cycle.
// Age is measured from postedAt when the source shows one (the date the information was published),
// otherwise from seenAt. Re-reading a 2025 review today does not make it fresh.
const TTL = { status: 180, hours: 90, price: 90, geo: null, filters: 365, practical: 365, food: 730, visit: 730 };
const PAGE_LEVEL = ['status', 'hours', 'price'];
const RANK = { unknown: 0, low: 1, medium: 2, high: 3 };
// Thailand bounding box, generous (Ko Lipe … Mae Sai, Mae Sot … Khong Chiam)
const TH_BOX = { latMin: 5.5, latMax: 20.6, lngMin: 97.3, lngMax: 105.7 };

// ── args ──────────────────────────────────────────────────────────────────────────
const args = process.argv.slice(2);
const flag = (f) => args.includes(f);
const opt = (f) => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : undefined; };
const WRITE = flag('--write'), JSON_OUT = flag('--json'), NO_PAGES = flag('--no-pages');
const TODAY = opt('--today') || new Date().toISOString().slice(0, 10);
if (!/^\d{4}-\d{2}-\d{2}$/.test(TODAY)) { console.error('--today must be YYYY-MM-DD'); process.exit(2); }
const skipNext = new Set(['--today']);
const inputs = args.filter((a, i) => !a.startsWith('--') && !skipNext.has(args[i - 1]));
if (!inputs.length) inputs.push(path.join(ROOT, '_internal/places'));

// ── helpers ───────────────────────────────────────────────────────────────────────
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const isStr = (v) => typeof v === 'string' && v.trim() !== '';
function isDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}
const daysBetween = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
const isTime = (s) => typeof s === 'string' && (/^([01]\d|2[0-3]):[0-5]\d$/.test(s) || s === '24:00');
const seg = new Intl.Segmenter('th', { granularity: 'word' });   // Thai has no spaces between words
const wordCount = (s) => [...seg.segment(s)].filter((x) => x.isWordLike).length;
const decimals = (n) => { const m = String(n).match(/\.(\d+)$/); return m ? m[1].length : 0; };
function haversineM(a, b) {
  const R = 6371000, r = (x) => (x * Math.PI) / 180;
  const dLat = r(b.lat - a.lat), dLng = r(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
function walk(p, out) {
  const st = fs.statSync(p);
  if (st.isDirectory()) for (const f of fs.readdirSync(p).sort()) walk(path.join(p, f), out);
  else if (p.endsWith('.json')) out.push(p);
  return out;
}
let provinceCoords = {};
try { provinceCoords = JSON.parse(fs.readFileSync(path.join(ROOT, '_internal/province-coords.json'), 'utf8')); } catch { /* optional */ }

// ── confidence (deterministic) ────────────────────────────────────────────────────
function fieldConfidence(fieldKey, srcIds, sourcesById, ttl) {
  const live = [];
  for (const id of srcIds || []) {
    const s = sourcesById.get(id);
    if (!s || s.tier === 'E' || !isDate(s.seenAt) || s.seenAt > TODAY) continue;
    // a social page proves "open" only through a dated post: an abandoned page still exists
    if (fieldKey === 'status' && SOCIAL.includes(s.type) && !isDate(s.postedAt)) continue;
    if (fieldKey === 'geo' && !GEO_SOURCE_TYPES.includes(s.type)) continue;
    const fresh = isDate(s.postedAt) ? s.postedAt : s.seenAt;
    if (ttl != null && daysBetween(fresh, TODAY) > ttl) continue;      // expired → does not count
    live.push(s);
  }
  const byPub = new Map();
  for (const s of live) {
    const g = byPub.get(s.publisher) || { tierA: false, newest: s.seenAt };
    g.tierA ||= s.tier === 'A';
    if (s.seenAt > g.newest) g.newest = s.seenAt;
    byPub.set(s.publisher, g);
  }
  const groups = [...byPub.values()], n = groups.length, anyA = groups.some((g) => g.tierA);
  let c = 'unknown';
  if (n >= 2 && anyA) c = 'high';
  else if (anyA || n >= 2) c = 'medium';
  else if (n === 1) c = 'low';
  const newest = live.reduce((m, s) => (s.seenAt > m ? s.seenAt : m), '');
  return { confidence: c, publishers: n, verifiedAt: newest || null };
}

// ── check one file ────────────────────────────────────────────────────────────────
function checkFile(file, ctx) {
  const errors = [], warnings = [];
  const E = (code, msg) => errors.push({ code, msg });
  const W = (code, msg) => warnings.push({ code, msg });
  let p;
  try { p = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { E('json', `not valid JSON: ${e.message}`); return { file, errors, warnings }; }
  if (!isObj(p)) { E('json', 'top level must be an object'); return { file, errors, warnings }; }

  for (const k of Object.keys(p)) if (!TOP_KEYS.includes(k)) E('unknown-key', `unknown top-level key "${k}" (typo? new fields go through PLACE-SCHEMA §10)`);
  if (p.schema !== 'place/1') E('schema', `schema must be "place/1", got ${JSON.stringify(p.schema)}`);

  // identity
  const base = path.basename(file, '.json'), folder = path.basename(path.dirname(file));
  if (!isStr(p.id)) E('required', 'id is required');
  else {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(p.id)) E('id-format', `id "${p.id}" must be lowercase kebab-case`);
    if (p.id !== base) E('id-filename', `id "${p.id}" must equal the file name "${base}"`);
    if (isStr(p.province) && isStr(p.category) && !p.id.startsWith(`${p.province}-${p.category}-`)) E('id-format', `id must start with "${p.province}-${p.category}-" (PLACE-SCHEMA §2)`);
    if (p.id.length > p.province?.length + p.category?.length + 42) W('id-length', 'name part of the id is longer than 40 characters');
    if (ctx.ids.has(p.id)) E('id-duplicate', `id "${p.id}" also used by ${ctx.ids.get(p.id)}`); else ctx.ids.set(p.id, file);
  }
  if (!CATEGORIES.includes(p.category)) E('category', `category must be one of ${CATEGORIES.join('|')}`);
  if (p.subcategory != null && !(SUBCATEGORIES[p.category] || []).includes(p.subcategory)) E('subcategory', `subcategory "${p.subcategory}" is not in the §3.1 list for ${p.category}`);
  if (!isStr(p.province)) E('required', 'province is required');
  else if (folder !== 'places' && p.province !== folder) E('province-folder', `province "${p.province}" must match its folder "${folder}"`);
  if (!isObj(p.name) || !isStr(p.name.th) || !isStr(p.name.en)) E('required', 'name.th and name.en are required');
  if (p.method != null && !METHODS.includes(p.method)) E('method', `method must be one of ${METHODS.join('|')}`);
  if (!isDate(p.verifiedAt)) E('required', 'verifiedAt (YYYY-MM-DD) is required');
  else if (p.verifiedAt > TODAY) E('date-future', `verifiedAt ${p.verifiedAt} is in the future`);

  // sources
  const sourcesById = new Map();
  if (!Array.isArray(p.sources) || p.sources.length === 0) E('required', 'sources[] needs at least one source');
  else p.sources.forEach((s, i) => {
    const at = `sources[${i}]`;
    if (!isObj(s)) return E('source', `${at} must be an object`);
    if (!/^s\d+$/.test(s.id || '')) E('source-id', `${at}.id must look like "s1"`);
    else if (sourcesById.has(s.id)) E('source-id', `${at}.id "${s.id}" is used twice`);
    else sourcesById.set(s.id, s);
    if (!SOURCE_TYPES.includes(s.type)) E('source-type', `${at}.type "${s.type}" is not allowed`);
    if (!TIERS.includes(s.tier)) E('source-tier', `${at}.tier must be A–F`);
    if (s.tier === 'E') E('google-source', `${at} is tier E (Google): Google is never a source of a value (VERIFICATION-POLICY §3 E)`);
    if (typeof s.url === 'string' && /(^|\.)google\.[a-z.]+\/maps|maps\.app\.goo\.gl|goo\.gl\/maps/i.test(s.url)) E('google-source', `${at}.url is a Google Maps link: not allowed as a source`);
    if (!isStr(s.publisher)) E('source-publisher', `${at}.publisher is required (it decides independence)`);
    if (s.type !== 'field-check' && s.type !== 'venue-reply' && s.type !== 'user-report' && !(typeof s.url === 'string' && /^https:\/\//.test(s.url))) E('source-url', `${at}.url must be an https link`);
    // user reports (API-v1 §6.9): one shared publisher so many users = 1 source; no link back to a person or report
    if (s.type === 'user-report') {
      if (s.tier !== 'B') E('user-report-shape', `${at}: a user-report source is tier B`);
      if (s.publisher !== USER_REPORT_PUBLISHER) E('user-report-shape', `${at}: a user-report source has publisher "${USER_REPORT_PUBLISHER}" (all users count as one source)`);
      if (s.url != null) E('user-report-shape', `${at}: a user-report source has url null (nothing that points at a report or a person)`);
      if (typeof s.quote === 'string' && USER_REPORT_PII.test(s.quote)) E('user-report-shape', `${at}.quote looks like it holds contact details or a link: write counts, kind and dates only`);
    }
    if (!isDate(s.seenAt)) E('source-date', `${at}.seenAt must be YYYY-MM-DD`);
    else if (s.seenAt > TODAY) E('date-future', `${at}.seenAt ${s.seenAt} is in the future`);
    if (s.postedAt != null && (!isDate(s.postedAt) || (isDate(s.seenAt) && s.postedAt > s.seenAt))) E('source-date', `${at}.postedAt must be a date not after seenAt`);
    if (s.quote != null) { if (typeof s.quote !== 'string') E('quote', `${at}.quote must be text`); else if (wordCount(s.quote) > 25) E('quote-long', `${at}.quote has ${wordCount(s.quote)} words (max 25)`); }
    else W('quote-missing', `${at} has no quote`);
    if (!Array.isArray(s.supports) || !s.supports.length) W('supports', `${at}.supports is empty`);
    if (s.method != null && !METHODS.includes(s.method)) E('method', `${at}.method must be one of ${METHODS.join('|')}`);
  });

  // every src must exist; remember which fields cite which sources
  const cited = {};   // fieldKey → src ids
  function src(fieldKey, obj, at, { required = true } = {}) {
    const list = obj?.src;
    if (list == null) { if (required) E('src-missing', `${at} has a value but no src (point it at sources[])`); return []; }
    if (!Array.isArray(list) || !list.length) { E('src-missing', `${at}.src must be a non-empty array`); return []; }
    for (const id of list) {
      if (!sourcesById.has(id)) E('src-dangling', `${at}.src "${id}" is not in sources[]`);
      else {
        const sup = sourcesById.get(id).supports || [];
        const top = fieldKey.split('.')[0];
        if (!sup.includes(fieldKey) && !sup.includes(top)) W('supports-mismatch', `${at} cites ${id}, whose supports[] does not list "${fieldKey}"`);
      }
    }
    cited[fieldKey] = list;
    return list;
  }

  // status
  if (!isObj(p.status) || !STATUS.includes(p.status.v)) E('required', `status.v must be one of ${STATUS.join('|')}`);
  else if (p.status.v !== 'unknown') {
    for (const id of src('status', p.status, 'status')) {
      const s = sourcesById.get(id);
      if (!s || !SOCIAL.includes(s.type)) continue;
      if (!isDate(s.postedAt)) W('social-no-date', `status cites ${id} (${s.type}) without postedAt: a social page counts as proof of "open" only through a dated post, so it is not counted`);
      else if (!/\/(posts|p|reel|reels|videos|photo|photos|permalink)\b|story_fbid=|\/share\/|fbid=/i.test(s.url || '')) W('social-url-not-post', `${id} has postedAt but its url is the page, not the post: link the post itself so the date can be re-checked`);
    }
  }

  // geo
  if (p.geo != null) {
    const g = p.geo;
    if (!isObj(g) || typeof g.lat !== 'number' || typeof g.lng !== 'number') E('geo', 'geo needs numeric lat and lng (or omit geo)');
    else {
      if (g.lat < TH_BOX.latMin || g.lat > TH_BOX.latMax || g.lng < TH_BOX.lngMin || g.lng > TH_BOX.lngMax) E('geo-outside', `geo ${g.lat},${g.lng} is outside Thailand`);
      if (decimals(g.lat) < 5 || decimals(g.lng) < 5) E('geo-precision-digits', 'lat/lng need at least 5 decimal places (MAP-DATA-POLICY)');
      if (!GEO_PRECISION.includes(g.precision)) E('geo-precision', `geo.precision must be poi|site (road/area/centroid are never stored in content), got ${JSON.stringify(g.precision)}`);
      if (!GEO_VIA.includes(g.via)) E('geo-via', `geo.via must be one of ${GEO_VIA.join('|')}`);
      if ((g.via === 'osm' || g.via === 'overpass') && !/^(node|way|relation)\/\d+$/.test(g.osm || '')) E('geo-osm', 'geo via osm/overpass needs geo.osm like "node/123"');
      const c = provinceCoords[p.province];
      if (c && haversineM(c, g) <= 25) E('geo-centroid', `geo is ${haversineM(c, g).toFixed(0)} m from the ${p.province} centre point: a province centroid is not a place`);
      for (const id of src('geo', g, 'geo')) { const s = sourcesById.get(id); if (s && !GEO_SOURCE_TYPES.includes(s.type)) E('geo-source', `geo cites ${id} (${s.type}): a pin comes only from ${GEO_SOURCE_TYPES.join('|')} (MAP-DATA-POLICY), not from review sites, blogs, news or OTAs`); }
    }
  }

  // hours
  if (p.hours != null) {
    const h = p.hours;
    if (!isObj(h)) E('hours', 'hours must be an object');
    else {
      if (h.weekly != null) {
        if (!Array.isArray(h.weekly)) E('hours', 'hours.weekly must be an array');
        else h.weekly.forEach((r, i) => {
          const at = `hours.weekly[${i}]`;
          if (!Array.isArray(r?.d) || !r.d.length || r.d.some((d) => !DAYS.includes(d))) E('hours-days', `${at}.d must be an array of ${DAYS.join('|')} (not "mon-fri")`);
          if (!isTime(r?.open) || !isTime(r?.close)) E('hours-time', `${at} open/close must be "HH:MM" (close may be "24:00")`);
          else if (r.open === r.close) E('hours-time', `${at} open equals close`);
        });
      }
      if (h.closedDays != null && (!Array.isArray(h.closedDays) || h.closedDays.some((d) => !DAYS.includes(d)))) E('hours-days', 'hours.closedDays must be an array of day codes');
      if (Array.isArray(h.weekly) && Array.isArray(h.closedDays)) for (const r of h.weekly) for (const d of r?.d || []) if (h.closedDays.includes(d)) E('hours-conflict', `"${d}" is both open in weekly and in closedDays`);
      if (!h.weekly && !h.note) W('hours-empty', 'hours has neither weekly nor note');
      src('hours', h, 'hours');
    }
  }

  // price
  if (p.price != null) {
    const pr = p.price;
    if (!isObj(pr)) E('price', 'price must be an object');
    else {
      if (pr.level != null && ![1, 2, 3, 4].includes(pr.level)) E('price-level', 'price.level must be 1–4');
      if (pr.currency != null && pr.currency !== 'THB') E('price-currency', 'price.currency must be "THB"');
      if ((pr.min != null || pr.max != null) && pr.currency !== 'THB') E('price-currency', 'price with min/max needs currency "THB"');
      for (const k of ['min', 'max']) if (pr[k] != null && !(Number.isFinite(pr[k]) && pr[k] >= 0)) E('price-range', `price.${k} must be a number ≥ 0`);
      if (Number.isFinite(pr.min) && Number.isFinite(pr.max) && pr.min > pr.max) E('price-range', 'price.min is greater than price.max');
      if (pr.per != null && !PRICE_PER.includes(pr.per)) E('price-per', `price.per must be one of ${PRICE_PER.join('|')}`);
      if ((pr.min != null || pr.max != null) && pr.per == null) E('price-per', 'price with min/max needs per');
      if (pr.entry != null) for (const k of ['thai', 'foreigner', 'child']) if (pr.entry[k] != null && !(Number.isFinite(pr.entry[k]) && pr.entry[k] >= 0)) E('price-range', `price.entry.${k} must be a number ≥ 0`);
      src('price', pr, 'price');
    }
  }

  // filters + practical (3 states)
  for (const [group, keys] of [['filters', FILTERS], ['practical', PRACTICAL]]) {
    const g = p[group];
    if (g == null) continue;
    if (!isObj(g)) { E(group, `${group} must be an object`); continue; }
    for (const [k, val] of Object.entries(g)) {
      const at = `${group}.${k}`;
      if (!keys.includes(k)) { E('unknown-key', `${at} is not a known ${group} key (${keys.join('|')})`); continue; }
      const allowed = k === 'reservation' ? [...TRI, 'recommended'] : TRI;
      if (!isObj(val) || !allowed.includes(val.v)) { E('tri-state', `${at}.v must be one of ${allowed.join('|')} (strings, not booleans)`); continue; }
      if (val.v === 'unknown') { if (val.src) src(at, val, at); continue; }
      const ids = src(at, val, at);
      if (group === 'filters' && k === 'halal' && val.v === 'yes') {
        const ok = ids.some((id) => { const s = sourcesById.get(id); return s && (s.type === 'cicot' || (s.tier === 'A' && (s.type === 'gov'))); });
        if (!ok) E('halal-evidence', 'filters.halal "yes" needs a CICOT source (or an Islamic Committee certificate as a tier-A gov source). "No pork" alone = unknown + note (PLACE-SCHEMA §5)');
      }
      if (group === 'filters' && RISKY_FILTERS.includes(k) && val.v === 'yes') W('risky-topic', `${at} = yes is a risky topic: needs high confidence + human review before the app shows it`);
    }
  }

  // food / visit
  if (p.food != null) { if (!isObj(p.food)) E('food', 'food must be an object'); else src('food', p.food, 'food'); }
  if (p.visit != null) {
    if (!isObj(p.visit)) E('visit', 'visit must be an object');
    else { if (p.visit.minutes != null && !(Number.isInteger(p.visit.minutes) && p.visit.minutes > 0)) E('visit', 'visit.minutes must be a positive integer'); src('visit', p.visit, 'visit'); }
  }
  // closed = risky: ≥2 independent publishers
  if (p.status?.v === 'closed') {
    const pubs = new Set((p.status.src || []).map((id) => sourcesById.get(id)?.publisher).filter(Boolean));
    if (pubs.size < 2) E('closed-evidence', 'status "closed" needs ≥2 independent publishers (VERIFICATION-POLICY §5)');
  }
  if (isObj(p.externalIds) && p.externalIds.googlePlaceId != null && typeof p.externalIds.googlePlaceId !== 'string') E('external', 'externalIds.googlePlaceId must be a string');
  if (Array.isArray(p.media)) p.media.forEach((m, i) => { if (!isStr(m?.src)) E('media', `media[${i}].src is required`); if (!isStr(m?.credit) || !isStr(m?.license)) W('media-credit', `media[${i}] needs credit + license`); });

  // category minimums (warnings — §6)
  const want = { eat: ['hours', 'price', 'food'], cafe: ['hours', 'price', 'food'], see: ['hours', 'price', 'visit'], kids: ['hours', 'price', 'visit'], shop: ['hours', 'price'], stay: ['geo', 'price'] }[p.category] || [];
  for (const k of want) if (p[k] == null) W('category-minimum', `${p.category} should have ${k} when a source has it (§6)`);

  // computed fields
  const fc = {}, fv = {};
  const fieldKeys = Object.keys(cited);
  for (const k of fieldKeys) {
    const ttl = TTL[k.split('.')[0]];
    const r = fieldConfidence(k, cited[k], sourcesById, ttl === undefined ? 365 : ttl);
    fc[k] = r.confidence; if (r.verifiedAt) fv[k] = r.verifiedAt;
  }
  if (p.status?.v === 'closed' && fc.status === 'high') { /* ok */ }
  const pageFields = PAGE_LEVEL.filter((k) => k in fc);
  const pageConf = pageFields.length ? pageFields.reduce((m, k) => (RANK[fc[k]] < RANK[m] ? fc[k] : m), 'high') : 'unknown';
  const computed = { confidence: pageConf, fieldConfidence: fc, fieldVerifiedAt: fv };
  for (const k of fieldKeys) if (fc[k] === 'unknown' && cited[k].length) W('expired', `${k}: every cited source is outside its ${TTL[k.split('.')[0]] ?? 365}-day window or unusable → unknown`);

  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const stale = COMPUTED.filter((k) => p[k] !== undefined && !same(p[k], computed[k]));
  if (!WRITE) for (const k of stale) E('computed-mismatch', `${k} differs from what the checker computes (${JSON.stringify(computed[k])}). Writers leave it out; run with --write to set it`);

  return { file, id: p.id, place: p, errors, warnings, computed };
}

// ── cross-check pages (placeId on pages and cards) ───────────────────────────────
function checkPages(results) {
  const out = [];
  let files = [];
  try {
    files = execFileSync('git', ['-C', ROOT, 'grep', '-l', '"placeId"', '--', 'astro/src/content'], { encoding: 'utf8' }).split('\n').filter(Boolean);
  } catch (e) { if (e.status !== 1) out.push({ code: 'pages-scan', msg: `git grep failed: ${e.message}` }); }
  const known = new Set(results.filter((r) => r.id).map((r) => r.id));
  const scannedAll = inputs.length === 1 && path.resolve(inputs[0]) === path.join(ROOT, '_internal/places');
  for (const f of files) {
    let j; try { j = JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8')); } catch { continue; }
    const ids = [];
    if (j.placeId) ids.push(['top', j.placeId]);
    (j.blocks || []).forEach((b, i) => { if (b?.placeId) ids.push([`blocks[${i}]`, b.placeId]); });
    for (const [at, id] of ids) if (!known.has(id) && scannedAll) out.push({ code: 'placeid-dangling', msg: `${f} ${at}: placeId "${id}" has no file in _internal/places` });
  }
  for (const r of results) {
    const pages = r.place?.pages;
    if (!isObj(pages)) continue;
    for (const [loc, slug] of Object.entries(pages)) {
      if (!isStr(slug)) continue;
      const dirs = loc === 'th' ? ['articles', 'reviews'] : [`articles-${loc}`, `reviews-${loc}`];
      const hit = dirs.map((d) => path.join(ROOT, 'astro/src/content', d, slug + '.json')).find((p) => fs.existsSync(p));
      if (!hit) { r.warnings.push({ code: 'page-missing', msg: `pages.${loc} "${slug}" has no content file yet` }); continue; }
      try { const j = JSON.parse(fs.readFileSync(hit, 'utf8')); if (j.placeId !== r.id) r.errors.push({ code: 'page-placeid', msg: `pages.${loc} ${slug}.json must carry "placeId": "${r.id}" (has ${JSON.stringify(j.placeId)})` }); } catch { /* reported by the site's own gate */ }
    }
  }
  return out;
}

// ── main ──────────────────────────────────────────────────────────────────────────
const files = [];
for (const i of inputs) {
  const p = path.resolve(i);
  if (!fs.existsSync(p)) { if (i === inputs[0] && inputs.length === 1 && p === path.join(ROOT, '_internal/places')) { console.log('no place files yet (_internal/places does not exist)'); process.exit(0); } console.error(`not found: ${i}`); process.exit(2); }
  walk(p, files);
}
const ctx = { ids: new Map() };
const results = files.map((f) => checkFile(f, ctx));
const global = NO_PAGES ? [] : checkPages(results);

if (WRITE) for (const r of results) {
  if (r.errors.length || !r.computed) continue;
  const p = r.place, before = JSON.stringify(p);
  Object.assign(p, r.computed);
  if (JSON.stringify(p) !== before) fs.writeFileSync(r.file, JSON.stringify(p, null, 2) + '\n');
}

const nErr = results.reduce((n, r) => n + r.errors.length, 0) + global.length;
const nWarn = results.reduce((n, r) => n + r.warnings.length, 0);
if (JSON_OUT) {
  console.log(JSON.stringify({ today: TODAY, files: results.map(({ place, ...r }) => ({ ...r, file: path.relative(ROOT, r.file) })), global, errors: nErr, warnings: nWarn }, null, 2));
} else {
  for (const r of results) {
    const rel = path.relative(ROOT, r.file);
    const tag = r.errors.length ? 'FAIL' : 'ok  ';
    console.log(`${tag} ${rel}${r.computed ? `  · confidence ${r.computed.confidence}` : ''}`);
    for (const e of r.errors) console.log(`     ✖ [${e.code}] ${e.msg}`);
    for (const w of r.warnings) console.log(`     ⚠ [${w.code}] ${w.msg}`);
  }
  for (const g of global) console.log(`FAIL ${g.msg} [${g.code}]`);
  console.log(`\n${results.length} place file(s) · ${nErr} error(s) · ${nWarn} warning(s) · today=${TODAY}${WRITE ? ' · --write' : ''}`);
}
process.exit(nErr ? 1 : 0);
