#!/usr/bin/env node
// check-affiliate-placeholders.mjs — STREAM-7 backlog #3 · exit 17
//
// Why: a link like https://12go.asia/en?z=__12GO_AID__ works for the reader but earns nothing, and
// it sits in content JSON where stampAffiliate() never reaches it. 2026-12-03 there were 36 such
// links (12Go 32 · Airalo 2 · SafetyWing 2) on 18 pages. Nobody noticed them for months.
// This gate freezes that list: it may shrink, it may not grow.
//
//   FAIL  a placeholder token (__LIKE_THIS__) inside a URL on a page that is not in
//         _internal/revenue/placeholder-baseline.json → "allowed", or a token that is not listed at all
//   OK    the same page in another locale (articles-zh/bangkok-to-pai.json = same slug as articles/…)
//   INFO  exempt tokens (GetYourGuide — owner parked it 2026-07-11) and listed pages that no longer
//         carry the token (= the baseline can shrink; delete them so they can't come back)
//
// What counts as "inside a URL": the token appears in a string that starts with http(s):// or /go/,
// or inside an href/src attribute in HTML. JS globals such as window.__CMAP__ / window.__TRIP_ID__
// in astro/public are not links and are ignored.
//
// Scans: astro/src/content/** · astro/src/data/** · astro/public/**/*.html (not images/ or _proto/)
//        · astro/src/{layouts,lib,pages,components}/** · worker.js
// Does NOT scan _internal/gen-*.mjs: those are templates; what they emit is caught in content.
//
// Usage:  node _internal/qa/check-affiliate-placeholders.mjs [--verbose]
//         node _internal/qa/check-affiliate-placeholders.mjs --selftest   (proves the gate can go red)
// Exit:   0 pass · 17 fail · 1 selftest broken · 2 baseline file missing/invalid
// Read-only.

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';

const TOKEN = /__[A-Z0-9][A-Z0-9_]{2,}__/g;

if (process.argv.includes('--selftest')) {
  const self = import.meta.filename;
  const mk = (root, files) => { for (const [p, body] of Object.entries(files)) { const fp = path.join(root, p); fs.mkdirSync(path.dirname(fp), { recursive: true }); fs.writeFileSync(fp, body); } };
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ta-ph-selftest-'));
  const base = JSON.stringify({ exempt: ['__GYG_PARTNER_ID__'], allowed: { __12GO_AID__: ['bangkok-to-pai'] } });
  const shared = {
    '_internal/revenue/placeholder-baseline.json': base,
    'astro/src/content/articles/bangkok-to-pai.json': JSON.stringify({ cta: { href: 'https://12go.asia/en?z=__12GO_AID__' } }),
    'astro/src/content/articles-zh/bangkok-to-pai.json': JSON.stringify({ cta: { href: 'https://12go.asia/zh?z=__12GO_AID__' } }),
    'astro/src/content/articles/tours.json': JSON.stringify({ x: 'https://www.getyourguide.com/s/?q=x&partner_id=__GYG_PARTNER_ID__' }),
    'astro/public/trip.html': '<script>window.__TRIP_ID__=null;window.__CMAP__=[]</script>',
  };
  const good = path.join(tmp, 'good'), bad = path.join(tmp, 'bad');
  mk(good, shared);
  mk(bad, {
    ...shared,
    'astro/src/content/articles/bangkok-to-krabi.json': JSON.stringify({ cta: { href: 'https://12go.asia/en?z=__12GO_AID__' } }),
    'astro/src/content/articles-en/visa-guide.json': JSON.stringify({ body: 'Buy cover <a href="https://example.com/?r=__NEWPARTNER_REF__">here</a>' }),
    'astro/public/city-x.html': '<a href="/go/kiwi?ref=__KIWI_ID__">Taxi</a>',
  });
  const run = (root) => spawnSync(process.execPath, [self], { env: { ...process.env, TA_PH_ROOT: root }, encoding: 'utf8' });
  const g = run(good), b = run(bad);
  const out = b.stdout + b.stderr;
  const checks = [
    ['clean fixture passes (exit 0) — listed page + its translation + GYG + JS globals', g.status === 0],
    ['bad fixture fails (exit 17)', b.status === 17],
    ['catches a listed token on a new page', /\[new-page\].*__12GO_AID__.*bangkok-to-krabi/.test(out)],
    ['catches an unknown token inside prose HTML in JSON', /\[new-token\].*__NEWPARTNER_REF__/.test(out)],
    ['catches a token in a public HTML href', /\[new-token\].*__KIWI_ID__.*city-x\.html/.test(out)],
    ['does not flag window.__TRIP_ID__ / __CMAP__', !/__TRIP_ID__|__CMAP__/.test(out + g.stdout + g.stderr)],
  ];
  fs.rmSync(tmp, { recursive: true, force: true });
  let ok = true;
  for (const [name, pass] of checks) { console.log(`  ${pass ? '✓' : '✗'} ${name}`); ok &&= pass; }
  if (!ok) { console.error('\n✗ selftest FAILED — the gate cannot be trusted. Output of the bad run:\n' + out); process.exit(1); }
  console.log('✓ selftest passed — new pages and new tokens go red; translations, GYG and JS globals stay green');
  process.exit(0);
}

