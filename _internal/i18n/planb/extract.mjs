// node extract.mjs <loc>
//   pending = articles that articles-zh has and articles-<loc> lacks (getting-around files excluded — another stream owns them)
//   writes work/<loc>/pending.txt, units/<slug>.src.json ({id: English}) and batches.json (same city together, ≤38 KB EN / ≤5 slugs)
import fs from 'node:fs';
import path from 'node:path';
import { C, LOC, WORK, collect, idOf, readJson, unitSrc } from './lib.mjs';
const have = new Set(fs.existsSync(path.join(C, `articles-${LOC}`)) ? fs.readdirSync(path.join(C, `articles-${LOC}`)) : []);
const slugs = fs.readdirSync(path.join(C, 'articles-zh')).filter((f) => f.endsWith('.json') && !have.has(f))
  .map((f) => f.slice(0, -5)).filter((s) => !/getting-around/.test(s)).sort();
fs.writeFileSync(path.join(WORK, 'pending.txt'), slugs.join('\n') + '\n');
const info = [];
for (const slug of slugs) {
  const en = readJson(path.join(C, 'articles-en', slug + '.json'));
  const units = {};
  for (const [p, v] of collect(en)) units[idOf(p, en)] = v;
  fs.writeFileSync(unitSrc(slug), JSON.stringify(units, null, 1));
  const bytes = Object.values(units).reduce((a, v) => a + Buffer.byteLength(v), 0);
  info.push({ slug, city: en.crumbCity || '', bytes });
}
const LIMIT = 38000;
info.sort((a, b) => (a.city + a.slug).localeCompare(b.city + b.slug));
const batches = []; let cur = [], sum = 0;
for (const it of info) {
  if (cur.length && (sum + it.bytes > LIMIT || cur.length >= 5)) { batches.push(cur); cur = []; sum = 0; }
  cur.push(it.slug); sum += it.bytes;
}
if (cur.length) batches.push(cur);
fs.writeFileSync(path.join(WORK, 'batches.json'), JSON.stringify(batches));
console.log(`${LOC}: pending ${slugs.length} · batches ${batches.length} · EN bytes ${info.reduce((a, b) => a + b.bytes, 0)}`);
