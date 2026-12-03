// Stream 4 — check the Worker on the LIVE site (or a version preview URL) after a deploy that changed worker.js.
// Companion of predeploy-worker.sh (local, before) — this one is after. It complements, does not replace,
// _internal/audit/run-prod-checks.sh (live-verify-redirects.mjs there walks every merged-review 301).
//
//   node _internal/planner/live-check-worker.mjs                 read-only: GET/HEAD only, nothing is written
//   node _internal/planner/live-check-worker.mjs --write         + saves ONE test trip to production KV (kept 1 year,
//                                                                  titled "live-check …") and casts 2 votes on it
//   node _internal/planner/live-check-worker.mjs --ai            + ONE /api/plan call (Workers AI, counts against
//                                                                  RL_PLAN 15/min) → answers "does JSON mode work?"
//   --site https://<version>-thailandaddict.<sub>.workers.dev    check a preview/staging URL instead of production
//   --trip <id>                                                  also check an existing shared trip /t/<id>
//
// Every request that a browser would make as a page load is sent with Sec-Fetch-Mode: navigate — without it,
// a missing run_worker_first passes here and 404s for real visitors (CLAUDE.md "Deploy").
// /go/b is checked with redirect: 'manual', so no click ever reaches CJ.
// Exit 1 = a check failed. WARN lines do not fail the run.
import { fileURLToPath, pathToFileURL } from 'url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url)).replace(/[\\/]$/, '');
const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
const SITE = (arg('--site', 'https://thailandaddict.com')).replace(/\/$/, '');
const WRITE = process.argv.includes('--write'), USE_AI = process.argv.includes('--ai'), TRIP = arg('--trip', '');
const { MOVED_PAGES } = await import(pathToFileURL(ROOT + '/worker-redirects.js').href);
const { LEGACY_WP } = await import(pathToFileURL(ROOT + '/worker-legacy-redirects.js').href);

let fail = 0, warn = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const note = (c, m) => { console.log((c ? 'PASS ' : 'WARN ') + m); if (!c) warn++; };
const UA = 'thailandaddict-live-check/1';
const NAV = { 'User-Agent': UA, 'Sec-Fetch-Mode': 'navigate', 'Sec-Fetch-Dest': 'document', Accept: 'text/html' };
const API = { 'User-Agent': UA, 'Content-Type': 'application/json', Accept: 'application/json' };
const bust = () => 'lc=' + Date.now().toString(36);
async function req(path, opts = {}) {
  for (let i = 0; i < 3; i++) {
    try { return await fetch(SITE + path, { redirect: 'manual', ...opts }); }
    catch (e) { if (i === 2) return { status: 0, headers: new Headers(), text: async () => String(e) }; await new Promise(r => setTimeout(r, 1500)); }
  }
}
const loc = r => (r.headers.get('location') || '').replace(SITE, '');
const sleep = ms => new Promise(r => setTimeout(r, ms));
console.log('site ' + SITE + (WRITE ? ' · --write' : '') + (USE_AI ? ' · --ai' : ''));

// ── pages pass through the Worker to assets ──
for (const p of ['/', '/city-chiang-mai', '/en/city-chiang-mai', '/trip']) {
  const r = await req(p + '?' + bust(), { headers: NAV });
  ok(r.status === 200, `${p} (navigate) → 200 (got ${r.status})`);
  if (p === '/trip') {
    const html = await r.text();
    // markers of the phase-0 page (64ff25ec). Missing = the deploy did not carry the new trip.html.
    ok(html.includes('isForeignReader') && html.includes('leaveShared'), '/trip is the phase-0 page (isForeignReader + leaveShared present)');
    ok(!/noindex/i.test(r.headers.get('x-robots-tag') || ''), '/trip itself stays indexable');
  }
}

// ── /go/b ──
const CJ = 'https://www.anrdoezrs.net/click-101809619-17293139?';
const bk = 'https://www.booking.com/hotel/th/example.th.html';
for (const h of [{ 'User-Agent': UA }, NAV]) {
  const r = await req('/go/b?u=' + encodeURIComponent(bk) + '&sid=live-check', { headers: h });
  const L = r.headers.get('location') || '';
  const q = L.startsWith(CJ) ? new URLSearchParams(L.slice(CJ.length)) : null;
  ok(r.status === 302 && q && q.get('url') === bk, `/go/b${h['Sec-Fetch-Mode'] ? ' (navigate)' : ''} → 302 CJ PID/ad locked (got ${r.status} ${L.slice(0, 70)})`);
}
{ const r = await req('/go/b?u=' + encodeURIComponent('https://evil.example/'), { headers: NAV });
  ok(new URLSearchParams((r.headers.get('location') || '').slice(CJ.length)).get('url') === 'https://www.booking.com/', '/go/b open-redirect guard'); }

// ── 301s (one sample of each map; run-prod-checks.sh walks all merged reviews) ──
const [mFrom, mTo] = Object.entries(MOVED_PAGES)[0], [lFrom, lTo] = Object.entries(LEGACY_WP)[0];
for (const [p, want] of [[mFrom, mTo], [mFrom + '.html', mTo], [lFrom, lTo], [lFrom + '/', lTo], ['/en/trip', '/trip'], ['/ja/my-list', '/my-list']]) {
  const r = await req(p, { headers: NAV });
  ok(r.status === 301 && loc(r) === want, `${p} → 301 ${want} (got ${r.status} ${loc(r)})`);
}