const ROOT = process.env.TA_PH_ROOT ? path.resolve(process.env.TA_PH_ROOT) : path.resolve(import.meta.dirname, '..', '..');
const VERBOSE = process.argv.includes('--verbose');
const rel = (p) => path.relative(ROOT, p);

let baseline;
try { baseline = JSON.parse(fs.readFileSync(path.join(ROOT, '_internal/revenue/placeholder-baseline.json'), 'utf8')); }
catch (e) { console.error(`check-affiliate-placeholders: cannot read _internal/revenue/placeholder-baseline.json (${e.message})`); process.exit(2); }
const exempt = new Set(baseline.exempt || []);
const allowed = new Map(Object.entries(baseline.allowed || {}).map(([t, slugs]) => [t, new Set(slugs)]));

function walk(dir, exts, skip = [], out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name.startsWith('.') || skip.includes(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, exts, skip, out);
    else if (exts.some((x) => e.name.endsWith(x))) out.push(p);
  }
  return out;
}

// Tokens that sit inside a link, from one file's text.
// Pass 1: inside href/src attributes. Pass 2: inside a URL literal (http(s)://… or /go/…), which also
// covers JSON string values and template literals in code.
function linkTokens(text) {
  const found = [];
  const take = (s) => { for (const m of s.matchAll(TOKEN)) found.push(m[0]); };
  for (const m of text.matchAll(/\b(?:href|src)\s*=\s*\\?["']([^"'\\]*)/gi)) take(m[1]);
  for (const m of text.matchAll(/(?:https?:\/\/|\/go\/)[^\s"'<>`\\]*/g)) take(m[0]);
  return found;
}

// content/<collection>[-<loc>]/<slug>.json → slug (so every locale of a page counts as the same page)
function pageKey(file) {
  const r = rel(file).split(path.sep).join('/');
  const m = r.match(/^astro\/src\/content\/[a-z]+(?:-[a-z]{2})?\/(.+)\.json$/);
  return m ? m[1] : r;
}

const files = [
  ...walk(path.join(ROOT, 'astro/src/content'), ['.json']),
  ...walk(path.join(ROOT, 'astro/src/data'), ['.json']),
  ...walk(path.join(ROOT, 'astro/public'), ['.html'], ['images', '_proto']),
  ...['layouts', 'lib', 'pages', 'components'].flatMap((d) => walk(path.join(ROOT, 'astro/src', d), ['.astro', '.ts', '.js', '.mjs'])),
  ...['worker.js'].map((f) => path.join(ROOT, f)).filter((f) => fs.existsSync(f)),
];

const fails = [];
const seen = new Map();      // token → Set(pageKey)
const exemptCount = new Map();
for (const f of files) {
  const text = fs.readFileSync(f, 'utf8');
  if (!text.includes('__')) continue;
  const key = pageKey(f);
  for (const t of new Set(linkTokens(text))) {
    if (exempt.has(t)) { exemptCount.set(t, (exemptCount.get(t) || 0) + 1); continue; }
    if (!seen.has(t)) seen.set(t, new Set());
    seen.get(t).add(key);
    if (!allowed.has(t)) fails.push(`[new-token] ${t} in ${rel(f)} — no affiliate id behind it; this link earns nothing`);
    else if (!allowed.get(t).has(key)) fails.push(`[new-page] ${t} on ${key} (${rel(f)}) — a placeholder spread to a new page; fix the generator, don't widen the baseline`);
  }
}

const shrink = [];
for (const [t, slugs] of allowed) for (const s of slugs) if (!seen.get(t)?.has(s)) shrink.push(`${t} ${s}`);

const live = [...seen.entries()].map(([t, s]) => `${t} ${s.size} page(s)`).join(' · ') || 'none';
console.log(`affiliate-placeholders: ${files.length} files · tracked: ${live}`);
for (const [t, n] of exemptCount) console.log(`  info: ${t} in ${n} files (exempt — owner parked it)`);
if (shrink.length) {
  console.log(`  info: ${shrink.length} baseline entr${shrink.length === 1 ? 'y no longer appears' : 'ies no longer appear'} — delete from _internal/revenue/placeholder-baseline.json so they can't come back:`);
  shrink.slice(0, VERBOSE ? 999 : 10).forEach((s) => console.log('    · ' + s));
}
if (fails.length) {
  console.error(`\n✗ FAIL — ${fails.length} placeholder link(s) outside the baseline (STREAM-7 backlog #3):`);
  fails.slice(0, 60).forEach((s) => console.error('  ' + s));
  if (fails.length > 60) console.error(`  … and ${fails.length - 60} more`);
  process.exit(17);
}
console.log('✓ PASS — no affiliate placeholder spread beyond the 2026-12-03 baseline');
