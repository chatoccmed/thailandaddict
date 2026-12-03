// Stream 4 — whole-Worker route check, run BEFORE a deploy that changes worker.js / worker-*.js / wrangler.jsonc.
//
// Why: wrangler.jsonc sets assets.run_worker_first = true, so EVERY request (every page view, image, feed)
// goes through worker.js first. A Worker change that throws at the top of fetch(), or that answers a path it
// should have passed on, takes down far more than the planner. test-worker-planner.mjs covers the planner and
// shared-trip routes; this file covers everything else the Worker answers, and that it passes the rest on:
//   1. config  — wrangler.jsonc points at worker.js, run_worker_first is on (or lists every path the Worker
//                must see), and every env.X the Worker reads is a declared binding
//   2. pass-through — ordinary pages/assets/feeds reach ASSETS unchanged (method, path, query, headers)
//   3. /go/b   — 302 to CJ with the locked PID/ad (CLAUDE.md "Affiliate IDs"), open-redirect guard, noindex
//   4. 301s    — every MOVED_PAGES and LEGACY_WP entry, both URL shapes, query kept; no redirect loops
//   5. root-only pages — /<loc>/trip, /<loc>/my-list, /<loc>/t/<id> → 301 to the root page
//   6. API edges — 405/404/400 answers, rate-limit 429 + fail-open, no error detail leaked without ?debug,
//                  security headers on Worker JSON
// No network, no wrangler: imports worker.js in Node with mocked bindings (same approach as the planner test).
//
// Usage:  node _internal/planner/check-worker-routes.mjs [ROOT]      ROOT = a checkout, e.g. ~/tl-build-ta
// Exit 1 on any FAIL.
import fs from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';

const ROOT = process.argv[2] || fileURLToPath(new URL('../..', import.meta.url)).replace(/[\\/]$/, '');
let fail = 0, pass = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL ' + m); } };
const section = s => console.log('— ' + s);

// ── 0. the modules load (a bad import or a top-level throw = every request 500s) ──────────────────────
let W, MOVED_PAGES, LEGACY_WP, SHADOWED_ASSETS;
try {
  W = (await import(pathToFileURL(ROOT + '/worker.js').href)).default;
  ({ MOVED_PAGES } = await import(pathToFileURL(ROOT + '/worker-redirects.js').href));
  ({ LEGACY_WP, SHADOWED_ASSETS = [] } = await import(pathToFileURL(ROOT + '/worker-legacy-redirects.js').href));
} catch (e) { console.log('FAIL worker modules do not load: ' + (e && e.message || e)); process.exit(1); }
ok(W && typeof W.fetch === 'function', 'worker.js default export has fetch()');

// ── 1. config ──────────────────────────────────────────────────────────────────────────────────────────
section('config');
// JSONC → JSON: drop // and /* */ comments outside strings, then trailing commas.
function parseJsonc(src) {
  let out = '', i = 0, inStr = false;
  while (i < src.length) {
    const c = src[i], n = src[i + 1];
    if (inStr) { out += c; if (c === '\\') { out += n; i += 2; continue; } if (c === '"') inStr = false; i++; continue; }
    if (c === '"') { inStr = true; out += c; i++; continue; }
    if (c === '/' && n === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (c === '/' && n === '*') { i = src.indexOf('*/', i + 2) + 2; continue; }
    out += c; i++;
  }
  return JSON.parse(out.replace(/,(\s*[}\]])/g, '$1'));
}
const cfg = parseJsonc(fs.readFileSync(ROOT + '/wrangler.jsonc', 'utf8'));
ok(cfg.main === 'worker.js', 'wrangler.jsonc main = worker.js (got ' + cfg.main + ')');
ok(cfg.assets && cfg.assets.binding === 'ASSETS', 'assets.binding = ASSETS');
const rwf = cfg.assets && cfg.assets.run_worker_first;
if (Array.isArray(rwf)) {
  // A list instead of true: it must still route every path the Worker answers (a browser navigation that
  // matches no file gets 404.html WITHOUT the Worker otherwise — the bug wrangler.jsonc's comment describes).
  const must = ['/go/b', '/t/*', '/api/*', ...SHADOWED_ASSETS];
  for (const p of must) ok(rwf.includes(p), 'run_worker_first list includes ' + p);
  console.log('  note: run_worker_first is a list — MOVED_PAGES/LEGACY_WP paths are only reached when no file matches');
} else ok(rwf === true, 'assets.run_worker_first = true (got ' + JSON.stringify(rwf) + ')');
const declared = new Set([cfg.assets && cfg.assets.binding, cfg.ai && cfg.ai.binding,
  ...(cfg.kv_namespaces || []).map(k => k.binding), ...(cfg.ratelimits || []).map(r => r.name),
  ...(cfg.r2_buckets || []).map(r => r.binding), ...(cfg.d1_databases || []).map(d => d.binding),
  ...Object.keys(cfg.vars || {})].filter(Boolean));
