// node stale.mjs <loc>            — list article units whose src no longer matches articles-en (EN changed after extract)
// node stale.mjs <loc> --refresh  — for those units: rewrite src from current EN, keep every translation whose
//                                   English text is unchanged (matched by text, so a removed card that shifts
//                                   indexes still reuses the right translation), drop the rest → check-unit then
//                                   lists the missing ids for an agent to fill. Old src/<loc> are kept as *.bak.
// Why: `assemble <loc> all` rebuilds every file from CURRENT EN + the unit. A unit translated from an older EN
// lays old text over the new structure (hi, 2026-12-03: hat-yai-cafe-guide would have put the removed café's
// text on the card that replaced it). Run this before every final assemble.
import fs from 'node:fs';
import path from 'node:path';
import { C, WORK, ARGS, collect, idOf, readJson, unitSrc, unitOut, lines } from './lib.mjs';

const refresh = ARGS.includes('--refresh');
let n = 0;
for (const slug of lines(path.join(WORK, 'pending.txt'))) {
  const en = readJson(path.join(C, 'articles-en', slug + '.json'));
  const fresh = {}; for (const [p, v] of collect(en)) fresh[idOf(p, en)] = v;
  const oldSrc = readJson(unitSrc(slug));
  const diff = [...new Set([...Object.keys(fresh), ...Object.keys(oldSrc)])].filter((k) => fresh[k] !== oldSrc[k]);
  if (!diff.length) continue;
  n++;
  if (!refresh) { console.log(slug, diff.length, diff.slice(0, 6).join(' ')); continue; }
  const oldOut = fs.existsSync(unitOut(slug)) ? readJson(unitOut(slug)) : {};
  fs.copyFileSync(unitSrc(slug), unitSrc(slug) + '.bak');
  if (fs.existsSync(unitOut(slug))) fs.copyFileSync(unitOut(slug), unitOut(slug) + '.bak');
  const byText = new Map();
  for (const [k, v] of Object.entries(oldSrc)) if (oldOut[k] !== undefined && !byText.has(v)) byText.set(v, oldOut[k]);
  const out = {}, todo = [];
  for (const [k, v] of Object.entries(fresh)) {
    if (oldSrc[k] === v && oldOut[k] !== undefined) out[k] = oldOut[k];
    else if (byText.has(v)) out[k] = byText.get(v);
    else todo.push(k);
  }
  fs.writeFileSync(unitSrc(slug), JSON.stringify(fresh, null, 1));
  fs.writeFileSync(unitOut(slug), JSON.stringify(out, null, 1));
  console.log(slug, 'to translate:', todo.length, todo.join(' '));
}
console.log(`stale units: ${n}${refresh && n ? ' (refreshed — give the slugs to an agent: "add only the missing ids, keep the rest")' : ''}`);
