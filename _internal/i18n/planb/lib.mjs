// Shared helpers for "Plan-B" deep-content translation (articles + a few reviews) into one locale.
// Every script takes the locale as its FIRST argument:  node <script>.mjs <loc> ...
// Pipeline: extract (EN → units/<slug>.src.json) → agents write units/<slug>.<loc>.json → check-unit → assemble.
import fs from 'node:fs';
import path from 'node:path';

export const LOCALES = ['zh', 'ru', 'ko', 'ja', 'hi', 'he', 'ar'];
export const LOC = process.argv[2];
if (!LOCALES.includes(LOC)) {
  console.error(`first argument must be a locale: ${LOCALES.join(' | ')}  (got ${LOC})`);
  process.exit(2);
}
export const ARGS = process.argv.slice(3);

export const HERE = path.dirname(new URL(import.meta.url).pathname);
export const ROOT = path.resolve(HERE, '../../..');
export const C = path.join(ROOT, 'astro/src/content');
export const WORK = path.join(HERE, 'work', LOC);          // gitignored, survives reboots (unlike /tmp)
export const UNITS = path.join(WORK, 'units');
fs.mkdirSync(UNITS, { recursive: true });
export const unitOut = (slug) => path.join(UNITS, `${slug}.${LOC}.json`);
export const unitSrc = (slug) => path.join(UNITS, `${slug}.src.json`);

// A translation must contain at least some text in the target script.
const SCRIPT = {
  ja: /[぀-ヿ一-鿿]/, zh: /[一-鿿]/, ko: /[가-힯]/, ru: /[А-яЁё]/,
  hi: /[ऀ-ॿ]/, he: /[֐-׿]/, ar: /[؀-ۿ]/,
};
export const TARGET = SCRIPT[LOC];

// Copied byte-for-byte from the EN source, never sent to the translator.
// = validate-article-twin.mjs FROZEN (minus `time`, handled below) + the template's DO-NOT-TOUCH list.
const SKIP = new Set(['href', 'src', 'creditHref', 'mapHref', 'fbHref', 'fbPage', 'igPost',
  'libImg', 'libCreditHref', 'stayHref', 'ctaHref', 'heroCreditHref', 'img', 'id', 'lat', 'lng',
  'rank', 'score', 'rating', 'ratingCount', 'ratingSrc',
  'kind', 'slug', 'provider', 'emoji', 'icon', 'e', 's', 'cls',
  'heroImg', 'image', 'regionHref', 'cityHref', 'crumbHref', 'canonical', 'ogImage', 'nameEn',
  'veg', 'halal', 'englishMenu', 'date', 'modifiedDate', 'publishedDate',
  'type', 'cluster', 'crumbCityHref', 'heroEmoji', 'gmapsQuery', 'mapsLink', 'bookHref']);

