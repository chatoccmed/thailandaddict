/* B1 — copy frozen fields from the English twin into translated files. No AI.

   A translated file is assembled from EN once. After that, EN keeps moving:
   s1 swaps a dead Agoda link, adds or drops a pin, bumps modifiedDate. Those
   fields are not prose, so the translation should simply follow EN — but
   nobody copies them, and the twin gates (validate-article-twin, validate-hub-twin,
   check-coords) go red on hundreds of files that are otherwise fine.

   What it changes, and nothing else:
     · scalar values under a FROZEN key (per collection, the same keys the two
       twin validators demand byte-identical) that differ from EN at the same path
     · a FROZEN key that EN has and the translation lacks (added, in EN's key order)
     · a FROZEN key that the translation has and EN lacks (removed)
   Only where the structure lines up: an array of a different length, or a
   value of a different type, is reported and left alone (that is B3 work).

   Deliberately NOT synced:
     · `time` — often a translatable word ("Morning"); that is B2 (validator fix)
     · `kind` — a different block kind means a different structure, not a stale field
     · lat/lng when the Thai file (the single source of truth for coordinates)
       disagrees with EN at that path — reported instead, so pins fixed to the
       Thai position (06fb0d40, A7) are never undone
     · href/src values that differ only by URL-encoding (the validators accept both)

   Only SAFE changes are written (same thing, only stale: dates, a coordinate the Thai
   file confirms, a field EN has and the translation lacks, a booking/breadcrumb link
   that differs only by its Thai/locale variant). Everything else is listed under
   "review" in --out: EN content moved (a different related hotel, a new badge) and
   the prose beside it needs a person. Files are written back in their own layout
   (2-space, 1-space, 4, tab, minified); an unknown layout is skipped.

   usage (repo root):
     node _internal/i18n/sync-from-en.mjs [--locales zh,ru,ko,ja,he,ar] [--collections articles,reviews,roundups]
                                          [--keys ctaHref,lat,...] [--only <slug>] [--out report.json] [--apply]
   default = dry run · hi is excluded by default (Plan-B room owns articles-hi while it runs). */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const C = path.join(ROOT, 'astro/src/content');
const arg = (f, d) => { const i = process.argv.indexOf(f); return i > 0 ? process.argv[i + 1] : d; };
const APPLY = process.argv.includes('--apply');
const LOCALES = arg('--locales', 'zh,ru,ko,ja,he,ar').split(',').filter(Boolean);
const COLLS = arg('--collections', 'articles,reviews,roundups').split(',').filter(Boolean);
const ONLY = arg('--only', null);
const OUT = arg('--out', null);
const KEY_FILTER = arg('--keys', null) ? new Set(arg('--keys').split(',')) : null;

/* articles: validate-article-twin FROZEN, minus time (B2) and kind (structure) */
const ARTICLE_KEYS = ['href', 'src', 'creditHref', 'mapHref', 'fbHref', 'fbPage', 'igPost',
  'libImg', 'libCreditHref', 'stayHref', 'ctaHref', 'heroCreditHref', 'img', 'id', 'lat', 'lng',
  'rank', 'score', 'rating', 'ratingCount', 'ratingSrc',
  'slug', 'provider', 'emoji', 'icon', 'e', 's', 'cls',
  'heroImg', 'image', 'regionHref', 'cityHref', 'crumbHref', 'canonical', 'ogImage', 'nameEn',
  'veg', 'halal', 'englishMenu', 'date', 'modifiedDate', 'publishedDate',
  'canonicalSlug', 'factCheckedDate', 'placeId', 'pageHref', 'crumbCityHref'];
/* reviews/roundups: validate-hub-twin IDENTICAL_KEYS (link/id/fact keys) + coords/dates.
   Left out on purpose: heroSub1/heroSub2/typeEn/streetAddress/addr/priceRange/qiPrice/priceBig —
   they are display strings; if one differs, a person should look, not a script. */
const HUB_KEYS = ['slug', 'cluster', 'image', 'heroImg', 'heroSub2Href',
  'addressCountry', 'parentHref', 'parentCrumbUrl', 'crumbCityHref', 'countryHref',
  'mapImg', 'navReviewHref', 'agodaUrl', 'bookingUrl', 'tripUrl', 'reviewUrl',
  'bookingAgoda', 'bookingBooking', 'bookingTrip',
  'img', 'icon', 'id', 'rank', 'rankColor', 'badgeColor', 'badgeStyle', 'stars',
  'src', 'href', 'heroCreditHref', 'libCreditHref', 'creditHref', 'ctaHref', 'stayHref', 'mapHref',
  'lat', 'lng', 'modifiedDate', 'publishedDate', 'factCheckedDate', 'canonicalSlug', 'ratingSrc', 'placeId'];
