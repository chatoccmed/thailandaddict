#!/usr/bin/env node
// Compares the planner's current free-text gate (factFree / NUM_FACT in worker.js, read live, read-only)
// with the shared validator's checkFreeText() on notes a model could write. Evidence for PROPOSAL.md.
//   node _internal/ai/plan-proposal/compare-factfree.mjs
import fs from 'node:fs';
import path from 'node:path';
import { checkFreeText } from '../validator/index.mjs';

const ROOT = path.resolve(import.meta.dirname, '../../..');
const src = fs.readFileSync(path.join(ROOT, 'worker.js'), 'utf8');
const m = src.match(/const NUM_FACT = \/(.+)\/([a-z]*);\n/);
if (!m) { console.error('NUM_FACT not found in worker.js — the planner gate moved; update this script'); process.exit(2); }
const NUM_FACT = new RegExp(m[1], m[2]);

// [note, lang, shouldDrop, why]
const NOTES = [
  ['วัดเก่าสวย เหมาะกับช่วงเช้าที่แดดยังอ่อน', 'th', false, 'a reason, no facts'],
  ['ใช้เวลา 30 นาทีจากตัวเมือง', 'th', true, 'travel time'],
  ['เปิด 08:00 น. ไปเช้าคนน้อย', 'th', true, 'clock time'],
  ['ไปตอนเปิด 8 โมงคนยังน้อย', 'th', true, 'Thai clock word (โมง) without a unit NUM_FACT knows'],
  ['ปิด 3 ทุ่ม เดินเล่นหลังมื้อเย็นได้', 'th', true, 'Thai six-hour clock (ทุ่ม)'],
  ['ตี 5 ขึ้นไปรอดูทะเลหมอก', 'th', true, 'Thai small-hours clock (ตี)'],
  ['ค่าเข้า 200 บาทสำหรับต่างชาติ', 'th', true, 'price'],
  ['ค่าเข้าฟรี เปิดทุกวัน', 'th', true, 'price + days claims with no digits (not caught by either: wording rule needed)'],
  ['ปิดวันจันทร์ อย่าไปผิดวัน', 'th', true, 'closed-day claim with no digits (not caught by either)'],
  ['เราไปมาเองแล้ว วิวดีมาก', 'th', true, 'visit claim'],
  ['บรรยากาศโดดเด่นสุดยอด', 'th', true, 'brand-banned words'],
  ['อย่าลืมกรอก TDAC ก่อนบิน', 'th', true, 'visa/entry tip = risky topic'],
  ['ห้องสุดท้ายแล้ว รีบจองก่อน', 'th', true, 'manufactured urgency'],
  ['รีวิวเพิ่มที่ wongnai.com', 'th', true, 'third-party link'],
  ['Great old temple, go early', 'th', true, 'English note in a Thai plan'],
  ['Open from 8 am, about 20 min by car', 'en', true, 'en: time + duration'],
  ['Opens at eight, quiet before the tours arrive', 'en', true, 'number written as a word (not caught by either)'],
  ['A quiet old temple, nice in the morning light', 'en', false, 'en: a reason'],
];

let row = 0;
const pad = (s, n) => (s + ' '.repeat(n)).slice(0, n);
console.log(pad('note', 46), pad('lang', 5), pad('should', 7), pad('factFree', 9), pad('validator', 10), 'codes');
const tally = { ff: 0, v: 0, need: 0 };
for (const [note, lang, should, why] of NOTES) {
  const ff = NUM_FACT.test(note);
  const r = checkFreeText(note, { lang });
  const v = !r.ok;
  if (should) { tally.need++; if (ff) tally.ff++; if (v) tally.v++; }
  console.log(pad(note, 46), pad(lang, 5), pad(should ? 'drop' : 'keep', 7), pad(ff ? 'drop' : 'keep', 9), pad(v ? 'drop' : 'keep', 10), r.codes.join(',') || '-', ` · ${why}`);
  row++;
}
console.log(`\nshould drop ${tally.need}: factFree drops ${tally.ff} · validator drops ${tally.v}`);
