// Upload new/changed site images to R2 via the Cloudflare REST API (api.cloudflare.com).
// (The S3 endpoint *.r2.cloudflarestorage.com has been blocked by ISP SNI filtering; the REST API is not.)
//
// TARGET (since 2026-12-03): bucket `thailandaddict-images` on account chatoccmed, served at
// https://img.thailandaddict.com. The old bucket on chatmaliwan is kept only as a backup — this script
// refuses to write there, and it ignores R2_ACCOUNT_ID in ~/.r2-creds (old docs set that to chatmaliwan).
// Before writing anything it asks Cloudflare which custom domain the target bucket serves and stops
// unless it is img.thailandaddict.com, so an upload cannot silently land in a bucket the site doesn't read.
//
// AUTH (first one found; never printed):
//   1. R2_API_TOKEN in the environment or in ~/.r2-creds (Account · Workers R2 Storage · Edit, chatoccmed)
//   2. the `wrangler login` OAuth token (refreshed with `wrangler whoami` when near expiry or on 401)
//   CLOUDFLARE_API_TOKEN is deliberately NOT used: on the Mac it belongs to a different account.
//
// WHAT IT UPLOADS: every file under astro/public/images (or only the paths you pass) whose key is missing
// from the bucket or whose size/MD5 differs from the bucket's copy. The bucket listing is the record of
// what is done, so re-running is safe and resumes (the old ~/.r2-uploaded.txt list is no longer used —
// it made uploads to a new bucket silently skip everything).
// Works with the sparse checkout: hotel/food images are not checked out, so new ones are simply the only
// files there; checked-out files that already match the bucket are skipped.
//
// Run:  node _internal/upload-r2-api.mjs --dry-run                 # show what would upload; writes nothing
//       node _internal/upload-r2-api.mjs                           # upload everything missing/changed
//       node _internal/upload-r2-api.mjs images/hotels/foo-1.jpg astro/public/images/food/bkk   # only these
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { execSync } from 'node:child_process';

const ACC_NEW = '2dd73a8e73f3df114fe87b1c159a2bfd';   // chatoccmed (also in wrangler.jsonc)
const ACC_OLD = '46cdce4b7061ce5424b187cf9353ba92';   // chatmaliwan — backup only, never write
const BUCKET = 'thailandaddict-images';
const PUBLIC_HOST = 'img.thailandaddict.com';

const ROOT = path.resolve(import.meta.dirname, '..');
const SRC = path.join(ROOT, 'astro/public/images');
const DRY = process.argv.includes('--dry-run');
const args = process.argv.slice(2).filter(a => !a.startsWith('--'));

const credPath = path.join(os.homedir(), '.r2-creds');
const cred = fs.existsSync(credPath) ? Object.fromEntries(fs.readFileSync(credPath, 'utf8').split(/\r?\n/)
  .filter(l => l.includes('=')).map(l => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; })) : {};
