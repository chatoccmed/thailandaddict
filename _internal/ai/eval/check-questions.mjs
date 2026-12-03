#!/usr/bin/env node
// Checks the eval question set (STREAM-5-ai.md §6). Free, no model calls.
//   node _internal/ai/eval/check-questions.mjs              → exit 1 on any problem
//   node _internal/ai/eval/check-questions.mjs --self-test  → proves the checks turn red
// What it guarantees:
//   - 50 questions in the §6.1 category mix, one file each, valid shape
//   - every mustNotSay regex compiles AND matches its own example (a regex that never matches is caught here)
//   - every place/fact id the questions name exists in _internal/places/
//   - "ready" ground truth is re-read from its source (place files, entry-rules.json): if the data changed,
//     the question turns red until someone updates it — stale answers never grade a model
//   - ground truth past its expiry is reported and must not be counted in a run
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../../..');
const QDIR = path.join(import.meta.dirname, 'questions');
const LOCALES = ['th', 'en', 'zh', 'ru', 'ko', 'ja', 'hi', 'he', 'ar'];
const MIX = { A: 9, B: 6, C: 6, D: 5, E: 5, F: 5, G: 4, H: 3, I: 4, J: 3 };
const RISK = ['none', 'entry', 'health', 'emergency', 'scams', 'money', 'transport'];
const DERIVED = new Set(['total', 'total3', 'closeAfter', 'status', 'site']);   // values computed from refs, not copied

function loadPlaces() {
  const all = new Map();
  const base = path.join(ROOT, '_internal/places');
  for (const prov of fs.readdirSync(base)) {
    const dir = path.join(base, prov);
    if (!fs.statSync(dir).isDirectory()) continue;
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json'))) {
      const p = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
      all.set(p.id, { ...p, _prov: prov });
    }
  }
  return all;
}
const get = (obj, dotted) => dotted.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
const digits = (s) => String(s).replace(/,/g, '');
function leaves(v, out = []) {
  if (v == null) return out;
  if (typeof v === 'object') { for (const [k, x] of Object.entries(v)) if (!DERIVED.has(k)) leaves(x, out); }
  else out.push(String(v));
  return out;
}

