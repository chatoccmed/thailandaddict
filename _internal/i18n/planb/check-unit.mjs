// node check-unit.mjs <loc> <slug> [<slug>...]  — self-check translated unit files (agents run this)
import { ARGS, checkUnit } from './lib.mjs';
let bad = 0;
for (const slug of ARGS) {
  const r = checkUnit(slug);
  if (r.ok) console.log(`OK ${slug}`);
  else { bad++; console.log(`FAIL ${slug} (${r.probs.length})`); for (const p of r.probs.slice(0, 40)) console.log('  - ' + p); }
}
process.exit(bad ? 1 : 0);
