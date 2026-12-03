// node assemble.mjs <loc> [--force] <slug...|all>
// Builds astro/src/content/articles-<loc>/<slug>.json = deep clone of the EN article with the translated units laid in.
// Frozen fields stay byte-identical to EN. Only writes a unit that passes checkUnit (unless --force).
// Raw prose <a href> is rewritten with the site's 3-way link() rule: twin in <loc> → /<loc>/ · else EN page → /en/ · trip/my-list/font-compare → root.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, C, LOC, WORK, ARGS, unitOut, readJson, pathOf, checkUnit, lines } from './lib.mjs';

const force = ARGS.includes('--force');
let slugs = ARGS.filter((a) => !a.startsWith('--'));
const pending = lines(path.join(WORK, 'pending.txt'));
if (slugs[0] === 'all') slugs = pending.filter((s) => fs.existsSync(unitOut(s)));

const slugsIn = (loc) => {
  const set = new Set();
  for (const k of ['reviews', 'roundups', 'articles']) {
    const d = path.join(C, `${k}-${loc}`);
    if (fs.existsSync(d)) for (const f of fs.readdirSync(d)) if (f.endsWith('.json')) set.add(f.slice(0, -5));
  }
  const pub = path.join(ROOT, 'astro/public', loc);
  if (fs.existsSync(pub)) for (const f of fs.readdirSync(pub)) if (f.endsWith('.html')) set.add(f.slice(0, -5));
  return set;
};
// a pending article counts as a /<loc>/ twin only once its unit passes — so a partial assemble never links to a page that is not there yet.
// Re-run `assemble <loc> all` at the end: it rebuilds every file from EN, so early files then get their /<loc>/ links.
const MINE = slugsIn(LOC); for (const s of pending) if (fs.existsSync(unitOut(s)) && checkUnit(s).ok) MINE.add(s);
const EN = slugsIn('en');
const ROOT_ONLY = new Set(['trip', 'my-list', 'font-compare']);
const link = (href) => {
  if (/^(https?:|mailto:|tel:|#|\/\/)/.test(href)) return href;
  const c = href.replace(/\.html(?=$|[#?])/, '').replace(/^\/?(?:en|zh|ru|ko|ja|hi|he|ar)\//, '/').replace(/^\//, '');
  const slug = c.split(/[#?]/)[0];
  if (ROOT_ONLY.has(slug)) return `/${c}`;
  const p = MINE.has(slug) ? `/${LOC}` : (EN.has(slug) ? '/en' : '');
  return `${p}/${c}`.replace(/\/+/g, '/');
};
const rewrite = (s) => s.replace(/(<a\b[^>]*?\bhref=")([^"]*)(")/g, (m, a, h, b) => a + link(h) + b);

fs.mkdirSync(path.join(C, `articles-${LOC}`), { recursive: true });
let wrote = 0, failed = 0; const report = [];
for (const slug of slugs) {
  const r = checkUnit(slug);
  if (!r.ok && !force) { failed++; report.push(`FAIL ${slug}: ${r.probs.slice(0, 3).join(' ; ')}${r.probs.length > 3 ? ` (+${r.probs.length - 3})` : ''}`); continue; }
  const en = readJson(path.join(C, 'articles-en', slug + '.json'));
  const out = readJson(unitOut(slug));
  const tr = structuredClone(en);
  for (const [id, v] of Object.entries(out)) {
    const p = pathOf(id); let o = tr;
    for (const k of p.slice(0, -1)) o = o[k];
    if (o === undefined || !(p[p.length - 1] in o)) { report.push(`WARN ${slug}: id ${id} has no target`); continue; }
    o[p[p.length - 1]] = v;
  }
  const walk = (v) => {
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === 'object') { for (const k of Object.keys(v)) v[k] = walk(v[k]); return v; }
    return typeof v === 'string' && v.includes('href=') ? rewrite(v) : v;
  };
  walk(tr);
  fs.writeFileSync(path.join(C, `articles-${LOC}`, slug + '.json'), JSON.stringify(tr, null, 2) + '\n');
  wrote++;
}
console.log(`assembled ${wrote}, not ready ${failed}`);
for (const l of report) console.log('  ' + l);
