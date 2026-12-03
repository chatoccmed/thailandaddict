#!/usr/bin/env node
// check-freshness.mjs — which place facts are past or near their re-check date (Stream 2 · backlog #8).
//
//   node db/scripts/check-freshness.mjs [dir …] [--days 30] [--today YYYY-MM-DD] [--json] [--strict]
//
// Reads the place files (default _internal/places), and for every field that cites sources works out the
// re-check date with lib/confidence.mjs recheckDate(): the same TTL window the confidence rule uses, so
// "overdue" here means exactly "this source no longer counts toward confidence".
//   overdue = the re-check date is today or earlier (a source has dropped out; the field may already show unknown)
//   due     = within --days (default 30)
// Geo never expires (MAP-DATA-POLICY) and is not listed. TTLs for filters/practical/food/visit are placeholders
// until the owner sets them (STREAM-2-HANDOFF §4).
// Exit 0 = report written (warning only, the default) · 1 = --strict and something is overdue · 2 = bad usage.
// --strict is for when the owner orders this gate to turn red (STREAM-2-data #8); do not add it to build-test.sh before that.
import fs from 'node:fs';
import path from 'node:path';
import { recheckDate, confidenceOf, ttlOf, isDate } from './lib/confidence.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');
const args = process.argv.slice(2);
const opt = (f) => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : undefined; };
const TODAY = opt('--today') || new Date().toISOString().slice(0, 10);
const DAYS = Number(opt('--days') ?? 30);
const JSON_OUT = args.includes('--json'), STRICT = args.includes('--strict');
if (!isDate(TODAY) || !Number.isInteger(DAYS) || DAYS < 0) { console.error('usage: --today YYYY-MM-DD · --days <integer ≥ 0>'); process.exit(2); }
const valueFlags = new Set(['--today', '--days']);
const inputs = args.filter((a, i) => !a.startsWith('--') && !valueFlags.has(args[i - 1]));
if (!inputs.length) inputs.push(path.join(ROOT, '_internal/places'));

const files = [];
const walk = (p) => { const st = fs.statSync(p); if (st.isDirectory()) for (const f of fs.readdirSync(p).sort()) walk(path.join(p, f)); else if (p.endsWith('.json')) files.push(p); };
for (const i of inputs) { if (!fs.existsSync(i)) { console.error(`not found: ${i}`); process.exit(2); } walk(path.resolve(i)); }

const horizon = new Date(Date.parse(TODAY + 'T00:00:00Z') + DAYS * 86400000).toISOString().slice(0, 10);
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const rows = [];
let skipped = 0;
for (const f of files) {
  let p;
  try { p = JSON.parse(fs.readFileSync(f, 'utf8')); } catch { skipped++; continue; }
  if (p?.schema !== 'place/1') { skipped++; continue; }
  const byId = new Map((p.sources || []).map((s) => [s.id, s]));
  const fields = [];
  for (const k of ['status', 'hours', 'price', 'food', 'visit']) if (isObj(p[k])) fields.push([k, p[k]]);
  for (const g of ['filters', 'practical']) for (const [k, v] of Object.entries(p[g] || {})) if (isObj(v)) fields.push([`${g}.${k}`, v]);
  for (const [field, block] of fields) {
    const src = block.src || [];
    if (!src.length || ttlOf(field) == null) continue;
    const date = recheckDate(field, src, byId, TODAY);
    if (!date) continue;
    const state = date <= TODAY ? 'overdue' : date <= horizon ? 'due' : 'ok';
    if (state === 'ok') continue;
    const conf = confidenceOf(field, src, byId, ttlOf(field), TODAY).confidence;
    rows.push({ province: p.province, id: p.id, field, recheck: date, state, confidenceNow: conf, file: path.relative(ROOT, f) });
  }
}
rows.sort((a, b) => a.recheck.localeCompare(b.recheck) || a.id.localeCompare(b.id) || a.field.localeCompare(b.field));
const byProv = {};
for (const r of rows) { const b = (byProv[r.province] ||= { overdue: 0, due: 0 }); b[r.state]++; }
const overdue = rows.filter((r) => r.state === 'overdue').length;

if (JSON_OUT) console.log(JSON.stringify({ today: TODAY, days: DAYS, files: files.length - skipped, overdue, due: rows.length - overdue, byProvince: byProv, rows }, null, 2));
else {
  console.log(`freshness · today ${TODAY} · window ${DAYS} days · ${files.length - skipped} place file(s)`);
  for (const [prov, c] of Object.entries(byProv).sort()) console.log(`  ${prov}: ${c.overdue} overdue · ${c.due} due within ${DAYS} d`);
  for (const r of rows) console.log(`  ${r.state === 'overdue' ? '✖' : '⚠'} ${r.recheck}  ${r.id}  ${r.field}  (confidence now: ${r.confidenceNow})`);
  if (!rows.length) console.log('  nothing overdue or due');
}
process.exit(STRICT && overdue ? 1 : 0);
