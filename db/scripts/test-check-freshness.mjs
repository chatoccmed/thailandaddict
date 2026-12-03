#!/usr/bin/env node
// Proves check-freshness.mjs flags exactly the sources that stop counting toward confidence, on the right day.
//   node db/scripts/test-check-freshness.mjs        exit 0 = every case behaved
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const HERE = import.meta.dirname;
const CHECK = path.join(HERE, 'check-freshness.mjs');
const GOOD = JSON.parse(fs.readFileSync(path.join(HERE, 'fixtures/nan/nan-cafe-fixture-good.json'), 'utf8'));
const TODAY = '2026-12-03';
const daysAgo = (n) => new Date(Date.parse(TODAY + 'T00:00:00Z') - n * 86400000).toISOString().slice(0, 10);

function run(place, extra = []) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fresh-'));
  try {
    fs.mkdirSync(path.join(dir, 'nan'));
    fs.writeFileSync(path.join(dir, 'nan', `${place.id}.json`), JSON.stringify(place));
    let out, status = 0;
    try { out = execFileSync(process.execPath, [CHECK, dir, '--today', TODAY, '--json', ...extra], { encoding: 'utf8' }); }
    catch (e) { out = e.stdout; status = e.status; }
    return { status, rep: JSON.parse(out) };
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
// one place whose hours cite a single source dated <age> days ago (hours TTL = 90)
function withHoursAge(age) {
  const p = structuredClone(GOOD);
  p.sources.push({ id: 's9', type: 'review-site', tier: 'F', publisher: 'only-hours-source', url: 'https://example.org/h', seenAt: TODAY, postedAt: daysAgo(age), quote: 'เปิด 08:00-17:00', supports: ['hours'] });
  p.hours.src = ['s9'];
  return p;
}
const hoursRow = (r) => r.rep.rows.find((x) => x.field === 'hours');

let fail = 0;
const ok = (c, label, extra = '') => { if (c) console.log(`  ✔ ${label}`); else { fail++; console.log(`  ✖ ${label} ${extra}`); } };

console.log('the 90-day hours window, day by day');
{ const r = hoursRow(run(withHoursAge(90)));
  ok(r?.state === 'due' && r.recheck === '2026-12-04' && r.confidenceNow === 'low', 'source 90 days old: still counts today (low), re-check tomorrow', JSON.stringify(r)); }
{ const r = hoursRow(run(withHoursAge(91)));
  ok(r?.state === 'overdue' && r.confidenceNow === 'unknown', 'source 91 days old: overdue, and the confidence rule agrees it no longer counts (unknown)', JSON.stringify(r)); }
{ const r = hoursRow(run(withHoursAge(10)));
  ok(!r, 'source 10 days old: not listed (re-check is 81 days away, outside the 30-day window)', JSON.stringify(r)); }
{ const r = hoursRow(run(withHoursAge(10), ['--days', '90']));
  ok(r?.state === 'due', '--days 90 widens the window and lists it'); }
console.log('exit codes');
ok(run(withHoursAge(91)).status === 0, 'overdue → exit 0 by default (warning only)');
ok(run(withHoursAge(91), ['--strict']).status === 1, 'overdue + --strict → exit 1');
ok(run(withHoursAge(90), ['--strict']).status === 0, 'only due (nothing overdue) + --strict → exit 0');
console.log('what it never lists');
{ const p = withHoursAge(91); p.geo = { ...p.geo }; const r = run(p);
  ok(!r.rep.rows.some((x) => x.field === 'geo'), 'geo is never listed (pins do not expire)'); }
{ const p = withHoursAge(91); p.sources.find((s) => s.id === 's9').tier = 'E'; const r = run(p);
  ok(!hoursRow(r), 'a tier-E (Google) source gives no re-check date at all'); }

console.log(fail ? `\n${fail} case(s) FAILED` : '\nall cases behaved');
process.exit(fail ? 1 : 0);
