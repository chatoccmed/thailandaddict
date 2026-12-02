#!/usr/bin/env node
// Inventory of the doubled "getting around" articles (plan v5, Phase 0).
// Every province has up to two: `<city>-getting-around` (type prep, the older guide) and
// `getting-around-<city>` (type activity-compare, the newer comparison). This script only READS:
// it lists each pair with its size, dates, languages and how many pages link to each slug,
// so the owner can choose how to consolidate. It changes nothing.
//
//   node _internal/getting-around-inventory.mjs            → table on stdout
//   node _internal/getting-around-inventory.mjs --json     → JSON on stdout
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const C = path.join(ROOT, 'astro/src/content');
const LOCS = ['en', 'zh', 'ru', 'ko', 'ja', 'hi', 'he', 'ar'];

const thDir = path.join(C, 'articles');
const slugs = fs.readdirSync(thDir).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5));
const older = new Set(slugs.filter(s => s.endsWith('-getting-around')));
const newer = new Set(slugs.filter(s => s.startsWith('getting-around-') && s !== 'getting-around-thailand'));
const cities = new Set([...older].map(s => s.slice(0, -'-getting-around'.length))
  .concat([...newer].map(s => s.slice('getting-around-'.length))));

// Count, for every slug, the number of OTHER files that link to it (any locale prefix).
const wanted = new Set([...older, ...newer]);
const inbound = Object.fromEntries([...wanted].map(s => [s, 0]));
const re = /(?:getting-around-[a-z0-9-]+|[a-z0-9-]+-getting-around)(?![a-z0-9-])/g;
function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'images' && e.name !== 'node_modules') walk(p); continue; }
    if (!/\.(json|html|astro)$/.test(e.name)) continue;
    const self = e.name.replace(/\.(json|html|astro)$/, '');
    const seen = new Set(fs.readFileSync(p, 'utf8').match(re) || []);
    for (const s of seen) if (wanted.has(s) && s !== self) inbound[s]++;
  }
}
walk(path.join(ROOT, 'astro/src'));
walk(path.join(ROOT, 'astro/public'));

function info(slug) {
  const f = path.join(thDir, slug + '.json');
  if (!fs.existsSync(f)) return null;
  const d = JSON.parse(fs.readFileSync(f, 'utf8'));
  const langs = ['th', ...LOCS.filter(l => fs.existsSync(path.join(C, `articles-${l}`, slug + '.json')))];
  return {
    slug, type: d.type, kb: Math.round(fs.statSync(f).size / 1024),
    modified: d.modifiedDate || '', factChecked: d.factCheckedDate || '',
    blocks: (d.blocks || []).length, faq: (d.faq || []).length,
    langs, inbound: inbound[slug],
  };
}

const rows = [...cities].sort().map(city => ({
  city, older: info(`${city}-getting-around`), newer: info(`getting-around-${city}`),
}));

if (process.argv.includes('--json')) { console.log(JSON.stringify(rows, null, 1)); process.exit(0); }

const cell = x => x ? `${x.kb} KB · ${x.blocks} บล็อก · FAQ ${x.faq} · ลิงก์เข้า ${x.inbound} · ${x.langs.join('/')}${x.modified ? ' · แก้ ' + x.modified : ''}` : '—';
console.log('| เมือง | `<city>-getting-around` (prep, เก่ากว่า) | `getting-around-<city>` (activity-compare) |');
console.log('|---|---|---|');
for (const r of rows) console.log(`| ${r.city} | ${cell(r.older)} | ${cell(r.newer)} |`);
const both = rows.filter(r => r.older && r.newer).length;
console.log(`\nคู่ที่มีทั้งสองแบบ: ${both} · มีแค่แบบเก่า: ${rows.filter(r => r.older && !r.newer).length} · มีแค่แบบใหม่: ${rows.filter(r => !r.older && r.newer).length} · รวมเมือง ${rows.length}`);
