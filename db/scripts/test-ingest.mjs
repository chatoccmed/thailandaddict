#!/usr/bin/env node
// Proves ingest.mjs loads what it claims and refuses what it must (VERIFICATION-POLICY §6.4).
// Uses the frozen real Nan cafés (fixtures/real) so results do not move when s1 edits live files.
//   node db/scripts/test-ingest.mjs        exit 0 = every case behaved
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';

const HERE = import.meta.dirname;
const INGEST = path.join(HERE, 'ingest.mjs');
const REAL = path.join(HERE, 'fixtures/real');
const SNAP = JSON.parse(fs.readFileSync(path.join(HERE, 'real-nan-expected.json'), 'utf8'));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ingest-test-'));

function ingest(placesRoot, out, extra = []) {
  let stdout, status = 0;
  try { stdout = execFileSync(process.execPath, [INGEST, '--places-root', placesRoot, '--out', out, '--today', SNAP.today, '--json', ...extra], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); }
  catch (e) { stdout = e.stdout; status = e.status; }
  return { status, stdout };
}

let fail = 0;
const ok = (cond, label, extra = '') => { if (cond) console.log(`  ✔ ${label}`); else { fail++; console.log(`  ✖ ${label} ${extra}`); } };

try {
  console.log('real Nan cafés → SQLite');
  const out = path.join(tmp, 'ok.sqlite');
  const r = ingest(REAL, out);
  ok(r.status === 0, 'ingest exits 0', r.stdout);
  const rep = JSON.parse(r.stdout);
  ok(rep.problems.length === 0, 'self-check: no broken references', JSON.stringify(rep.problems));
  const db = new DatabaseSync(out, { readOnly: true });
  const all = (s, ...p) => db.prepare(s).all(...p);
  const one = (s, ...p) => db.prepare(s).get(...p);
  const ids = Object.keys(SNAP.expected);

  ok(one('SELECT count(*) n FROM places').n === ids.length, `${ids.length} places loaded`);
  const conf = Object.fromEntries(all('SELECT id, confidence FROM places').map((x) => [x.id, x.confidence]));
  ok(ids.every((id) => conf[id] === SNAP.expected[id].confidence), 'page confidence = checker snapshot for every place', JSON.stringify(conf));
  const facts = all('SELECT place_id, field, confidence FROM facts');
  const mism = facts.filter((f) => (SNAP.expected[f.place_id].fieldConfidence[f.field] || 'unknown') !== f.confidence);
  ok(mism.length === 0, 'every fact confidence = checker fieldConfidence', JSON.stringify(mism.slice(0, 3)));

  ok(one("SELECT count(*) n FROM places WHERE lat IS NOT NULL AND id NOT IN (SELECT place_id FROM facts WHERE field='geo' AND json_extract(value,'$.precision') IN ('poi','site'))").n === 0,
    'no place has lat/lng without a poi/site geo fact (MAP-DATA-POLICY)');
  ok(one("SELECT count(*) n FROM facts WHERE method <> 'legacy-unsourced' AND id NOT IN (SELECT fact_id FROM fact_sources)").n === 0, 'every sourced fact links to its sources');
  ok(one("SELECT count(*) n FROM sources WHERE tier = 'E'").n === 0, 'no tier-E (Google) source stored');
  ok(one("SELECT count(*) n FROM sources WHERE id NOT LIKE '%#s%'").n === 0, 'source ids are namespaced <placeId>#sN');

  const er = 'nan-cafe-erabica-coffee';
  ok(one('SELECT count(*) n FROM hours WHERE place_id = ?', er).n === 7, 'Erabica: 7 hours rows (open daily)');
  ok(one('SELECT open_min o, close_min c FROM hours WHERE place_id = ? AND dow = 1', er)?.o === 420, 'Erabica: Monday opens 07:00 = 420 min');
  const price = one("SELECT expires_at e FROM facts WHERE place_id = ? AND field = 'price'", er);
  ok(price && price.e > SNAP.today, 'price re-check date ignores the already-expired 2025 source (date is in the future)', price?.e);
  ok(one("SELECT expires_at e FROM facts WHERE place_id = ? AND field = 'geo'", er).e === null, 'geo has no expiry');

  const th = all('SELECT place_id FROM place_search WHERE place_search MATCH ?', 'กาแฟ').map((x) => x.place_id);
  ok(th.includes(er), 'Thai search "กาแฟ" finds Erabica (trigram, no word spaces)', JSON.stringify(th));
  const en = all('SELECT place_id FROM place_search WHERE place_search MATCH ?', 'Erabica').map((x) => x.place_id);
  ok(en.includes(er), 'English search "Erabica" finds it');
  ok(one("SELECT count(*) n FROM place_i18n WHERE locale IN ('th','en')").n === ids.length * 2, 'th + en names for every place');
  ok(one("SELECT v FROM meta WHERE k = 'data_version'").v.startsWith(SNAP.today), 'meta.data_version starts with the ingest date');
  ok(all("SELECT name FROM sqlite_master WHERE type = 'table'").every((t) => !/^(users|accounts|trips|saved)/.test(t.name)), 'no ta_user table inside ta_content');
  db.close();

  console.log('list titles + card photos (a small content tree)');
  { const croot = path.join(tmp, 'content');
    fs.mkdirSync(path.join(croot, 'articles'), { recursive: true }); fs.mkdirSync(path.join(croot, 'articles-zh'), { recursive: true });
    const card = { rank: 1, name: 'เอราบิก้า', placeId: er, libImg: '/images/t/a.jpg', libCredit: 'ภาพโดย A / Wikimedia Commons (CC BY-SA 4.0)', libCreditHref: 'https://commons.wikimedia.org/wiki/File:A.jpg',
      gallery: [{ src: '/images/t/b.jpg' }, { src: '/images/t/c.jpg', credit: 'ภาพโดย C / Wikimedia Commons (CC0 1.0)' }] };
    fs.writeFileSync(path.join(croot, 'articles', 'top10-test-cafes-nan.json'), JSON.stringify({ h1: '9 คาเฟ่<br>ใน <span class="hi">น่าน</span> &amp; รอบเมือง', blocks: [card] }));
    fs.writeFileSync(path.join(croot, 'articles-zh', 'top10-test-cafes-nan.json'), JSON.stringify({ h1: '<span class="hi">楠府</span>9家<br>热门咖啡馆' }));
    const o4 = path.join(tmp, 'lists.sqlite');
    const r4 = ingest(REAL, o4, ['--content-root', croot]);
    ok(r4.status === 0, 'ingest with a test list exits 0', r4.stdout);
    const d4 = new DatabaseSync(o4, { readOnly: true });
    const title = (l) => d4.prepare("SELECT title FROM list_i18n WHERE list_id = 'top10-test-cafes-nan' AND locale = ?").get(l)?.title;
    ok(title('th') === '9 คาเฟ่ ใน น่าน & รอบเมือง', 'TH title: markup stripped, <br> → space, &amp; → &', JSON.stringify(title('th')));
    ok(title('zh') === '楠府9家热门咖啡馆', 'ZH title: <br> leaves no space between Chinese characters', JSON.stringify(title('zh')));
    const imgs = d4.prepare('SELECT src, license, credit_href h FROM place_images WHERE place_id = ? ORDER BY pos').all(er);
    ok(imgs.length === 2 && imgs[0].src === '/images/t/a.jpg' && imgs[0].license === 'CC BY-SA 4.0' && imgs[0].h, 'credited card photo loaded with its licence + link', JSON.stringify(imgs));
    ok(!imgs.some((i) => i.src === '/images/t/b.jpg'), 'uncredited gallery photo is not loaded');
    ok(JSON.parse(r4.stdout).warnings.some((w) => w.includes('/images/t/b.jpg') && w.includes('no credit')), '…and is reported as a warning');
    ok(imgs[1]?.license === 'CC0 1.0', 'licence read from the end of the credit (CC0 1.0)', JSON.stringify(imgs[1]));
    ok(d4.prepare('SELECT hero_img h FROM places WHERE id = ?').get(er).h === '/images/t/a.jpg', 'places.hero_img = first credited image');
    ok(d4.prepare('SELECT count(*) n FROM places WHERE hero_img IS NOT NULL AND id <> ?').get(er).n === 0, 'places with no credited image have no hero_img');
    d4.close(); }

  console.log('partners seed (db/seed/partners.json shape)');
  { const seed = path.join(tmp, 'seed'); fs.mkdirSync(seed);
    const P = (o) => ({ id: 'klook', name: 'Klook', kind: 'activity', link_mode: 'stamp', status: 'live', app_use: 'unknown', terms_url: null, terms_checked_at: null, disclosure_key: 'aff.generic', ...o });
    const put = (rows, extra = {}) => fs.writeFileSync(path.join(seed, 'partners.json'), JSON.stringify({ _what: 'notes are skipped', ...extra, partners: rows }));
    put([P(), P({ id: 'safetywing', name: 'SafetyWing', kind: 'insurance', link_mode: 'none', status: 'held' })]);
    const o5 = path.join(tmp, 'p.sqlite');
    const r5 = ingest(REAL, o5, ['--seed-root', seed]);
    ok(r5.status === 0 && JSON.parse(r5.stdout).stats.partners === 2, 'partners array loaded; "_" note keys ignored', r5.stdout.slice(0, 300));
    put([P({ id: 'x', name: 'X', kind: 'insurance', link_mode: 'none', status: 'live' })]);
    const o6 = path.join(tmp, 'p2.sqlite');
    ok(ingest(REAL, o6, ['--seed-root', seed]).status === 1 && !fs.existsSync(o6), 'an insurance partner marked live → exit 1, nothing written (R9)');
    put([P({ commission: 5 })]);
    const o7 = path.join(tmp, 'p3.sqlite');
    ok(ingest(REAL, o7, ['--seed-root', seed]).status === 1 && !fs.existsSync(o7), 'an unknown key (e.g. commission) in a partner row → exit 1, nothing written'); }

  console.log('must fail');
  { const bad = path.join(tmp, 'bad'); fs.mkdirSync(path.join(bad, 'nan'), { recursive: true });
    const p = JSON.parse(fs.readFileSync(path.join(REAL, 'nan', `${er}.json`), 'utf8'));
    p.geo.precision = 'road';
    fs.writeFileSync(path.join(bad, 'nan', `${er}.json`), JSON.stringify(p));
    const o2 = path.join(tmp, 'bad.sqlite');
    const r2 = ingest(bad, o2);
    ok(r2.status === 1, 'checker error (road-level pin) → exit 1');
    ok(!fs.existsSync(o2), 'nothing written when the checker fails'); }
  { const r3 = ingest(REAL, path.join(tmp, 'x.sqlite'), ['--province', 'nowhere']);
    ok(r3.status === 2, 'unknown province folder → exit 2 (bad usage)'); }
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }

console.log(fail ? `\n${fail} case(s) FAILED` : '\nall cases behaved');
process.exit(fail ? 1 : 0);
