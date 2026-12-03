#!/usr/bin/env node
// check-ranking-independence.mjs — STREAM-7 §7.3 (proposed exit 14, not yet wired into build-test.sh)
//
// Rule: rankings never depend on commission. This gate makes that a code fact, not a promise.
//   FAIL 1  a commission-like FIELD NAME in content / place data / DB schema
//           (commission, payout, revshare, cpa, epc, bounty, affiliateRate, partnerRate…)
//           Prose that happens to contain the word ("Allied War Graves Commission") is NOT checked —
//           only JSON keys and SQL column names.
//   FAIL 2  a sponsor/paid flag INSIDE a ranked list (roundup entries[], article ranking items[])
//           — sponsored slots must live outside the ranking (§7.5)
//   FAIL 3  ordering code (.sort( … ) / ORDER BY …) that mentions commission/payout/partner rate
//   INFO    ranked items that have NO booking link at all — proof that a place can rank without one
//
// Usage:  node _internal/qa/check-ranking-independence.mjs [--verbose]
// Exit:   0 pass · 14 fail
// Runs in ~1–3 s on a quiet disk (reads source JSON, not astro/dist). Read-only.

import fs from 'node:fs';
import path from 'node:path';

// TA_RI_ROOT = point at a fixture tree (self-test only)
const ROOT = process.env.TA_RI_ROOT ? path.resolve(process.env.TA_RI_ROOT) : path.resolve(import.meta.dirname, '..', '..');
const VERBOSE = process.argv.includes('--verbose');

// Field names that would let a ranker "see" money. Keep in sync with STREAM-7 §7.
const MONEY_KEY = /^(commission(_?rate)?|commissions|payout(_?rate)?|rev_?share|revenue_?share|cpa|cpc|epc|bounty|affiliate_?rate|partner_?rate|partner_?commission|kickback|take_?rate)$/i;
// A flag that says "this entry is paid for". Must not appear inside a ranked list.
const PAID_KEY = /^(sponsor|sponsored|is_?sponsored|sponsored_?by|paid|paid_?placement|promoted|is_?promoted|advert|advertorial|boost|boosted)$/i;
// Words that must not drive an ordering decision.
const MONEY_WORD = /commission|payout|rev_?share|revenue_?share|\bepc\b|\bcpa\b|affiliate_?rate|partner_?rate|kickback|take_?rate/i;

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
  process.exit(14);
}
console.log('✓ PASS — no commission fields, no paid flags inside rankings, no ordering by money');
