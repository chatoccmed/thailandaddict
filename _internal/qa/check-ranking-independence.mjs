#!/usr/bin/env node
// check-ranking-independence.mjs — STREAM-7 §7.3 · exit 16 (14 = twins, 15 = check-batch-quality in build-test.sh)
//
// Rule: rankings never depend on commission. This gate makes that a code fact, not a promise.
//   FAIL 1  a commission-like FIELD NAME in content / place data / DB schema
//           (commission, payout, revshare, cpa, epc, bounty, affiliateRate, partnerRate…)
//           Prose that happens to contain the word ("Allied War Graves Commission") is NOT checked —
//           only JSON keys and SQL column names.
//   FAIL 2  a sponsor/paid flag INSIDE a ranked list (roundup entries[], article ranking items[])
//           — sponsored slots must live outside the ranking (§7.5)
//   FAIL 3  ordering code (.sort( … ) / ORDER BY …) that mentions commission/payout/partner rate
//   FAIL 4  a ranking table in db/schema (places, facts, lists, list_items) that points at the booking
//           tables: a column named offer_id / partner_id, or REFERENCES offers|partners|offer_i18n,
//           in CREATE TABLE or ALTER TABLE … ADD COLUMN. Offers point at their targets, never the other
//           way (OFFERS-SPEC-DRAFT R2 · agreed by Stream 2 in db/API-v1.md §6.13 answer 4)
//   INFO    ranked items that have NO booking link at all — proof that a place can rank without one
//
// Usage:  node _internal/qa/check-ranking-independence.mjs [--verbose]
//         node _internal/qa/check-ranking-independence.mjs --selftest   (proves the gate can go red)
// Exit:   0 pass · 16 fail · 1 selftest broken
// Runs in ~1–3 s on a quiet disk (reads source JSON, not astro/dist). Read-only.

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';

// ---- --selftest: build two fixture trees in a temp dir and run this script on each ----
// bad tree must exit 16 and report all three failure kinds; good tree must exit 0.
// Kept here (not in a separate file) so the proof travels with the gate. Never touches the repo.
if (process.argv.includes('--selftest')) {
  const self = import.meta.filename;
  const mk = (root, files) => { for (const [p, body] of Object.entries(files)) { const fp = path.join(root, p); fs.mkdirSync(path.dirname(fp), { recursive: true }); fs.writeFileSync(fp, body); } };
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ta-ri-selftest-'));
  const good = path.join(tmp, 'good'), bad = path.join(tmp, 'bad');
  const roundup = (extra) => JSON.stringify({ title: 'Top 3', entries: [
    { rank: 1, name: 'A', agodaUrl: 'https://www.agoda.com/a', ...extra },
    { rank: 2, name: 'B' }, { rank: 3, name: 'C', klookUrl: 'https://www.klook.com/c' } ] });
  mk(good, {
    'astro/src/content/roundups/top3.json': roundup({}),
    'astro/src/content/articles/prose.json': JSON.stringify({ body: 'The Commonwealth War Graves Commission keeps the cemetery.' }),
    'db/schema/001.sql': 'CREATE TABLE place (\n  id TEXT,\n  name TEXT -- commission is never stored here\n);',
    'db/schema/003.sql': 'CREATE TABLE partners (id TEXT PRIMARY KEY);\nCREATE TABLE offers (\n  id TEXT PRIMARY KEY,\n  partner_id TEXT NOT NULL REFERENCES partners(id),\n  target_id TEXT NOT NULL\n);\nCREATE TABLE list_items (list_id TEXT, place_id TEXT, rank INTEGER, PRIMARY KEY (list_id, rank));',
    'astro/src/lib/sort.ts': 'export const byRank = (a, b) => a.rank - b.rank; list.sort(byRank);',
  });
  mk(bad, {
    'astro/src/content/roundups/top3.json': roundup({ sponsored: true }),
    'astro/src/data/offers.json': JSON.stringify({ offers: [{ id: 'x', commissionRate: 0.08 }] }),
    'db/schema/001.sql': 'CREATE TABLE offer (\n  id TEXT,\n  payout_rate REAL\n);',
    'db/schema/003.sql': 'CREATE TABLE IF NOT EXISTS list_items (\n  list_id TEXT,\n  rank INTEGER,\n  offer_id TEXT,\n  PRIMARY KEY (list_id, rank)\n);\nALTER TABLE places ADD COLUMN best_deal TEXT REFERENCES partners(id);',
    'astro/src/lib/sort.ts': 'list.sort((a, b) =>\n  b.commission - a.commission);',
  });
  const run = (root) => spawnSync(process.execPath, [self], { env: { ...process.env, TA_RI_ROOT: root }, encoding: 'utf8' });
  const g = run(good), b = run(bad);
  const out = b.stdout + b.stderr;
  const checks = [
    ['clean fixture passes (exit 0)', g.status === 0],
    ['prose containing "Commission" is not flagged', !/prose\.json/.test(g.stdout + g.stderr)],
    ['bad fixture fails (exit 16)', b.status === 16],
    ['catches paid flag inside a ranking', /\[paid-in-ranking\].*sponsored/.test(out)],
    ['catches commission field in data', /\[money-field\].*commissionRate/.test(out)],
    ['catches commission column in DB schema', /\[money-column\].*payout_rate/.test(out)],
    ['catches ordering by commission (multi-line sort)', /\[money-in-order\].*sort\.ts:1/.test(out)],
    ['catches offer_id column in a ranking table', /\[ranking-sees-offers\].*list_items: offer_id/.test(out)],
    ['catches ALTER … REFERENCES partners on places', /\[ranking-sees-offers\].*ALTER places/.test(out)],
    ['offers.partner_id + a clean list_items are not flagged', !/ranking-sees-offers/.test(g.stdout + g.stderr)],
  ];
  fs.rmSync(tmp, { recursive: true, force: true });
  let ok = true;
  for (const [name, pass] of checks) { console.log(`  ${pass ? '✓' : '✗'} ${name}`); ok &&= pass; }
  if (!ok) { console.error('\n✗ selftest FAILED — the gate cannot be trusted. Output of the bad run:\n' + out); process.exit(1); }
  console.log('✓ selftest passed — the gate goes red on all four failure kinds and stays green on clean data');
  process.exit(0);
}