const KEYS = { articles: new Set(ARTICLE_KEYS), reviews: new Set(HUB_KEYS), roundups: new Set(HUB_KEYS) };
const COORD = new Set(['lat', 'lng']);

const typeOf = (v) => (Array.isArray(v) ? 'array' : v === null ? 'null' : typeof v);
const isScalar = (v) => v === null || ['string', 'number', 'boolean'].includes(typeof v);
const get = (o, p) => p.reduce((a, k) => (a == null ? undefined : a[k]), o);
const sameUrl = (a, b) => { if (a === b) return true; if (typeof a !== 'string' || typeof b !== 'string') return false; try { return decodeURIComponent(a) === decodeURIComponent(b); } catch { return false; } };

const changes = [];   /* {file, path, op, from, to, safe, why} */
const held = [];      /* {file, path, why} — structure differs: left alone (B3) */
const formatSkip = [];
let filesScanned = 0, filesTouched = 0;

/* Pass 1 only collects. Nothing is mutated until a change is classified safe. */
function scan(ctx, en, tr, p) {
  const keys = KEYS[ctx.coll];
  const want = (k) => keys.has(k) && (KEY_FILTER ? KEY_FILTER.has(k) : true);
  if (Array.isArray(en)) {
    if (!Array.isArray(tr)) return;
    if (en.length !== tr.length) { held.push({ file: ctx.rel, path: p.join('.'), why: `array length ${tr.length} vs EN ${en.length}` }); return; }
    en.forEach((v, i) => scan(ctx, v, tr[i], [...p, i]));
    return;
  }
  if (!en || typeof en !== 'object' || !tr || typeof tr !== 'object' || Array.isArray(tr)) return;
  for (const k of Object.keys(en)) {
    const kp = [...p, k];
    if (!(k in tr)) { if (want(k) && isScalar(en[k])) changes.push({ file: ctx.rel, path: kp, op: 'add', from: undefined, to: en[k] }); continue; }
    const a = en[k], b = tr[k];
    if (want(k) && isScalar(a)) {
      if (!isScalar(b)) { held.push({ file: ctx.rel, path: kp.join('.'), why: `type ${typeOf(b)} vs EN ${typeOf(a)}` }); continue; }
      if (a === b || sameUrl(a, b) || (typeof a === 'number' && String(a) === String(b))) continue;
      changes.push({ file: ctx.rel, path: kp, op: 'set', from: b, to: a });
      continue;
    }
    scan(ctx, a, b, kp);
  }
  for (const k of Object.keys(tr)) if (!(k in en) && want(k) && isScalar(tr[k])) changes.push({ file: ctx.rel, path: [...p, k], op: 'remove', from: tr[k], to: undefined });
}

/* SAFE = the same thing, only stale. Anything else means EN's content moved
   (a different related hotel, a new badge, a new parent list) and the prose
   next to it is probably stale too — a person re-translates that object. */
