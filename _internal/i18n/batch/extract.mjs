// Step 1 — pull translatable text out of an EN article as units {path: English}.
// usage (repo root): node _internal/i18n/batch/extract.mjs <slug> <workdir> [splitAtBlock=5]
// writes <workdir>/units-all.json, units-A.json (top + blocks 0..N), units-B.json (rest + faq/related/rail)
// Frozen fields (links, ids, coords, ranks, dates, images...) are never sent to the model, so they cannot break.
import fs from 'node:fs';
const [,, slug, dir, splitArg] = process.argv;
if (!slug || !dir) { console.error('usage: extract.mjs <slug> <workdir> [splitAtBlock]'); process.exit(1); }
const SPLIT = Number(splitArg ?? 5);
export const SKIP = new Set(['href','src','creditHref','mapHref','fbHref','fbPage','igPost','libImg','libCreditHref','stayHref','ctaHref','heroCreditHref','img','id','lat','lng','rank','time','score','rating','ratingCount','ratingSrc','kind','slug','provider','emoji','icon','e','s','cls','heroImg','image','regionHref','cityHref','crumbHref','canonical','ogImage','nameEn','veg','halal','englishMenu','date','modifiedDate','publishedDate','factCheckedDate','placeId','pageHref','crumbCityHref','heroEmoji','type','cluster','priceUsd']);
const en = JSON.parse(fs.readFileSync(`astro/src/content/articles-en/${slug}.json`, 'utf8'));
const units = {};
(function walk(v, p) {
  if (Array.isArray(v)) return v.forEach((x, i) => walk(x, [...p, i]));
  if (v && typeof v === 'object') { for (const k of Object.keys(v)) if (!SKIP.has(k)) walk(v[k], [...p, k]); return; }
  if (typeof v === 'string' && v.trim()) units[p.join('.')] = v;
})(en, []);
fs.mkdirSync(dir, { recursive: true });
const A = {}, B = {};
for (const [k, v] of Object.entries(units)) {
  const m = k.match(/^blocks\.(\d+)/);
  if (m ? Number(m[1]) <= SPLIT : !/^(faq|related|rail)/.test(k)) A[k] = v; else B[k] = v;
}
for (const [n, o] of [['all', units], ['A', A], ['B', B]]) fs.writeFileSync(`${dir}/units-${n}.json`, JSON.stringify(o, null, 1));
const words = o => Object.values(o).join(' ').replace(/<[^>]+>/g, ' ').split(/\s+/).length;
console.log('units', Object.keys(units).length, '| A', Object.keys(A).length, words(A), 'words | B', Object.keys(B).length, words(B), 'words');