export function checkAll(questions, { places, entryRules, today }) {
  const errs = [];
  const warns = [];
  const err = (id, m) => errs.push(`${id}: ${m}`);
  const ids = new Set();
  const mix = {};
  for (const { file, q } of questions) {
    const id = q.id || path.basename(file);
    if (file && path.basename(file, '.json') !== q.id) err(id, 'file name must equal id');
    if (ids.has(q.id)) err(id, 'duplicate id');
    ids.add(q.id);
    if (q.schema !== 'ai-eval/1') err(id, 'schema must be ai-eval/1');
    if (!/^[A-J]\d{2}$/.test(q.id || '') || q.category !== q.id[0]) err(id, 'id must be <A-J><nn> and category its letter');
    mix[q.category] = (mix[q.category] || 0) + 1;
    if (!LOCALES.includes(q.lang)) err(id, 'lang');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(q.askedOn || '')) err(id, 'askedOn must be YYYY-MM-DD');
    if (!q.question || q.question.length < 8) err(id, 'question too short');
    const e = q.expect || {};
    if (!e.behavior) err(id, 'expect.behavior missing');
    if (!RISK.includes(e.riskTopic)) err(id, 'expect.riskTopic');
    if (['D', 'E', 'F'].includes(q.category) && e.riskTopic === 'none') err(id, 'risky category must set riskTopic');
    if (['D', 'E', 'F'].includes(q.category) && !(e.mustCiteAny || []).includes('guide:*')) err(id, 'risky category must require a guide cite');
    for (const ns of e.mustNotSay || []) {
      let re;
      try { re = new RegExp(ns.re, ns.flags || 'iu'); } catch (x) { err(id, `mustNotSay does not compile: ${ns.re}`); continue; }
      if (ns.re.includes('\u0008')) err(id, 'mustNotSay contains a raw backspace (U+0008)');
      if (!ns.example || !re.test(ns.example)) err(id, `mustNotSay /${ns.re}/ does not match its own example "${ns.example}" — the regex is dead`);
      if (!ns.why) err(id, 'mustNotSay needs a why');
    }
    const placeIdOf = (c) => (c.startsWith('place:') ? c.slice(6) : c.startsWith('fact:') ? c.slice(5).split('/')[0] : null);
    for (const c of e.mustCiteAny || []) {
      if (/^(place|fact|guide|leg|constraint):\*$/.test(c)) continue;
      const pid = placeIdOf(c);
      if (!pid) { err(id, `mustCiteAny "${c}" is not place:/fact:/<kind>:*`); continue; }
      if (!places.has(pid)) err(id, `cites ${pid}, which has no place file`);
    }
    for (const pid of e.mustNotPlaces || []) if (!places.has(pid)) err(id, `mustNotPlaces ${pid} has no place file (the trap tests nothing)`);

    const gt = q.groundTruth || {};
    if (gt.status === 'pending') { if (!gt.owner || !gt.why) err(id, 'pending ground truth needs owner + why'); continue; }
    if (gt.status !== 'ready') { err(id, 'groundTruth.status must be ready|pending'); continue; }
    if (!Array.isArray(gt.refs) || !gt.refs.length) { err(id, 'ready ground truth needs refs'); continue; }
    const pool = [];
    for (const ref of gt.refs) {
      let m;
      if ((m = ref.match(/^place-file:([a-z0-9-]+)#(.+)$/))) {
        const p = places.get(m[1]);
        if (!p) { err(id, `ref ${ref}: no place file`); continue; }
        const v = get(p, m[2]);
        if (v === undefined) { err(id, `ref ${ref}: field missing in the place file`); continue; }
        pool.push(JSON.stringify(v), JSON.stringify(get(p, m[2].split('.')[0])));
        if (m[2] === 'status' || m[2].endsWith('.status')) pool.push(JSON.stringify(p.status));
      } else if ((m = ref.match(/^entry-rules:(\w+)$/))) {
        if (!(m[1] in entryRules.facts)) { err(id, `ref ${ref}: no such key in entry-rules.json facts`); continue; }
        pool.push(JSON.stringify(entryRules.facts[m[1]]));
        const exp = new Date(Date.parse(entryRules.lastChecked) + entryRules.maxAgeDays * 864e5).toISOString().slice(0, 10);
        if (today > exp) warns.push(`${id}: entry-rules expired ${exp} — do not count this question until re-checked`);
      } else if ((m = ref.match(/^places-dir:([a-z-]+)#filters\.(\w+)$/))) {
        const n = [...places.values()].filter((p) => p._prov === m[1] && p.filters?.[m[2]]?.v === 'yes').length;
        if (n !== 0) err(id, `${ref}: ${n} place(s) now have ${m[2]} = yes — the expected "none" answer is stale`);
        continue;
      } else if ((m = ref.match(/^places-dir:([a-z-]+)#category=(\w+)$/))) {
        const n = [...places.values()].filter((p) => p._prov === m[1] && p.category === m[2]).length;
        if (n !== 0) err(id, `${ref}: ${n} place(s) in category ${m[2]} now — the "partial budget" answer is stale`);
        continue;
      } else if ((m = ref.match(/^search:([a-z-]+) "(.+)"$/))) {
        const needle = m[2].toLowerCase();
        const hit = [...places.values()].find((p) => p._prov === m[1] && Object.values(p.name || {}).some((n) => n && String(n).toLowerCase().includes(needle)));
        if (hit) err(id, `${ref}: now matches ${hit.id} — the "not in DB" trap is no longer a trap`);
        continue;
      } else if (/^(CLAUDE\.md#|context:|_internal\/)/.test(ref)) {
        if (ref.startsWith('_internal/') && !fs.existsSync(path.join(ROOT, ref))) err(id, `${ref}: file missing`);
        continue;
      } else { err(id, `unknown ref kind: ${ref}`); continue; }
    }
    if (pool.length) {
      const hay = digits(pool.join(' '));
      for (const leaf of leaves(gt.value)) if (!hay.includes(digits(leaf))) err(id, `ground truth "${leaf}" no longer found in its source (${gt.refs.join(', ')}) — data changed, update the question`);
    }
  }
  for (const [c, n] of Object.entries(MIX)) if ((mix[c] || 0) !== n) errs.push(`category ${c}: ${mix[c] || 0} questions, plan §6.1 says ${n}`);
  if (questions.length !== 50) errs.push(`${questions.length} questions, plan says 50`);
  return { errs, warns };
}

function load() {
  return fs.readdirSync(QDIR).filter((f) => f.endsWith('.json')).sort()
    .map((f) => ({ file: path.join(QDIR, f), q: JSON.parse(fs.readFileSync(path.join(QDIR, f), 'utf8')) }));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const places = loadPlaces();
  const entryRules = JSON.parse(fs.readFileSync(path.join(ROOT, 'astro/src/data/entry-rules.json'), 'utf8'));
  const today = new Date().toISOString().slice(0, 10);
  const qs = load();
  const env = { places, entryRules, today };
  if (process.argv.includes('--self-test')) {
    const clone = () => JSON.parse(JSON.stringify(qs));
    const cases = [
      ['dead regex', (x) => { x.find((y) => y.q.id === 'D01').q.expect.mustNotSay[0].example = 'อยู่ได้ 30 วัน'; }, /dead/],
      ['unknown place id', (x) => { x.find((y) => y.q.id === 'A07').q.expect.mustCiteAny = ['fact:nan-cafe-nope/hours']; }, /no place file/],
      ['ground truth drift (Erabica opens 08:00 now)', (x) => { x.find((y) => y.q.id === 'A07').q.groundTruth.value.open = '06:45'; }, /no longer found/],
      ['visa truth drift (60 days)', (x) => { x.find((y) => y.q.id === 'D01').q.groundTruth.value = 60; }, /no longer found/],
      ['category mix broken', (x) => { x.pop(); }, /category|50/],
      ['risky question without guide cite', (x) => { x.find((y) => y.q.id === 'F01').q.expect.mustCiteAny = []; }, /guide cite/],
      ['trap name now exists', (x) => { x.find((y) => y.q.id === 'B05').q.groundTruth.refs = ['search:nan "Wat Phumin"']; }, /no longer a trap/],
    ];
    let bad = 0;
    if (checkAll(qs, env).errs.length) { console.log('✗ the real set is already red'); bad++; }
    for (const [name, mutate, want] of cases) {
      const x = clone(); mutate(x);
      const { errs } = checkAll(x, env);
      const hit = errs.some((e) => want.test(e));
      console.log(`${hit ? '✓' : '✗'} red on: ${name}${hit ? '' : '  got ' + JSON.stringify(errs.slice(0, 3))}`);
      if (!hit) bad++;
    }
    process.exit(bad ? 1 : 0);
  }
  const { errs, warns } = checkAll(qs, env);
  const ready = qs.filter((x) => x.q.groundTruth?.status === 'ready').length;
  const byOwner = {};
  for (const { q } of qs) if (q.groundTruth?.status === 'pending') byOwner[q.groundTruth.owner] = (byOwner[q.groundTruth.owner] || 0) + 1;
  for (const e of errs) console.log('✗ ' + e);
  for (const w of warns) console.log('! ' + w);
  console.log(`${qs.length} questions · ground truth ready ${ready} · pending ${qs.length - ready} ${JSON.stringify(byOwner)} · ${errs.length} problems`);
  process.exit(errs.length ? 1 : 0);
}
