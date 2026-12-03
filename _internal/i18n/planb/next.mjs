// node next.mjs <loc> [n]     — mark & print the next n batch indexes not yet handed to an agent
// node next.mjs <loc> status  — how many units are written / passing
// node next.mjs <loc> redo <i> — un-mark batch i (agent died) so `next` hands it out again
import fs from 'node:fs';
import path from 'node:path';
import fsP from 'node:fs';
import { WORK, ARGS, unitOut, checkUnit } from './lib.mjs';
const B = JSON.parse(fs.readFileSync(path.join(WORK, 'batches.json'), 'utf8'));
const LF = path.join(WORK, 'launched.json');
let launched = fs.existsSync(LF) ? JSON.parse(fs.readFileSync(LF, 'utf8')) : [];
if (ARGS[0] === 'status') {
  let ok = 0, bad = [], missing = [];
  B.forEach((b, i) => b.forEach((s) => { if (!fsP.existsSync(unitOut(s))) { missing.push(i); return; } checkUnit(s).ok ? ok++ : bad.push(s); }));
  console.log(`launched ${launched.length}/${B.length} batches · units ok ${ok} · failing ${bad.length} · not written ${missing.length}`);
  if (bad.length) console.log('failing: ' + bad.join(' '));
  const notDone = [...new Set(missing)].filter((i) => launched.includes(i));
  if (notDone.length) console.log('launched but unwritten batches: ' + notDone.join(' '));
} else if (ARGS[0] === 'redo') {
  launched = launched.filter((i) => i !== Number(ARGS[1])); fs.writeFileSync(LF, JSON.stringify(launched));
} else {
  const n = Number(ARGS[0] || 1); const out = [];
  for (let i = 0; i < B.length && out.length < n; i++) if (!launched.includes(i)) { launched.push(i); out.push(i); }
  fs.writeFileSync(LF, JSON.stringify(launched));
  for (const i of out) console.log(i + '\t' + B[i].join(', '));
}