// ── API edges + shared-trip noindex (read-only) ──
{ const r = await req('/api/plan', { headers: API }); ok(r.status === 405, 'GET /api/plan → 405 (got ' + r.status + ')'); }
{ const r = await req('/api/trips/zzzzzzzzzzzz?' + bust(), { headers: API }); ok(r.status === 404, 'unknown trip → 404 (got ' + r.status + ')'); }
async function checkShared(id) {
  const r = await req('/t/' + id + '?' + bust(), { headers: NAV });
  const html = await r.text();
  ok(r.status === 200, `/t/${id} → 200 (got ${r.status})`);
  ok(/noindex/i.test(r.headers.get('x-robots-tag') || ''), `/t/${id} X-Robots-Tag noindex (got "${r.headers.get('x-robots-tag') || ''}")`);
  ok(html.includes('<meta name="robots" content="noindex, nofollow">') && html.includes('__TRIP_ID__'), `/t/${id} robots meta + trip id injected`);
}
await checkShared('zzzzzzzzzzzz');
if (TRIP) {
  await checkShared(TRIP);
  const r = await req('/api/trips/' + TRIP + '?' + bust(), { headers: API });
  const t = r.status === 200 ? await r.json() : null;
  ok(t && t.itin && t.collab, `existing trip ${TRIP} still loads with its votes (${t ? JSON.stringify(t.collab.votes).slice(0, 80) : r.status})`);
}

// ── --write: one test trip, two voters ──
if (WRITE) {
  const body = { itin: { title: 'live-check ' + new Date().toISOString().slice(0, 16) + ' (ทดสอบระบบ)', days: [{ day: 1, items: [{ type: 'see', name: 'live-check', url: '/' }] }] }, prefs: { days: 1 } };
  const r = await req('/api/trips', { method: 'POST', headers: API, body: JSON.stringify(body) });
  const j = r.status === 200 ? await r.json() : {};
  ok(j.ok && /^[a-z0-9]{12}$/.test(j.tripId || ''), 'POST /api/trips saved a test trip (' + (j.tripId || r.status) + ')');
  if (j.tripId) {
    await checkShared(j.tripId);
    const v1 = await (await req(`/api/trips/${j.tripId}/vote`, { method: 'POST', headers: API, body: JSON.stringify({ key: 'livecheck', voter: 'livecheck-a' }) })).json().catch(() => ({}));
    const v2 = await (await req(`/api/trips/${j.tripId}/vote`, { method: 'POST', headers: API, body: JSON.stringify({ key: 'livecheck', voter: 'livecheck-b' }) })).json().catch(() => ({}));
    ok(v1.ok && v2.ok, `two voters accepted (counts ${v1.count}, ${v2.count})`);
    const noVoter = await req(`/api/trips/${j.tripId}/vote`, { method: 'POST', headers: API, body: JSON.stringify({ key: 'livecheck' }) });
    ok(noVoter.status === 400, 'vote without a voter id → 400 (phase-0 vote code is live)');
    // KV list() can lag ~60 s: poll up to 90 s for both votes to show
    let got = 0;
    for (let i = 0; i < 10 && got < 2; i++) {
      const t = await (await req(`/api/trips/${j.tripId}?` + bust(), { headers: API })).json().catch(() => ({}));
      got = (t.collab && t.collab.votes && t.collab.votes.livecheck) || 0;
      if (got < 2) await sleep(10000);
    }
    ok(got === 2, `both votes kept after KV settles (got ${got}) — the old code could lose one`);
    console.log('     test trip: ' + SITE + '/t/' + j.tripId + ' (stays in KV 1 year; harmless, noindex)');
  }
}

// ── --ai: does Workers AI accept JSON mode for this model? ──
if (USE_AI) {
  const prefs = { provinces: ['เชียงใหม่'], days: 3, nights: 2, pax: 2, pace: 'สมดุล', interests: ['ธรรมชาติ'] };
  const t0 = Date.now();
  const r = await req('/api/plan?debug', { method: 'POST', headers: API, body: JSON.stringify({ saved: [], prefs }) });
  const j = r.status === 200 ? await r.json() : {};
  const secs = ((Date.now() - t0) / 1000).toFixed(1);
  ok(j.ok && j.itinerary && j.itinerary.days.length, `/api/plan answered with a plan in ${secs}s (status ${r.status})`);
  const d0 = (j.dbg || [])[0] || {};
  note(j.usedAI, 'usedAI = ' + j.usedAI + (j.usedAI ? '' : ' — plan came from fallback(): AI failed twice'));
  note(!d0.err && d0.attempt === 0 && d0.days > 0, 'JSON mode (attempt 0) accepted by the model' + (d0.err ? ' — refused: ' + d0.err : '') +
    ' · if this stays WARN across a few tries: drop response_format in callAI (STREAM-4 §0.4 item 1)');
  const items = (j.itinerary && j.itinerary.days || []).flatMap(d => d.items || []);
  ok(items.every(i => !('travelNote' in i) && !('dur' in i)), 'no AI-written travelNote/dur in the plan');
  ok((j.itinerary && j.itinerary.outside) !== undefined, 'itinerary.outside present (province-lock code is live)');
  console.log('     dbg: ' + JSON.stringify(j.dbg || []).slice(0, 300));
}

console.log(fail ? `${fail} FAILED · ${warn} warn` : `ALL PASS · ${warn} warn`);
process.exit(fail ? 1 : 0);