const used = new Set([...fs.readFileSync(ROOT + '/worker.js', 'utf8').matchAll(/\benv\.([A-Za-z_]\w*)/g)].map(m => m[1]));
for (const b of used) ok(declared.has(b), 'env.' + b + ' used in worker.js is declared in wrangler.jsonc');

// ── mocks ──────────────────────────────────────────────────────────────────────────────────────────────
const assetHits = [];
const ASSETS = { async fetch(req) { assetHits.push(req); return new Response('ASSET ' + new URL(req.url).pathname, { status: 200, headers: { 'x-from': 'assets' } }); } };
const kv = new Map();
const TRIPS = {
  async get(k) { return kv.has(k) ? kv.get(k).value : null; },
  async put(k, v, o = {}) { kv.set(k, { value: v, metadata: o.metadata }); },
  async list({ prefix }) { return { keys: [...kv.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name, metadata: kv.get(name).metadata })) }; },
};
const AI = { async run() { throw new Error('no AI in route check'); } };
const RL_OK = { async limit() { return { success: true }; } };
const baseEnv = { ASSETS, TRIPS, AI, RL_PLAN: RL_OK, RL_WRITE: RL_OK };
const NAV = { 'sec-fetch-mode': 'navigate', 'sec-fetch-dest': 'document', accept: 'text/html' };
// A throw out of fetch() is a Cloudflare 1101 error page for the visitor: turn it into status 599 so every
// check reports it instead of the script dying on the first request.
let threw = 0;
const call = (path, { method = 'GET', body, headers = {}, env = baseEnv } = {}) =>
  Promise.resolve().then(() => W.fetch(new Request('https://thailandaddict.com' + path, { method, headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined, redirect: 'manual' }), env, { waitUntil() {}, passThroughOnException() {} }))
    .catch(e => { if (!threw++) console.log('  fetch() threw: ' + (e && e.message || e)); return new Response('THREW', { status: 599 }); });
const loc = r => r.headers.get('location') || '';

// ── 2. pass-through ────────────────────────────────────────────────────────────────────────────────────
section('pass-through to ASSETS');
const redirected = new Set([...Object.keys(MOVED_PAGES), ...Object.keys(LEGACY_WP)]);
const PASS_PATHS = ['/', '/index.html', '/trip', '/trip.html', '/trip-budget', '/my-list', '/en/', '/en/index.html', '/ja/',
  '/city-chiang-mai', '/city-chiang-mai.html', '/en/city-chiang-mai', '/he/city-chiang-mai', '/area-bangkok-ari',
  '/feeds/hotels.json', '/sitemap.xml', '/robots.txt', '/css/x.css', '/js/x.js', '/images/x.jpg', '/404',
  '/en/trip-budget', '/t/', '/go/bb', '/go/b/x', '/api/unknown', '/api', '/apix', '/does-not-exist?x=1'];
for (const p of PASS_PATHS) {
  if (redirected.has(p.replace(/\?.*$/, '').replace(/\.html$/, '')) || redirected.has(p.replace(/\/$/, ''))) { console.log('  skip ' + p + ' (it is a redirect key)'); continue; }
  for (const headers of [{}, NAV]) {
    assetHits.length = 0;
    const r = await call(p, { headers });
    const hit = assetHits[0];
    ok(r.headers.get('x-from') === 'assets' && hit && new URL(hit.url).pathname + new URL(hit.url).search === p.replace(/^([^?]*)$/, '$1'),
      `GET ${p}${headers['sec-fetch-mode'] ? ' (navigate)' : ''} → ASSETS unchanged (status ${r.status}, hit ${hit && hit.url})`);
  }
}
assetHits.length = 0;
let r = await call('/city-chiang-mai?utm_source=x', { method: 'HEAD', headers: { 'if-none-match': '"abc"' } });
ok(assetHits[0] && assetHits[0].method === 'HEAD' && assetHits[0].headers.get('if-none-match') === '"abc"' && assetHits[0].url.endsWith('?utm_source=x'), 'HEAD keeps method, query and conditional headers');
assetHits.length = 0;
r = await call('/', { method: 'POST', body: { a: 1 } });
ok(r.headers.get('x-from') === 'assets', 'POST to a page path still goes to ASSETS (not swallowed by an API route)');

