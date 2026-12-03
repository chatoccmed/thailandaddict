#!/usr/bin/env node
// Stream 1 — exact gap per city hub against the owner's 8-list standard (2026-12-04).
// Read-only. Counts from the TH source folders (astro/src/content/{articles,roundups,reviews}).
//
//   node _internal/streams/stream1-gap.mjs            → markdown table to stdout
//   node _internal/streams/stream1-gap.mjs --json     → JSON (one row per hub)
//   node _internal/streams/stream1-gap.mjs nan        → detail for one hub (items + deep-page matches)
//
// Two levels per list, because many provinces already carry a SHORT list that is not the standard:
//   F = full format  — the ranked page type the standard means (eat-ranking `restaurant` cards for
//                      attractions/restaurants/cafés/kids · a hotel roundup for the 4 hotel lists)
//   L = light list   — an article with a `ranked` block (short blurbs, no per-item fields/map pins).
//                      Counts as "has something" but NOT as meeting the standard; it is upgrade input.
// Deep pages: hotels = roundup entries whose reviewUrl resolves to a review file.
//             attractions/restaurants = a separate article in the same cluster whose h1/title carries
//             the item's core name (heuristic — printed per item in detail mode so a human can check).
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const C = p => path.join(ROOT, 'astro/src/content', p);
const readJson = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };

