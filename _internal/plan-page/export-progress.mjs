// Control room: build the owner plan page's province progress doc (artifact db progress/provinces)
// from a COMMITTED checkout, so the page shows what is saved, not work-in-progress files.
// Usage: node _internal/plan-page/export-progress.mjs ~/tl-build-ta /tmp/prov.json [workingSlug,...]
// Then: ArtifactData set progress/provinces with {updated, commit, rows} (add rows[i].wn = what is being done).
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
const [root, out, working = ''] = process.argv.slice(2);
const tmp = out + '.gap.json'; execFileSync('/bin/sh', ['-c', '"$0" "$1" --json > "$2"', process.execPath, path.join(root, '_internal/streams/stream1-gap.mjs'), tmp]); const rows = JSON.parse(fs.readFileSync(tmp, 'utf8'));
const C = (p) => path.join(root, 'astro/src/content', p);
const exists = (slug) => fs.existsSync(C('articles/' + slug + '.json'));
const read = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
// exact deep-page count from card pageHref (PLACE-SCHEMA-v1); the gap script's name match is a fallback
const byCluster = {};
for (const f of fs.readdirSync(C('articles'))) { if (!f.endsWith('.json')) continue; const a = read(C('articles/' + f)); if (a && a.cluster) (byCluster[a.cluster] ||= []).push(a); }
const exact = (hub, re) => {
  const list = (byCluster[hub] || []).find((a) => re.test(a.slug)); if (!list) return null;
  const cards = (list.blocks || []).filter((b) => b && b.kind === 'restaurant');
  const linked = cards.filter((b) => b.pageHref && exists(String(b.pageHref).replace(/^\/+(en\/)?/, '').replace(/\.html$/, ''))).length;
  return { ranked: cards.length, deep: linked };
};
const W = new Set(working.split(',').filter(Boolean));
const out_rows = rows.map((r) => {
  const d = r.deep;
  const at = exact(r.hub, /^top10-attractions-/), re = exact(r.hub, /^top10-popular-restaurants-/), ca = exact(r.hub, /^top10-popular-cafes-/);
  const pick = (e, ranked, heur) => ({ n: e ? e.ranked : ranked, d: Math.max(e ? e.deep : 0, heur) });
  return {
    s: r.hub, th: r.th, rg: r.region, t: r.tourist ? 1 : 0, k: r.kind === 'province' ? 'p' : 'd',
    l: ['attractions', 'restaurants', 'cafes', 'popular', 'kids', 'luxury', 'budget', 'romantic'].map((k) => r.lists[k]).join(''),
    dp: {
      a: pick(at, d.attractionsRanked, d.attractionsWithDeepPage),
      r: pick(re, d.restaurantsRanked, d.restaurantsWithDeepPage),
      c: pick(ca, d.cafesRanked, d.cafesWithDeepPage),
      h: { n: d.hotelsListed, d: d.hotelsListed - d.hotelsWithoutReview },
    },
    w: W.has(r.hub) ? 1 : 0,
  };
});
const commit = execFileSync('git', ['-C', root, 'rev-parse', '--short', 'HEAD']).toString().trim();
fs.writeFileSync(out, JSON.stringify({ commit, rows: out_rows }));
console.log(out_rows.length, 'rows from', commit);