// TA_RI_ROOT = point at a fixture tree (self-test only)
const ROOT = process.env.TA_RI_ROOT ? path.resolve(process.env.TA_RI_ROOT) : path.resolve(import.meta.dirname, '..', '..');
const VERBOSE = process.argv.includes('--verbose');

// Field names that would let a ranker "see" money. Keep in sync with STREAM-7 §7.
const MONEY_KEY = /^(commission(_?rate)?|commissions|payout(_?rate)?|rev_?share|revenue_?share|cpa|cpc|epc|bounty|affiliate_?rate|partner_?rate|partner_?commission|kickback|take_?rate)$/i;
// A flag that says "this entry is paid for". Must not appear inside a ranked list.
const PAID_KEY = /^(sponsor|sponsored|is_?sponsored|sponsored_?by|paid|paid_?placement|promoted|is_?promoted|advert|advertorial|boost|boosted)$/i;
// Words that must not drive an ordering decision.
const MONEY_WORD = /commission|payout|rev_?share|revenue_?share|\bepc\b|\bcpa\b|affiliate_?rate|partner_?rate|kickback|take_?rate/i;

// Tables that decide or hold a ranking. They may not reference offers/partners (FAIL 4).
const RANKING_TABLES = new Set(['places', 'facts', 'lists', 'list_items']);

const BOOKING_KEYS = ['agodaUrl', 'bookingUrl', 'tripUrl', 'klookUrl', 'bookHref', 'bookingHref', 'ctaHref', 'stayHref'];

const fails = [];
const info = { rankedNoLink: [], filesScanned: 0, rankedItems: 0 };

function walkFiles(dir, exts, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walkFiles(p, exts, out);
    else if (exts.some((x) => e.name.endsWith(x))) out.push(p);
  }
  return out;
}
const rel = (p) => path.relative(ROOT, p);

// ---- 1 + 2: JSON data -------------------------------------------------------
function scanKeys(node, file, trail, inRanked) {
  if (Array.isArray(node)) { node.forEach((v, i) => scanKeys(v, file, `${trail}[${i}]`, inRanked)); return; }
  if (!node || typeof node !== 'object') return;
  for (const [k, v] of Object.entries(node)) {
    const here = trail ? `${trail}.${k}` : k;
    if (MONEY_KEY.test(k) && !inRanked) fails.push(`[money-field] ${rel(file)} → ${here}`);
    if (inRanked && PAID_KEY.test(k) && v !== false && v !== null && v !== '') {
      fails.push(`[paid-in-ranking] ${rel(file)} → ${here} = ${JSON.stringify(v).slice(0, 60)}`);
    }
    scanKeys(v, file, here, inRanked);
  }
}

// A "ranked list" = an array of objects that carry a rank (roundup entries, eat/activity ranking items).
function rankedLists(node, out = []) {
  if (Array.isArray(node)) {
    if (node.length && node.every((x) => x && typeof x === 'object' && !Array.isArray(x)) && node.some((x) => 'rank' in x)) out.push(node);
    node.forEach((v) => rankedLists(v, out));
  } else if (node && typeof node === 'object') {
    Object.values(node).forEach((v) => rankedLists(v, out));
  }
  return out;
}