// hub list = PROVINCES + DESTINATIONS exactly as gen-hubs.mjs declares them (parsed, not imported:
// importing gen-hubs would run it and rewrite hub pages).
const GH = fs.readFileSync(path.join(ROOT, '_internal/gen-hubs.mjs'), 'utf8');
const grab = name => {
  const m = GH.match(new RegExp(`const ${name} = \\[([\\s\\S]*?)\\];`));
  return [...m[1].matchAll(/\['([a-z-]+)','([^']+)','([a-z]+)'\]/g)].map(x => ({ slug: x[1], th: x[2], region: x[3] }));
};
const PROV = grab('PROVINCES').map(x => ({ ...x, kind: 'province' }));
const DEST = grab('DESTINATIONS').map(x => ({ ...x, kind: 'destination' }));
const TOPDEST = JSON.parse(GH.match(/const TOPDEST = (\[[^\]]*\]);/)[1].replace(/'/g, '"'));
const HUBS = [...PROV, ...DEST];
const CITY_SLUGS = HUBS.map(h => h.slug);

// ── articles ──
const ARTS = [];
for (const f of fs.readdirSync(C('articles')).filter(x => x.endsWith('.json'))) {
  const a = readJson(C('articles/' + f)); if (!a) continue;
  const blocks = Array.isArray(a.blocks) ? a.blocks : [];
  const cards = blocks.filter(b => b && b.kind === 'restaurant');
  const ranked = blocks.filter(b => b && b.kind === 'ranked').flatMap(b => b.items || []);
  ARTS.push({ slug: a.slug || f.slice(0, -5), type: a.type, cluster: a.cluster || '', title: String(a.h1 || a.title || '').replace(/<[^>]+>/g, ' '), cards, ranked });
}
const byCluster = {};
for (const a of ARTS) (byCluster[a.cluster] ||= []).push(a);

// ── roundups → city (same rule as gen-hubs buildRoundupIndex) ──
const RU_ALIAS = { korat: 'nakhon-ratchasima', prachuap: 'prachuap-khiri-khan', 'koh-samet': 'rayong' };
const REVIEW_FILES = new Set(fs.readdirSync(C('reviews')).filter(x => x.endsWith('.json')).map(x => x.slice(0, -5)));
const RU = {};
for (const f of fs.readdirSync(C('roundups')).filter(x => x.endsWith('.json'))) {
  const slug = f.slice(0, -5); const o = readJson(C('roundups/' + f)); if (!o) continue;
  const cands = CITY_SLUGS.filter(c => slug === `top10-hotels-${c}` || slug.includes(`-${c}-`) || slug.endsWith(`-${c}`) || new RegExp(`^top\\d+-${c}-`).test(slug));
  let city = cands.sort((a, b) => b.length - a.length)[0] || null;
  if (!city) for (const [al, canon] of Object.entries(RU_ALIAS)) if (slug.includes(al)) { city = canon; break; }
  if (!city) continue;
  const entries = (o.entries || []).map(e => {
    const rs = String(e.reviewUrl || '').replace(/^\/+/, '').replace(/^en\//, '').replace(/\.html$/, '').split(/[?#]/)[0];
    return { name: e.name, review: rs, hasReview: REVIEW_FILES.has(rs) };
  });
  (RU[city] ||= []).push({ slug, entries });
}

// ── classifiers ──
const RX = {
  luxury: /luxury|5-?star/,
  budget: /budget|hostel/,
  romantic: /couple|honeymoon|romantic/,
  love: /love-hotels/,            // short-stay "love hotels" — NOT the romantic list (owner to confirm)
  family: /family|kid/,
};
const coreName = n => String(n || '').replace(/\(.*?\)/g, ' ').split(/\s[—–-]\s|·|\|/)[0].replace(/\s+/g, ' ').trim();
// A deep page is a single-place article (attraction / activity hero / food profile), never a list,
// itinerary or comparison. Item names like "เสาดินนาน้อยและคอกเสือ" are split on และ/+ so either half matches.
const DEEP_TYPES = new Set(['attraction', 'activity', 'food']);
function deepMatch(city, itemName, selfSlug) {
  const parts = coreName(itemName).split(/\s*(?:และ|\+|&)\s*/).map(x => x.trim()).filter(x => x.length >= 4);
  if (!parts.length) return null;
  const pool = (byCluster[city] || []).filter(a => a.slug !== selfSlug && DEEP_TYPES.has(a.type) && !/^top\d+-/.test(a.slug) && a.ranked.length < 3);
  const hit = pool.find(a => parts.some(p => a.title.includes(p)));
  return hit ? hit.slug : null;
}

function rowFor(h) {
  const s = h.slug, arts = byCluster[s] || [], rus = RU[s] || [];
  const full = (re, minCards = 3) => arts.filter(a => re.test(a.slug) && a.cards.length >= minCards);
  const light = re => arts.filter(a => re.test(a.slug) && a.ranked.length >= 3);
  const attF = full(new RegExp(`^top10-attractions-${s}$`));
  const resF = full(new RegExp(`^top10-popular-restaurants-${s}$`));
  const cafF = full(/^top10-popular-cafes-/);
  const kidF = full(/^top10-kids-/);
  const attL = light(/-attractions$/);
  const resL = light(/restaurant|local-food|food-guide/);
  const cafL = light(/cafe/);
  const kidL = light(/kid|children/);
  const pop = rus.filter(r => r.slug === `top10-hotels-${s}`);
  const lux = rus.filter(r => RX.luxury.test(r.slug));
  const bud = rus.filter(r => RX.budget.test(r.slug));
  const rom = rus.filter(r => RX.romantic.test(r.slug));
  const love = rus.filter(r => RX.love.test(r.slug));
  // hotel deep pages: every entry of the 4 hotel lists must resolve to a review file
  const hotelEntries = [...pop, ...lux, ...bud, ...rom].flatMap(r => r.entries);
  const hotelMissing = hotelEntries.filter(e => !e.hasReview).length;
  // attraction / restaurant deep pages (heuristic name match)
  const items = (lst) => lst.flatMap(a => a.cards.map(c => ({ name: c.name, deep: deepMatch(s, c.name, a.slug) })));
  const attItems = items(attF), resItems = items(resF), cafItems = items(cafF);
  const lists = {
    attractions: attF.length ? 'F' : attL.length ? 'L' : '-',
    restaurants: resF.length ? 'F' : resL.length ? 'L' : '-',
    cafes: cafF.length ? 'F' : cafL.length ? 'L' : '-',
    popular: pop.length ? 'F' : '-',
    kids: kidF.length ? 'F' : kidL.length ? 'L' : '-',
    luxury: lux.length ? 'F' : '-',
    budget: bud.length ? 'F' : '-',
    romantic: rom.length ? 'F' : '-',
  };
  const fullCount = Object.values(lists).filter(v => v === 'F').length;
  return {
    hub: s, th: h.th, kind: h.kind, region: h.region, tourist: TOPDEST.includes(s) || h.kind === 'destination',
    lists, fullCount, missing: 8 - fullCount, loveHotels: love.length,
    otherHotelRoundups: rus.filter(r => !pop.includes(r) && !lux.includes(r) && !bud.includes(r) && !rom.includes(r) && !love.includes(r)).map(r => r.slug),
    deep: {
      hotelsListed: hotelEntries.length, hotelsWithoutReview: hotelMissing,
      attractionsRanked: attItems.length, attractionsWithDeepPage: attItems.filter(x => x.deep).length,
      restaurantsRanked: resItems.length, restaurantsWithDeepPage: resItems.filter(x => x.deep).length,
      cafesRanked: cafItems.length, cafesWithDeepPage: cafItems.filter(x => x.deep).length,
    },
    detail: { attF: attF.map(a => a.slug), attL: attL.map(a => a.slug), resF: resF.map(a => a.slug), resL: resL.map(a => a.slug), cafF: cafF.map(a => a.slug), cafL: cafL.map(a => a.slug), kidL: kidL.map(a => a.slug), pop: pop.map(r => r.slug), lux: lux.map(r => r.slug), bud: bud.map(r => r.slug), rom: rom.map(r => r.slug), attItems, resItems },
  };
}

const rows = HUBS.map(rowFor);
const arg = process.argv[2];
if (arg === '--json') { console.log(JSON.stringify(rows.map(({ detail, ...r }) => r), null, 2)); process.exit(0); }
if (arg && arg !== '--md') { const r = rows.find(x => x.hub === arg); if (!r) { console.error('no hub', arg); process.exit(1); } console.log(JSON.stringify(r, null, 2)); process.exit(0); }

const K = ['attractions', 'restaurants', 'cafes', 'popular', 'kids', 'luxury', 'budget', 'romantic'];
const tot = Object.fromEntries(K.map(k => [k, { F: 0, L: 0 }]));
for (const r of rows) for (const k of K) if (r.lists[k] !== '-') tot[k][r.lists[k]]++;
const sum = rows.reduce((a, r) => { for (const [k, v] of Object.entries(r.deep)) a[k] = (a[k] || 0) + v; return a; }, {});
console.log(`<!-- generated by _internal/streams/stream1-gap.mjs · ${new Date().toISOString().slice(0, 10)} · ${rows.length} hubs -->`);
console.log(`\n**Totals (hubs with the list, of ${rows.length}) — F = full format · L = light list only**\n`);
console.log('| list | F | L only | none |\n|---|---|---|---|');
for (const k of K) console.log(`| ${k} | ${tot[k].F} | ${tot[k].L} | ${rows.length - tot[k].F - tot[k].L} |`);
console.log(`\nDeep pages: hotels listed in the 4 hotel lists ${sum.hotelsListed} · without a review page ${sum.hotelsWithoutReview} · ranked attractions ${sum.attractionsRanked} (name-matched deep page ${sum.attractionsWithDeepPage}) · ranked restaurants ${sum.restaurantsRanked} (deep ${sum.restaurantsWithDeepPage}) · ranked cafés ${sum.cafesRanked} (deep ${sum.cafesWithDeepPage})\n`);
console.log('| hub | th | tourist | attr | rest | café | pop | kids | lux | budget | romantic | full /8 | love-hotel lists |');
console.log('|---|---|---|---|---|---|---|---|---|---|---|---|---|');
for (const r of [...rows].sort((a, b) => a.fullCount - b.fullCount || a.hub.localeCompare(b.hub)))
  console.log(`| ${r.hub} | ${r.th} | ${r.tourist ? '★' : ''} | ${K.map(k => r.lists[k]).join(' | ')} | ${r.fullCount} | ${r.loveHotels || ''} |`);
