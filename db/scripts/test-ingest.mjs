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
