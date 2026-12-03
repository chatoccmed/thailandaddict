// Step 2b — the translator agent runs this on its own output before handing it back.
// usage: node _internal/i18n/batch/check-units.mjs <units.json> <done.json>
// Checks: same keys · same HTML tags · same hrefs · no Thai script · every number kept · not left in English.
// Numbers: thousands separators (1,000 / 1 000) and the decimal comma (ru/… "4,1") are normalised first.
import fs from 'node:fs';
const [,, uP, dP] = process.argv;
const U = JSON.parse(fs.readFileSync(uP, 'utf8'));
let D; try { D = JSON.parse(fs.readFileSync(dP, 'utf8')); } catch (e) { console.log('DOES NOT PARSE: ' + e.message); process.exit(1); }
const errs = [];
for (const k of Object.keys(U)) if (!(k in D)) errs.push('missing key ' + k);
for (const k of Object.keys(D)) if (!(k in U)) errs.push('extra key ' + k);
const tags = s => (String(s).match(/<\/?[a-z][a-z0-9]*/gi) || []).map(t => t.toLowerCase()).sort().join(',');
const hrefs = s => (String(s).match(/href="[^"]*"/g) || []).sort().join(' ');
const norm = s => String(s).replace(/(\d)[\s  ,](?=\d{3}(?!\d))/g, '$1').replace(/(\d),(?=\d{1,2}(?!\d))/g, '$1.');
const nums = s => (norm(s).match(/\d+(?:[.:]\d+)?/g) || []).sort();
for (const [k, en] of Object.entries(U)) {
  const tr = D[k]; if (tr == null) continue;
  if (typeof tr !== 'string' || !tr.trim()) { errs.push(k + ': empty/non-string'); continue; }
  if (tags(en) !== tags(tr)) errs.push(k + ': HTML tags differ');
  if (hrefs(en) !== hrefs(tr)) errs.push(k + ': href values differ');
  if (/[ก-ฺเ-๛]/.test(tr)) errs.push(k + ': contains Thai script');
  const a = nums(en), b = [...nums(tr)];
  const lost = a.filter(n => { const i = b.indexOf(n); if (i < 0) return true; b.splice(i, 1); return false; });
  if (lost.length) errs.push(k + ': number(s) not found in translation: ' + lost.join(', '));
  if (tr === en && /[a-z]{3,}\s+[a-z]{3,}/.test(en)) errs.push(k + ': identical to English');
}
console.log(errs.length ? errs.join('\n') + '\n' + errs.length + ' problems' : 'OK ' + Object.keys(D).length + ' keys');
process.exit(errs.length ? 1 : 0);