// ── 3. /go/b ───────────────────────────────────────────────────────────────────────────────────────────
section('/go/b (Booking via CJ)');
const CJ_PREFIX = 'https://www.anrdoezrs.net/click-101809619-17293139?';   // locked in CLAUDE.md; change both together
const bk = 'https://www.booking.com/hotel/th/example.th.html?aid=1&lang=th';
for (const headers of [{}, NAV]) {
  r = await call('/go/b?u=' + encodeURIComponent(bk) + '&sid=review-x', { headers });
  const L = loc(r), q = L.startsWith(CJ_PREFIX) ? new URLSearchParams(L.slice(CJ_PREFIX.length)) : null;
  ok(r.status === 302 && q && q.get('url') === bk && q.get('sid') === 'review-x', `/go/b${headers['sec-fetch-mode'] ? ' (navigate)' : ''} → 302 CJ with url+sid (got ${r.status} ${L.slice(0, 90)})`);
  ok(/noindex/.test(r.headers.get('x-robots-tag') || '') && /no-store/.test(r.headers.get('cache-control') || ''), '/go/b noindex + no-store');
}
for (const bad of ['https://evil.example/', 'https://booking.com.evil.example/x', 'https://evil.example/?https://www.booking.com/', 'javascript:alert(1)', '//evil.example', 'not a url']) {
  r = await call('/go/b?u=' + encodeURIComponent(bad));
  const q = new URLSearchParams(loc(r).slice(CJ_PREFIX.length));
  ok(r.status === 302 && q.get('url') === 'https://www.booking.com/', 'open-redirect guard: ' + bad + ' → booking.com home');
}
r = await call('/go/b?u=' + encodeURIComponent('https://secure.booking.com/x') + '&sid=' + encodeURIComponent('a"b<c>/d e'));
ok(new URLSearchParams(loc(r).slice(CJ_PREFIX.length)).get('sid') === 'abcde' && new URLSearchParams(loc(r).slice(CJ_PREFIX.length)).get('url') === 'https://secure.booking.com/x', 'sid sanitised, booking subdomain allowed');
r = await call('/go/b');
ok(r.status === 302 && loc(r).startsWith(CJ_PREFIX), '/go/b with no params still 302s to CJ');

// ── 4. 301 maps ────────────────────────────────────────────────────────────────────────────────────────
section(`301 maps (MOVED_PAGES ${Object.keys(MOVED_PAGES).length} · LEGACY_WP ${Object.keys(LEGACY_WP).length})`);
// A chain (A → B → C) still lands, one extra hop; a loop never does. Loops fail, chains warn.
const chains = [];
const nextHop = p => MOVED_PAGES[p.replace(/\.html$/, '')] || LEGACY_WP[p.replace(/\/$/, '')] || null;
function loops(start) { const seen = new Set(); let p = start; while (p) { const k = p.split('?')[0]; if (seen.has(k)) return true; seen.add(k); p = nextHop(k); } return false; }
const looping = [...Object.keys(MOVED_PAGES), ...Object.keys(LEGACY_WP)].filter(loops);
ok(looping.length === 0, 'no redirect loops (' + looping.slice(0, 5).join(', ') + ')');
let mBad = 0;
for (const [from, to] of Object.entries(MOVED_PAGES)) {
  for (const p of [from, from + '.html']) {
    const x = await call(p + '?ref=t', { headers: NAV });
    if (x.status !== 301 || loc(x) !== to + '?ref=t') { mBad++; if (mBad <= 5) console.log('  ' + p + ' → ' + x.status + ' ' + loc(x) + ' (want ' + to + ')'); }
  }
  if (MOVED_PAGES[to] || LEGACY_WP[to]) chains.push(from + ' → ' + to + ' → …');
}
ok(mBad === 0, 'every MOVED_PAGES entry 301s (clean + .html, query kept) (' + mBad + ' bad)');
let lBad = 0;
for (const [from, to] of Object.entries(LEGACY_WP)) {
  for (const p of [from, from + '/']) {
    const x = await call(p, { headers: NAV });
    if (x.status !== 301 || loc(x) !== to) { lBad++; if (lBad <= 5) console.log('  ' + p + ' → ' + x.status + ' ' + loc(x) + ' (want ' + to + ')'); }
  }
  if (LEGACY_WP[to] || MOVED_PAGES[to.replace(/\.html$/, '')]) chains.push(from + ' → ' + to + ' → ' + (MOVED_PAGES[to.replace(/\.html$/, '')] || LEGACY_WP[to]));
}
ok(lBad === 0, 'every LEGACY_WP entry 301s (with and without trailing /) (' + lBad + ' bad)');
for (const c of chains) console.log('WARN two-hop redirect (works, one extra 301 — fix in the generator, not by hand): ' + c);