const DATES = new Set(['modifiedDate', 'publishedDate', 'factCheckedDate']);
const ADD_OK = new Set(['canonicalSlug', 'mapImg', 'heroCreditHref', 'lat', 'lng']);
const LINKS = new Set(['ctaHref', 'stayHref', 'agodaUrl', 'bookingUrl', 'tripUrl', 'bookingAgoda', 'bookingBooking', 'bookingTrip', 'heroSub2Href', 'parentCrumbUrl', 'mapHref', 'href']);
const norm = (u) => String(u)
  .replace(/^https?:\/\/(www\.)?agoda\.com\/[a-z]{2}-[a-z]{2}\//, 'https://www.agoda.com/')
  .replace(/^https?:\/\/(th|www)\.trip\.com\//, 'https://www.trip.com/')
  .replace(/^https?:\/\/(www\.)?booking\.com\/(.*)\.th\.html/, 'https://www.booking.com/$2.html')
  .replace(/^(https:\/\/thailandaddict\.com)\/(?:en|zh|ru|ko|ja|hi|he|ar)\//, '$1/')
  .replace(/[?&](?:lang|locale|language)=[^&]*/g, '');
function classify(c, ctx) {
  const k = c.path[c.path.length - 1];
  if (COORD.has(k)) {
    const thVal = ctx.th ? get(ctx.th, c.path) : undefined;
    if (!ctx.th) return [false, 'coord: no Thai file to confirm'];
    if (c.op === 'remove' ? thVal === undefined : String(thVal) === String(c.to)) return [true, 'coord agrees with TH'];
    return [false, `coord ${c.op}: TH=${thVal} EN=${c.to} — Thai wins`];
  }
  if (DATES.has(k)) return [true, 'date'];
  if (c.op === 'add' && ADD_OK.has(k)) return [true, 'field EN has, translation lacks'];
  if (c.op === 'set' && LINKS.has(k)) {
    try { if (decodeURIComponent(norm(c.from)) === decodeURIComponent(norm(c.to))) return [true, 'same link, Thai/locale variant']; } catch {}
  }
  return [false, 'EN content changed — re-translate this object'];
}

function setAt(tr, en, c) {
  const parentPath = c.path.slice(0, -1), k = c.path[c.path.length - 1];
  const parent = parentPath.length ? get(tr, parentPath) : tr;
  if (c.op === 'set') { parent[k] = c.to; return; }
  if (c.op === 'remove') { delete parent[k]; return; }
  /* add: put the key right after the key that precedes it in EN */
  const enParent = parentPath.length ? get(en, parentPath) : en;
  const enKeys = Object.keys(enParent);
  let after = null;
  for (let i = enKeys.indexOf(k) - 1; i >= 0; i--) if (enKeys[i] in parent) { after = enKeys[i]; break; }
  const entries = Object.entries(parent);
  const at = after === null ? 0 : entries.findIndex(([x]) => x === after) + 1;
  entries.splice(at, 0, [k, c.to]);
  for (const x of Object.keys(parent)) delete parent[x];
  for (const [x, v] of entries) parent[x] = v;
}

/* write back in the file's own layout (2-space, 1-space, 4, tab, minified) */
function layoutOf(raw, obj) {
  for (const ind of [2, 1, 4, '\t', 0]) {
    const s = ind ? JSON.stringify(obj, null, ind) : JSON.stringify(obj);
    if (raw === s) return { ind, nl: '' };
    if (raw === s + '\n') return { ind, nl: '\n' };
  }
  return null;
}

for (const coll of COLLS) {
  for (const loc of LOCALES) {
    const dir = path.join(C, `${coll}-${loc}`);
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json'))) {
      if (ONLY && f !== ONLY + '.json') continue;
      const enP = path.join(C, `${coll}-en`, f);
      if (!fs.existsSync(enP)) continue;
      const rel = `${coll}-${loc}/${f}`;
      const raw = fs.readFileSync(path.join(dir, f), 'utf8');
      let tr, en, th = null;
      try { tr = JSON.parse(raw); en = JSON.parse(fs.readFileSync(enP, 'utf8')); } catch { held.push({ file: rel, path: '', why: 'does not parse' }); continue; }
      const thP = path.join(C, coll, f);
      if (fs.existsSync(thP)) { try { th = JSON.parse(fs.readFileSync(thP, 'utf8')); } catch { /* no TH confirm */ } }
      filesScanned++;
      const before = changes.length;
      scan({ coll, rel }, en, tr, []);
      const mine = changes.slice(before);
      for (const c of mine) { const [safe, why] = classify(c, { th }); c.safe = safe; c.why = why; }
      const safe = mine.filter((c) => c.safe);
      if (!safe.length) continue;
      const lay = layoutOf(raw, tr);
      if (!lay) { formatSkip.push(rel); for (const c of safe) { c.safe = false; c.why = 'format: layout not recognised'; } continue; }
      filesTouched++;
      for (const c of safe) setAt(tr, en, c);
      if (APPLY) {
        const out = (lay.ind ? JSON.stringify(tr, null, lay.ind) : JSON.stringify(tr)) + lay.nl;
        JSON.parse(out);
        fs.writeFileSync(path.join(dir, f), out);
      }
    }
  }
}
for (const c of changes) c.path = c.path.join('.');

/* summary: by collection-locale and by key */
const tally = (rows, f) => rows.reduce((m, r) => ((m[f(r)] = (m[f(r)] || 0) + 1), m), {});
const keyOf = (r) => String(r.path).split('.').filter((x) => !/^\d+$/.test(x)).pop() || '(file)';
const S = changes.filter((c) => c.safe), R = changes.filter((c) => !c.safe);
console.log(`${APPLY ? 'APPLIED' : 'DRY RUN'} · scanned ${filesScanned} files · ${S.length} safe changes in ${filesTouched} files · ${R.length} need a person · ${held.length} held (structure) · ${formatSkip.length} files with unknown layout`);
console.log('safe, by folder:', tally(S, (r) => r.file.split('/')[0]));
console.log('safe, by key:', tally(S, (r) => keyOf(r) + ':' + r.op));
console.log('need a person, by key:', tally(R, (r) => keyOf(r) + ':' + r.op));
console.log('need a person, files:', new Set(R.map((r) => r.file)).size, '· by folder:', tally(R, (r) => r.file.split('/')[0]));
console.log('held by reason:', tally(held, (r) => r.why.replace(/ \d+ vs EN \d+/, ' N vs EN M')));
if (OUT) { fs.writeFileSync(OUT, JSON.stringify({ apply: APPLY, safe: S, review: R, held, formatSkip }, null, 1)); console.log('full list →', OUT); }