const clean = v => String(v || '').replace(/^[<"'\s]+|[>"'\s]+$/g, '');

const ACC = clean(process.env.R2_ACCOUNT_ID) || ACC_NEW;
if (ACC === ACC_OLD) { console.error('✗ R2_ACCOUNT_ID points at the old chatmaliwan account. Images now live on chatoccmed; unset it.'); process.exit(1); }
if (clean(cred.R2_ACCOUNT_ID) && clean(cred.R2_ACCOUNT_ID) !== ACC) console.warn(`  (ignoring R2_ACCOUNT_ID in ~/.r2-creds — uploading to ${ACC})`);

// ---- token ----
const STATIC_TOKEN = clean(process.env.R2_API_TOKEN || cred.R2_API_TOKEN);
const wranglerToml = [path.join(os.homedir(), '.wrangler/config/default.toml'),
  path.join(os.homedir(), 'Library/Preferences/.wrangler/config/default.toml'),
  path.join(process.env.APPDATA || '', 'xdg.config/.wrangler/config/default.toml')].find(p => fs.existsSync(p));
function readOauth() {
  if (!wranglerToml) return null;
  const t = fs.readFileSync(wranglerToml, 'utf8');
  const tok = (t.match(/^oauth_token\s*=\s*"([^"]+)"/m) || [])[1];
  const exp = Date.parse((t.match(/^expiration_time\s*=\s*"([^"]+)"/m) || [])[1] || '');
  return tok ? { tok, exp } : null;
}
function refreshOauth() {
  const env = { ...process.env }; delete env.CLOUDFLARE_API_TOKEN; env.CLOUDFLARE_ACCOUNT_ID = ACC_NEW;
  execSync('npx wrangler whoami', { cwd: ROOT, env, stdio: 'ignore' });
}
let oauth = STATIC_TOKEN ? null : readOauth();
if (!STATIC_TOKEN && !oauth) { console.error('✗ No token: set R2_API_TOKEN (env or ~/.r2-creds) or run `env -u CLOUDFLARE_API_TOKEN npx wrangler login`.'); process.exit(1); }
async function token(force) {
  if (STATIC_TOKEN) return STATIC_TOKEN;
  if (force || !(oauth.exp - Date.now() > 5 * 60e3)) { refreshOauth(); oauth = readOauth(); }
  return oauth.tok;
}
const API = `https://api.cloudflare.com/client/v4/accounts/${ACC}/r2/buckets/${BUCKET}`;
async function api(p, opts = {}) {
  for (let i = 0; i < 2; i++) {
    const res = await fetch(API + p, { ...opts, headers: { ...(opts.headers || {}), Authorization: `Bearer ${await token(i > 0)}` } });
    if (res.status === 401 && !STATIC_TOKEN && i === 0) continue;
    return res;
  }
}

// ---- 1. the bucket must be the one img.thailandaddict.com serves ----
{
  const j = await (await api('/domains/custom')).json();
  if (!j.success) { console.error('✗ cannot read the bucket\'s custom domains:', JSON.stringify(j.errors)); process.exit(1); }
  const d = (j.result?.domains || []).find(x => x.domain === PUBLIC_HOST);
  if (!d || d.enabled === false) { console.error(`✗ ${ACC}/${BUCKET} does not serve ${PUBLIC_HOST} — refusing to upload.`); process.exit(1); }
  console.log(`✓ target ${BUCKET} on ${ACC === ACC_NEW ? 'chatoccmed' : ACC} serves https://${PUBLIC_HOST}`);
}

// ---- 2. local files ----
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => { const p = path.join(d, e.name); return e.isDirectory() ? walk(p) : [p]; });
function toAbs(a) {
  const rel = a.replace(/^\.?\/?/, '').replace(/^astro\/public\//, '').replace(/^images\//, '');
  return path.isAbsolute(a) ? a : path.join(SRC, rel);
}
const roots = args.length ? args.map(toAbs) : [SRC];
const files = [];
for (const r of roots) {
  if (!fs.existsSync(r)) { console.error(`✗ not found: ${r}`); process.exit(1); }
  if (!path.resolve(r).startsWith(SRC)) { console.error(`✗ not under astro/public/images: ${r}`); process.exit(1); }
  files.push(...(fs.statSync(r).isDirectory() ? walk(r) : [r]));
}
// Only directories excluded from the static bundle are served from R2 (astro/public/.assetsignore).
// Everything else under images/ (e.g. _cards/, the generated card thumbnails) ships with the deploy itself.
const R2_DIRS = fs.readFileSync(path.join(ROOT, 'astro/public/.assetsignore'), 'utf8').split(/\r?\n/)
  .map(l => l.trim()).filter(l => /^images\/.+\/$/.test(l));
const all = [...new Set(files)].filter(f => !path.basename(f).startsWith('.'))
  .map(f => ({ f, key: 'images/' + path.relative(SRC, f).split(path.sep).join('/'), size: fs.statSync(f).size }));
const local = all.filter(it => R2_DIRS.some(d => it.key.startsWith(d)));
if (all.length > local.length) console.log(`  (skipping ${all.length - local.length} files outside ${R2_DIRS.join(' ')} — those are bundled with the deploy, not served from R2)`);

// ---- 3. bucket listing = record of what is already there ----
async function listing() {
  const m = new Map(); let cursor = '';
  for (;;) {
    const res = await api(`/objects?per_page=1000${cursor ? '&cursor=' + encodeURIComponent(cursor) : ''}`);
    const j = await res.json();
    if (!j.success) { console.error('✗ list failed:', res.status, JSON.stringify(j.errors)); process.exit(1); }
    for (const o of j.result) m.set(o.key, o);
    cursor = j.result_info?.cursor; if (!j.result_info?.is_truncated || !cursor) return m;
  }
}
const md5 = f => crypto.createHash('md5').update(fs.readFileSync(f)).digest('hex');
const remote = await listing();
const same = (it, o) => o && o.size === it.size && String(o.etag).replace(/"/g, '') === md5(it.f);
const queue = local.filter(it => !same(it, remote.get(it.key)));
const isNew = new Set(queue.filter(it => !remote.has(it.key)).map(it => it.key));
console.log(`${local.length} local files · ${remote.size} in bucket · ${queue.length} to upload (${isNew.size} new, ${queue.length - isNew.size} changed)`);
if (DRY) { for (const it of queue.slice(0, 200)) console.log(`  ${isNew.has(it.key) ? 'new    ' : 'changed'} ${it.key}`); if (queue.length > 200) console.log(`  … and ${queue.length - 200} more`); console.log('\ndry run — nothing written'); process.exit(0); }
if (!queue.length) { console.log('✓ nothing to do'); process.exit(0); }

// ---- 4. upload ----
const CT = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.avif': 'image/avif' };
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ok = 0, fail = 0, processed = 0, rl = 0;
const todo = [...queue];
async function put(item) {
  const p = '/objects/' + item.key.split('/').map(encodeURIComponent).join('/');
  const body = fs.readFileSync(item.f);
  const ct = CT[path.extname(item.f).toLowerCase()] || 'application/octet-stream';
  for (let attempt = 0; attempt < 7; attempt++) {
    try {
      const res = await api(p, { method: 'PUT', headers: { 'Content-Type': ct }, body });
      if (res.ok) return true;
      if (res.status === 429 || res.status >= 500) {
        rl++;
        const ra = parseInt(res.headers.get('retry-after') || '0', 10);
        await sleep(Math.max(ra * 1000, Math.min(30000, 1000 * 2 ** attempt)));
        continue;
      }
      if (fail < 8) console.error(`  ✗ ${item.key}: ${res.status} ${(await res.text()).slice(0, 120)}`);
      return false;
    } catch { await sleep(Math.min(20000, 1000 * 2 ** attempt)); }
  }
  return false;
}
async function worker() {
  for (let item; (item = todo.pop());) {
    (await put(item)) ? ok++ : fail++;
    if (++processed % 100 === 0 || !todo.length) console.log(`  ${processed}/${queue.length} · ok ${ok} · fail ${fail} · throttled ${rl}`);
  }
}
await Promise.all(Array.from({ length: 6 }, worker));

// ---- 5. verify: bucket copy matches local, and new keys are served publicly ----
const after = await listing();
const bad = queue.filter(it => !same(it, after.get(it.key)));
let pubBad = 0;
for (const it of queue.filter(it => isNew.has(it.key)).slice(0, 50)) {
  const r = await fetch(`https://${PUBLIC_HOST}/${it.key}`, { method: 'HEAD' });
  if (r.status !== 200 || Number(r.headers.get('content-length') || it.size) !== it.size) { pubBad++; if (pubBad <= 5) console.error(`  ✗ public ${r.status} ${it.key}`); }
}
console.log(`\n${bad.length || pubBad ? '⚠️' : '✓'} uploaded ${ok}/${queue.length} · bucket mismatches ${bad.length} · public check failures ${pubBad} (throttled ${rl}×)`);
if (bad.length || pubBad) { for (const it of bad.slice(0, 10)) console.error('  mismatch', it.key); console.log('re-run to retry (it re-compares against the bucket)'); process.exit(1); }