const dataDirs = [
  path.join(ROOT, 'astro/src/content'),
  path.join(ROOT, 'astro/src/data'),
  path.join(ROOT, '_internal/places'),
  path.join(ROOT, 'db/seed'),            // partners.json (Stream 7) · legs/constraints/terminals (Stream 4)
];
for (const d of dataDirs) {
  for (const f of walkFiles(d, ['.json'])) {
    let j;
    try { j = JSON.parse(fs.readFileSync(f, 'utf8')); } catch { continue; } // malformed JSON is another gate's job
    info.filesScanned++;
    scanKeys(j, f, '', false);
    for (const list of rankedLists(j)) {
      for (const item of list) {
        info.rankedItems++;
        scanKeys(item, f, `rank ${item.rank}`, true);
        const hasLink = BOOKING_KEYS.some((k) => typeof item[k] === 'string' && item[k].trim());
        if (!hasLink) info.rankedNoLink.push(`${rel(f)} #${item.rank} ${item.name || item.title || ''}`.trim());
      }
    }
  }
}

// ---- 1b: DB schema columns --------------------------------------------------
for (const f of walkFiles(path.join(ROOT, 'db/schema'), ['.sql'])) {
  const sql = fs.readFileSync(f, 'utf8').replace(/--.*$/gm, '');
  for (const m of sql.matchAll(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s+(TEXT|INTEGER|REAL|NUMERIC|BLOB)\b/gim)) {
    if (MONEY_KEY.test(m[1])) fails.push(`[money-column] ${rel(f)} → ${m[1]}`);
  }
  // FAIL 4: a ranking table must not reference the booking tables
  const pointsAtOffers = (def) => /^\s*(offer_id|partner_id)\b/i.test(def) || /\bREFERENCES\s+(offers|partners|offer_i18n)\b/i.test(def);
  const flat = (s) => s.trim().replace(/\s+/g, ' ').slice(0, 90);
  for (const m of sql.matchAll(/CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*\(/gi)) {
    if (!RANKING_TABLES.has(m[1].toLowerCase())) continue;
    // body = up to the matching ")", split on top-level commas → one column / constraint per piece
    let depth = 1, i = m.index + m[0].length;
    const start = i;
    for (; i < sql.length && depth; i++) { if (sql[i] === '(') depth++; else if (sql[i] === ')') depth--; }
    const defs = [];
    let d = 0, cur = '';
    for (const ch of sql.slice(start, i - 1)) {
      if (ch === '(') d++; else if (ch === ')') d--;
      if (ch === ',' && d === 0) { defs.push(cur); cur = ''; } else cur += ch;
    }
    defs.push(cur);
    for (const def of defs) if (pointsAtOffers(def)) fails.push(`[ranking-sees-offers] ${rel(f)} → ${m[1]}: ${flat(def)}`);
  }
  for (const m of sql.matchAll(/ALTER\s+TABLE\s+([A-Za-z_][A-Za-z0-9_]*)\s+ADD\s+(?:COLUMN\s+)?([^;]+);/gi)) {
    if (RANKING_TABLES.has(m[1].toLowerCase()) && pointsAtOffers(m[2])) fails.push(`[ranking-sees-offers] ${rel(f)} → ALTER ${m[1]}: ${flat(m[2])}`);
  }
}

// ---- 3: ordering code -------------------------------------------------------
const codeFiles = [
  ...['worker.js', 'worker-provinces.js'].map((f) => path.join(ROOT, f)).filter((f) => fs.existsSync(f)),
  ...walkFiles(path.join(ROOT, 'astro/src'), ['.ts', '.js', '.mjs', '.astro']),
  ...walkFiles(path.join(ROOT, 'db/scripts'), ['.mjs', '.js']),
  ...(fs.existsSync(path.join(ROOT, '_internal')) ? fs.readdirSync(path.join(ROOT, '_internal')) : []).filter((n) => /^gen-.*\.mjs$/.test(n)).map((n) => path.join(ROOT, '_internal', n)),
];
for (const f of codeFiles) {
  const lines = fs.readFileSync(f, 'utf8').split('\n');
  lines.forEach((line, i) => {
    if (!/\.sort\(|\bORDER\s+BY\b/i.test(line)) return;
    // look at the sort line + the next 4 lines (multi-line comparators)
    const win = lines.slice(i, i + 5).join(' ').replace(/\/\/.*$/gm, '');
    if (MONEY_WORD.test(win)) fails.push(`[money-in-order] ${rel(f)}:${i + 1} → ${line.trim().slice(0, 100)}`);
  });
}

// ---- report -----------------------------------------------------------------
console.log(`ranking-independence: ${info.filesScanned} JSON files · ${info.rankedItems} ranked items · ${codeFiles.length} code files`);
console.log(`  info: ${info.rankedNoLink.length} ranked items have no booking link (allowed — "book direct" / not bookable)`);
if (VERBOSE) info.rankedNoLink.slice(0, 50).forEach((s) => console.log('    · ' + s));
if (fails.length) {
  console.error(`\n✗ FAIL — ${fails.length} problem(s). Rankings must not see or carry money (STREAM-7 §7):`);
  fails.slice(0, 80).forEach((s) => console.error('  ' + s));
  if (fails.length > 80) console.error(`  … and ${fails.length - 80} more`);
  process.exit(16);
}
console.log('✓ PASS — no commission fields, no paid flags inside rankings, no ordering by money, no ranking table pointing at offers');
