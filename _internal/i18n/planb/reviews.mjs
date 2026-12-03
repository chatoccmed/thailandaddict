// node reviews.mjs <loc> extract | assemble   — hotel reviews that reviews-zh has and reviews-<loc> lacks
// Label fields reuse the wording the existing <loc> reviews already use for the same English (prefilled → .pre.json);
// everything else in TR goes to the translator as a normal unit; untranslated fields are copied from EN.
import fs from 'node:fs';
import path from 'node:path';
import { C, LOC, ARGS, UNITS, unitOut, unitSrc, readJson, pathOf, checkUnit } from './lib.mjs';
const dir = path.join(C, `reviews-${LOC}`);
const have = new Set(fs.readdirSync(dir));
const SLUGS = fs.readdirSync(path.join(C, 'reviews-zh')).filter((f) => f.endsWith('.json') && !have.has(f)).map((f) => f.slice(0, -5));
const TR = new Set(['type', 'typeFull', 'title', 'metaDesc', 'keywords', 'ogTitle', 'ogDesc', 'twDesc', 'schemaDesc', 'parentName', 'parentShort', 'parentCrumbName', 'navReviewLabel', 'crumbCityName', 'countryLabel', 'regionLabel', 'countryGuideLabel', 'badgeMid', 'badgeLoc', 'hiLoc', 'hiTag', 'qiType', 'qiPriceUnit', 'qiRooms', 'qiCol5Label', 'qiCol5Value', 'qiCol5Small', 'h1', 'intro', 'galleryAlts', 'body.html', 'highlights.title', 'highlights.text', 'ratingBars.label', 'booking.pros', 'booking.cons', 'agoda.pros', 'agoda.cons', 'honestSummary', 'honestChecks', 'rooms.name', 'rooms.full', 'tips.title', 'tips.body', 'info.k', 'info.v', 'nearby.n', 'nearby.d', 'relatedTitle', 'related.loc', 'related.price', 'prevLabel', 'nextLabel', 'faqTitle', 'faq.q', 'faq.a', 'quickAnswerHtml']);
const LABELS = ['type', 'typeFull', 'navReviewLabel', 'countryLabel', 'regionLabel', 'countryGuideLabel', 'badgeMid', 'qiType', 'qiPriceUnit', 'qiRooms', 'qiCol5Label', 'qiCol5Small', 'ratingBars.label', 'info.k', 'relatedTitle', 'prevLabel', 'nextLabel', 'faqTitle', 'crumbCityName', 'parentCrumbName', 'parentName', 'parentShort', 'badgeLoc', 'hiLoc'];
const gen = (p) => p.filter((k) => typeof k === 'string').join('.');
const leaves = (o) => { const out = []; const w = (v, p) => { if (Array.isArray(v)) return v.forEach((x, i) => w(x, [...p, i])); if (v && typeof v === 'object') return Object.keys(v).forEach((k) => w(v[k], [...p, k])); out.push([p, v]); }; w(o, []); return out; };
const known = {};
for (const f of [...have].filter((f) => f.endsWith('.json'))) {
  if (!fs.existsSync(path.join(C, 'reviews-en', f))) continue;
  const en = readJson(path.join(C, 'reviews-en', f)), tr = readJson(path.join(dir, f));
  const m = new Map(leaves(tr).map(([p, v]) => [p.join('.'), v]));
  for (const [p, v] of leaves(en)) { const g = gen(p); if (LABELS.includes(g) && typeof v === 'string') { const t = m.get(p.join('.')); if (t && t !== v) ((known[g + '|' + v] ||= {})[t] = ((known[g + '|' + v] || {})[t] || 0) + 1); } }
}
const pick = (g, v) => { const m = known[g + '|' + v]; if (!m) return null; return Object.entries(m).sort((a, b) => b[1] - a[1])[0][0]; };
const preP = (s) => path.join(UNITS, s + '.pre.json');
for (const slug of SLUGS) {
  const en = readJson(path.join(C, 'reviews-en', slug + '.json'));
  if (ARGS[0] === 'extract') {
    const pre = {}, src = {};
    for (const [p, v] of leaves(en)) {
      if (typeof v !== 'string' || !/\p{L}/u.test(v) || !TR.has(gen(p))) continue;
      const id = p.join('.'); const k = pick(gen(p), v);
      if (k) pre[id] = k; else src[id] = v;
    }
    fs.writeFileSync(unitSrc(slug), JSON.stringify(src, null, 1));
    fs.writeFileSync(preP(slug), JSON.stringify(pre, null, 1));
    console.log(slug, 'to translate', Object.keys(src).length, 'prefilled', Object.keys(pre).length);
  } else if (ARGS[0] === 'assemble') {
    const r = checkUnit(slug); if (!r.ok) { console.log('FAIL', slug, r.probs.slice(0, 5)); continue; }
    const tr = structuredClone(en);
    for (const [id, v] of Object.entries({ ...readJson(preP(slug)), ...readJson(unitOut(slug)) })) { const p = pathOf(id); let o = tr; for (const k of p.slice(0, -1)) o = o[k]; o[p[p.length - 1]] = v; }
    fs.writeFileSync(path.join(dir, slug + '.json'), JSON.stringify(tr, null, 2) + '\n');
    console.log('wrote', slug);
  } else console.log(slug);
}
