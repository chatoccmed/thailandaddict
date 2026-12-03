/* =============================================================================
   changed-since.mjs — content files changed since a base commit, with "before"

   live-verify-eat.mjs listed changed files with a bare `git diff --name-only
   <base>` and then read both sides. That list also holds files DELETED since the
   base (pages merged into others — e.g. the 82 <city>-getting-around pages folded
   in 992f513b), so readFileSync died on ENOENT; and files ADDED since the base
   (the Nan deep pages), so `git show <base>:<file>` died with "fatal". Both broke
   run-local-checks.sh on 2026-12-03 (build b90e3606) while the site was fine.

   This asks git for the status letter instead of guessing from errors:
     D  deleted since base  → skipped (gone on purpose; its URL 301s)
     A  added since base    → before = {} (so every pin in it counts as new)
     M  modified            → before = the file at <base>
   --no-renames keeps a rename as D + A, which is what the checks want (the old
   slug is gone, the new one is new).

   Usage (from a script that has chdir'd to the repo root):
     import { changedSince } from './changed-since.mjs';
     for (const { file, before, after } of changedSince(BASE, 'astro/src/content/articles')) …
   Self-test:  node _internal/audit/changed-since.mjs --selftest
   ========================================================================== */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export function changedSince(base, dir, { cwd = process.cwd() } = {}) {
  const git = args => execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 256 << 20 });
  const re = new RegExp('^' + dir.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '/[^/]+\\.json$');
  const out = [];
  for (const line of git(['diff', '--name-status', '--no-renames', base, '--', dir]).split('\n')) {
    if (!line) continue;
    const [status, file] = line.split('\t');
    if (!re.test(file)) continue;
    if (status === 'D') continue;
    const before = status === 'A' ? {} : JSON.parse(git(['show', `${base}:${file}`]));
    const after = JSON.parse(fs.readFileSync(path.join(cwd, file), 'utf8'));
    out.push({ file, status, before, after });
  }
  return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url) && process.argv.includes('--selftest')) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'changed-since-'));
  const git = args => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', ...args], { cwd: tmp, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const W = (f, o) => { fs.mkdirSync(path.dirname(path.join(tmp, f)), { recursive: true }); fs.writeFileSync(path.join(tmp, f), JSON.stringify(o)); };
  const D = 'astro/src/content/articles';
  const results = [];
  const ok = (name, cond) => { results.push(cond); console.log(`  ${cond ? '✓' : '✗'} ${name}`); };
  try {
    git(['init', '-q']);
    W(`${D}/kept.json`, { blocks: [{ lat: null }] });
    W(`${D}/merged-away.json`, { blocks: [{ lat: 1 }] });
    W(`${D}/renamed-old.json`, { blocks: [] });
    W(`${D}/untouched.json`, { blocks: [] });
    git(['add', '-A']); git(['commit', '-qm', 'base']);
    const base = git(['rev-parse', 'HEAD']).trim();
    W(`${D}/kept.json`, { blocks: [{ lat: 18.7 }] });                // M
    fs.rmSync(path.join(tmp, `${D}/merged-away.json`));               // D
    fs.renameSync(path.join(tmp, `${D}/renamed-old.json`), path.join(tmp, `${D}/renamed-new.json`)); // D + A
    W(`${D}/brand-new.json`, { blocks: [{ lat: 18.8 }] });           // A
    W(`${D}/sub/nested.json`, { blocks: [] });                       // outside the pattern
    git(['add', '-A']); git(['commit', '-qm', 'after']);
    let got, err = null;
    try { got = changedSince(base, D, { cwd: tmp }); } catch (e) { err = e; }
    ok('does not throw on deleted + added files', !err);
    const by = Object.fromEntries((got || []).map(x => [x.file.split('/').pop(), x]));
    ok('deleted file is skipped', !by['merged-away.json']);
    ok('added file comes back with before = {}', by['brand-new.json'] && JSON.stringify(by['brand-new.json'].before) === '{}' && by['brand-new.json'].after.blocks[0].lat === 18.8);
    ok('modified file has the base version as before', by['kept.json'] && by['kept.json'].before.blocks[0].lat === null && by['kept.json'].after.blocks[0].lat === 18.7);
    ok('rename = old skipped, new treated as added', !by['renamed-old.json'] && by['renamed-new.json'] && by['renamed-new.json'].status === 'A');
    ok('unchanged and nested files are not listed', !by['untouched.json'] && !by['nested.json']);
    // the bug this replaces: the old way throws on this exact repo
    let oldThrew = false;
    try {
      for (const f of git(['diff', '--name-only', base, '--', D]).split('\n').filter(f => /\.json$/.test(f))) {
        JSON.parse(execFileSync('git', ['show', `${base}:${f}`], { cwd: tmp, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }));
        JSON.parse(fs.readFileSync(path.join(tmp, f), 'utf8'));
      }
    } catch { oldThrew = true; }
    ok('control: the old name-only loop does throw on this repo', oldThrew);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  const bad = results.filter(x => !x).length;
  console.log(bad ? `changed-since --selftest: ${bad} FAILED` : `changed-since --selftest: ALL ${results.length} PASS`);
  process.exit(bad ? 1 : 0);
}