export function translatable(pathArr, value, root) {
  if (typeof value !== 'string' || !/\p{L}/u.test(value)) return false;
  const key = [...pathArr].reverse().find((k) => typeof k === 'string');
  if (SKIP.has(key)) return false;
  if (pathArr.length === 1 && key === 'tags') return false;           // top-level planner vocabulary
  if (pathArr[0] === 'tags' && pathArr.length === 2) return false;
  if (/^https?:\/\//.test(value)) return false;
  if (pathArr[0] === 'blocks') {
    const b = root.blocks[pathArr[1]];
    if (b && b.kind === 'restaurant' && pathArr.length === 3 && key === 'name') return false;   // venue proper name
  }
  if (key === 'time') return !/\d/.test(value);                       // "Afternoon" yes, "09:00" no
  return true;
}

export function collect(obj) {
  const out = [];
  const walk = (v, p) => {
    if (Array.isArray(v)) return v.forEach((x, i) => walk(x, [...p, i]));
    if (v && typeof v === 'object') return Object.keys(v).forEach((k) => walk(v[k], [...p, k]));
    if (translatable(p, v, obj)) out.push([p, v]);
  };
  walk(obj, []);
  return out;
}

// id = dotted path; for blocks the kind is shown as "blocks.5:ranked.items.2.blurb" (context for the translator)
export function idOf(p, root) {
  return p.map((k, i) => (i === 1 && p[0] === 'blocks' ? `${k}:${root.blocks[k].kind}` : String(k))).join('.');
}
export function pathOf(id) {
  return id.split('.').map((s) => { s = s.replace(/:.*$/, ''); return /^\d+$/.test(s) ? Number(s) : s; });
}

export const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
export const lines = (p) => (fs.existsSync(p) ? fs.readFileSync(p, 'utf8').trim().split('\n').filter(Boolean) : []);

/* ---------- checks shared by the agent self-check and the assembler ---------- */
const THAI = /[฀-฾เ-๿]/;          // ฿ (U+0E3F) is allowed
const BRANDS = /\b(Thailandaddict|ThailandAddict|Agoda|Booking\.com|Booking|Trip\.com|Trip|Google|Klook|GetYourGuide|TripAdvisor|Wongnai|IHG|Michelin|Wikimedia|Commons|BY-SA|CC|SHA|Facebook|Instagram|Line|Grab|BTS|MRT|ATM|SIM|VIP|AI|USD|THB|km|kg|Wi-?Fi)\b/g;
const tagsOf = (s) => (String(s).match(/<[^>]+>/g) || []).map((t) => t.replace(/\s+/g, ' ')).sort().join('|');
const figures = (s) => {
  const t = String(s).replace(/(\d)[\s  ](?=\d{3}(?!\d))/g, '$1').replace(/(\d),(?=\d{3}(?!\d))/g, '$1').replace(/(\d),(?=\d{1,2}(?!\d))/g, '$1.');
  return {
    clocks: [...t.matchAll(/\b(\d{1,2})[:.](\d{2})\b/g)].map((m) => Number(m[1]) + ':' + m[2]),
    nums: [...t.replace(/\b\d{1,2}[:.]\d{2}\b/g, ' ').matchAll(/\d+(?:\.\d+)?/g)].map((m) => String(Number(m[0]))),
  };
};
const unmatched = (want, have) => { const pool = [...have]; return want.filter((n) => { const i = pool.indexOf(n); if (i < 0) return true; pool.splice(i, 1); return false; }); };

export function checkValue(id, en, tr) {
  const probs = [];
  if (typeof tr !== 'string' || !tr.trim()) return [`${id}: empty or not a string`];
  if (tagsOf(en) !== tagsOf(tr)) probs.push(`${id}: HTML tags/attributes differ from the source (every <tag ...> must be copied exactly, same count)`);
  if (/\uFFFD/.test(tr)) probs.push(`${id}: contains the broken-character mark U+FFFD — rewrite this value`);
  if (THAI.test(tr) && !THAI.test(en)) probs.push(`${id}: contains Thai script`);
  if (THAI.test(en)) {
    const want = (en.match(/[฀-฾เ-๿][฀-๿\s.]*/g) || []).map((x) => x.trim());
    for (const w of want) if (!tr.includes(w)) probs.push(`${id}: source Thai fragment "${w}" must be copied unchanged`);
  }
  const a = figures(en), b = figures(tr);
  const lostClocks = unmatched(a.clocks, b.clocks);
  const lostNums = unmatched(a.nums, b.nums).filter((n) => Number(n) >= 32);
  if (lostClocks.length || lostNums.length) probs.push(`${id}: figures missing from the translation [${[...lostClocks, ...lostNums].join(', ')}] — keep every price/time/number from the source, in Western digits 0-9`);
  const stripped = tr.replace(/<[^>]+>/g, ' ').replace(BRANDS, ' ').replace(/https?:\/\/\S+/g, ' ').replace(/\b[\w-]+(?:\.[\w-]+)+\/[^\s<"]*/g, ' ');
  const run = stripped.match(/(?:\b[A-Za-z][A-Za-z'’-]{2,}\b[^\p{L}]{0,3}){5,}/u);
  if (run) {
    const lower = (run[0].match(/\b[a-z][a-z'’-]{2,}\b/g) || []).filter((w) => !/^(the|and|for|with|from|near|into|onto|de|la|le|by|at|of)$/.test(w));
    if (lower.length >= 3) probs.push(`${id}: looks untranslated English: "${run[0].trim().slice(0, 70)}"`);
  }
  if (/[a-z]{3,}\s+[a-z]{3,}\s+[a-z]{3,}/.test(en.replace(/<[^>]+>/g, ' ')) && !TARGET.test(tr)) probs.push(`${id}: no ${LOC} text in the translation`);
  return probs;
}

export function checkUnit(slug) {
  const src = readJson(unitSrc(slug));
  const outP = unitOut(slug);
  if (!fs.existsSync(outP)) return { ok: false, probs: ['missing ' + outP] };
  let out;
  try { out = readJson(outP); } catch (e) { return { ok: false, probs: ['does not parse as JSON: ' + e.message] }; }
  const probs = [];
  for (const id of Object.keys(src)) {
    if (!(id in out)) { probs.push(`${id}: missing`); continue; }
    probs.push(...checkValue(id, src[id], out[id]));
  }
  for (const id of Object.keys(out)) if (!(id in src)) probs.push(`${id}: not in the source (do not add or rename ids)`);
  return { ok: probs.length === 0, probs };
}
