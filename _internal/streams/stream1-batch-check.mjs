#!/usr/bin/env node
// Stream 1 — check one province's list + deep pages before commit (read-only).
//
//   node _internal/streams/stream1-batch-check.mjs <province>      e.g. nan
//
// Finds by itself, in astro/src/content/articles{,-en}:
//   deep pages = articles in cluster <province> that carry a top-level placeId
//   lists      = top10-*  articles in that cluster that have `restaurant` cards (not top10-activities-*:
//                those rank bookable tours, not places, and sit outside the 8-list standard)
// Checks: schema · banned words / "we visited" · deep page placeId → place file exists ·
//   list card placeId + pageHref (page exists, same placeId) · no text link in card descHtml
//   (the layout renders the button from pageHref) · card/page pin = place-file geo exactly ·
//   no two different places sharing one point (a venue borrowing its resort's pin).
// Place files: _internal/places/<province>/*.json (PLACE-SCHEMA-v1). Also run
//   node db/scripts/check-place.mjs _internal/places/<province>/
// Exit 1 when anything fails.
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const prov = process.argv[2];
if (!prov) { console.error('usage: stream1-batch-check.mjs <province>'); process.exit(2); }
const S = await import(path.join(ROOT, 'astro/src/lib/schemas.mjs'));
const C = d => path.join(ROOT, 'astro/src/content', d);
const PD = path.join(ROOT, '_internal/places', prov);
const places = fs.existsSync(PD) ? Object.fromEntries(fs.readdirSync(PD).filter(f => f.endsWith('.json')).map(f => [f.slice(0, -5), JSON.parse(fs.readFileSync(path.join(PD, f), 'utf8'))])) : {};
const BAN = /ตอบโจทย์|โดดเด่น|ครบครัน|ระดับโลก|สุดยอด|อันซีน|อ่ะ|แหละ|ไปมาเอง|เราไปมา|we visited|we went there|we stayed/gi;

const read = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const inCluster = d => fs.readdirSync(C(d)).filter(x => x.endsWith('.json')).map(x => ({ slug: x.slice(0, -5), file: path.join(C(d), x) }))
  .map(o => ({ ...o, raw: fs.readFileSync(o.file, 'utf8') })).map(o => ({ ...o, j: JSON.parse(o.raw) }))
  .filter(o => o.j.cluster === prov);

let fails = 0;
const pts = [];
const walk = (o, f, rootPid) => { if (Array.isArray(o)) return o.forEach(x => walk(x, f, rootPid)); if (o && typeof o === 'object') { if (typeof o.lat === 'number') pts.push({ f, lat: +o.lat.toFixed(5), lng: +o.lng.toFixed(5), pid: o.placeId || rootPid || null }); for (const k in o) walk(o[k], f, rootPid); } };

for (const d of ['articles', 'articles-en']) {
  const arts = inCluster(d);
  for (const a of arts) if (!/^top10-activities-/.test(a.slug)) walk(a.j, a.slug, a.j.placeId);
  const deep = arts.filter(a => a.j.placeId);
  const lists = arts.filter(a => /^top10-/.test(a.slug) && !/^top10-activities-/.test(a.slug) && (a.j.blocks || []).some(b => b && b.kind === 'restaurant'));
  for (const a of [...deep, ...lists]) {
    const j = a.j, issues = [];
    const r = S.articleSchema.safeParse(j); if (!r.success) issues.push('schema:' + r.error.issues[0].path.join('.') + ' ' + r.error.issues[0].message);
    const ban = a.raw.match(BAN); if (ban) issues.push('ban:' + [...new Set(ban)]);
    if (j.placeId && !places[j.placeId]) issues.push('placeId has no place file: ' + j.placeId);
    const isList = lists.includes(a);
    for (const b of (j.blocks || []).filter(b => b && b.kind === 'restaurant')) {
      if (isList) {
        if (!b.placeId || !places[b.placeId]) issues.push(`card ${b.rank} placeId ${b.placeId}`);
        const tgt = String(b.pageHref || '').replace(/^\/+/, '').replace(/^en\//, '').replace(/\.html$/, '');
        if (!tgt || !fs.existsSync(path.join(C(d), tgt + '.json'))) issues.push(`card ${b.rank} pageHref ${b.pageHref}`);
        else { const t = read(path.join(C(d), tgt + '.json')); if (t.placeId !== b.placeId) issues.push(`card ${b.rank} placeId ${b.placeId} != page ${t.placeId}`); }
        if (/อ่านรายละเอียด →|Full details →/.test(b.descHtml || '')) issues.push(`card ${b.rank} text link in descHtml`);
      }
      const pid = b.placeId || j.placeId, g = places[pid]?.geo;
      if (typeof b.lat === 'number') { if (!g) issues.push(`card ${b.rank} has lat but place ${pid} has no geo`); else if (Math.abs(b.lat - g.lat) > 1e-5 || Math.abs(b.lng - g.lng) > 1e-5) issues.push(`card ${b.rank} lat ≠ place geo`); }
      else if (g && isList) issues.push(`card ${b.rank} no lat but place has geo`);
    }
    if (typeof j.lat === 'number') { const g = places[j.placeId]?.geo; if (!g || Math.abs(j.lat - g.lat) > 1e-5 || Math.abs(j.lng - g.lng) > 1e-5) issues.push('root lat ≠ place geo'); }
    if (issues.length) fails++;
    console.log((issues.length ? 'FAIL ' : 'ok   ') + d + '/' + a.slug + (isList ? ' [list]' : ''), issues.join(' | '));
  }
}
// reviews in the province also carry pins — include them in the shared-point check
for (const f of fs.readdirSync(C('reviews')).filter(x => x.endsWith(`-${prov}.json`))) walk(read(path.join(C('reviews'), f)), 'reviews/' + f, 'review:' + f);
const by = {}; for (const p of pts) (by[p.lat + ',' + p.lng] ||= []).push(p);
for (const [k, arr] of Object.entries(by)) { const ids = new Set(arr.map(a => a.pid || 'page:' + a.f)); if (ids.size > 1) { fails++; console.log('SHARED POINT', k, [...ids].join(' / ')); } }
console.log(fails ? `\n${fails} problem(s)` : '\nall ok');
process.exit(fails ? 1 : 0);
