// Step 3 — rebuild the locale file from EN + translated units.
// usage (repo root): node _internal/i18n/batch/assemble.mjs <slug> <loc> <workdir>
// Reads <workdir>/units-all.json + done-<loc>-A.json + done-<loc>-B.json.
// Frozen fields stay byte-identical to EN. lat/lng on cards are copied from the THAI file by placeId
// (deleted where TH has none) — TH is the coordinate source of truth (check-coords flags twin-drift otherwise).
import fs from 'node:fs';
const [,, slug, loc, dir] = process.argv;
if (!slug || !loc || !dir) { console.error('usage: assemble.mjs <slug> <loc> <workdir>'); process.exit(1); }
const read = p => JSON.parse(fs.readFileSync(p, 'utf8'));
const en = read(`astro/src/content/articles-en/${slug}.json`);
const th = read(`astro/src/content/articles/${slug}.json`);
const tr = { ...read(`${dir}/done-${loc}-A.json`), ...read(`${dir}/done-${loc}-B.json`) };
const units = read(`${dir}/units-all.json`);
const out = structuredClone(en);
let set = 0;
for (const k of Object.keys(units)) {
  if (!(k in tr)) throw new Error('missing ' + k);
  const p = k.split('.'); let o = out; for (let i = 0; i < p.length - 1; i++) o = o[p[i]];
  o[p.at(-1)] = tr[k]; set++;
}
const thBy = Object.fromEntries((th.blocks || []).filter(b => b.placeId).map(b => [b.placeId, b]));
for (const b of out.blocks || []) {
  if (!b.placeId) continue;
  const t = thBy[b.placeId]; if (!t) throw new Error('no TH card for ' + b.placeId);
  if ('lat' in t) { b.lat = t.lat; b.lng = t.lng; } else { delete b.lat; delete b.lng; }
}
fs.writeFileSync(`astro/src/content/articles-${loc}/${slug}.json`, JSON.stringify(out, null, 2) + '\n');
console.log(loc, slug, 'set', set, 'units');