// ── 5. root-only pages ─────────────────────────────────────────────────────────────────────────────────
section('root-only pages');
for (const [p, want] of [['/en/trip', '/trip'], ['/zh/trip.html', '/trip'], ['/ar/my-list', '/my-list'], ['/ja/font-compare', '/font-compare'],
  ['/ko/t/ab12cd34ef56', '/t/ab12cd34ef56'], ['/en/trip?x=1', '/trip?x=1'], ['/hi/trip/', '/trip']]) {
  r = await call(p, { headers: NAV });
  ok(r.status === 301 && loc(r) === want, `${p} → 301 ${want} (got ${r.status} ${loc(r)})`);
}

// ── 6. API edges ───────────────────────────────────────────────────────────────────────────────────────
section('API edges');
r = await call('/api/plan');
ok(r.status === 405, 'GET /api/plan → 405');
ok(r.headers.get('x-content-type-options') === 'nosniff' && /frame-ancestors/.test(r.headers.get('content-security-policy') || ''), 'Worker JSON carries security headers');
r = await call('/api/trips/zzzzzzzzzzzz');
ok(r.status === 404, 'unknown trip → 404');
r = await call('/api/trips', { method: 'POST', body: { itin: { days: [] } } });
ok(r.status === 400, 'empty trip → 400');
r = await call('/api/email', { method: 'POST', body: { email: 'a"b@x.com' } });
ok(r.status === 400, 'email with dangerous chars → 400');
r = await call('/api/contact', { method: 'POST', body: { email: 'reader@example.com', message: '' } });
ok(r.status === 400, 'contact without message → 400');
r = await call('/t/zzzzzzzzzzzz', { headers: NAV });
ok(r.status === 200 && /noindex/.test(r.headers.get('x-robots-tag') || ''), '/t/<unknown id> still serves the planner, noindex');
// rate limit: limited → 429, binding error → fail open
const RL_NO = { async limit() { return { success: false }; } }, RL_ERR = { async limit() { throw new Error('rl down'); } };
r = await call('/api/plan', { method: 'POST', body: {}, env: { ...baseEnv, RL_PLAN: RL_NO } });
ok(r.status === 429, 'rate-limited /api/plan → 429');
r = await call('/api/trips', { method: 'POST', body: { itin: { days: [{ day: 1, items: [] }] } }, env: { ...baseEnv, RL_WRITE: RL_ERR } });
ok(r.status === 200, 'rate-limit binding error fails open (trip still saved, got ' + r.status + ')');
r = await call('/api/trips', { method: 'POST', body: { itin: { days: [{ day: 1, items: [] }] } }, env: { ...baseEnv, RL_WRITE: undefined } });
ok(r.status === 200, 'missing rate-limit binding fails open');
// errors: no detail without ?debug
const BROKEN = { ...baseEnv, TRIPS: { async get() { throw new Error('SECRET-INTERNAL'); } } };
r = await call('/api/trips/abc123', { env: BROKEN });
let txt = await r.text();
ok(r.status === 500 && !txt.includes('SECRET-INTERNAL'), 'handler error → 500 without internal detail');
r = await call('/api/trips/abc123?debug', { env: BROKEN });
ok((await r.text()).includes('SECRET-INTERNAL'), '?debug shows the detail');

ok(threw === 0, 'fetch() never threw (' + threw + ' requests threw = 1101 error pages live)');
console.log(`${pass} passed · ${fail} failed`);
console.log(fail ? fail + ' FAILED' : 'ALL PASS');
process.exit(fail ? 1 : 0);
