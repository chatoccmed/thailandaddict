#!/usr/bin/env node
// Proves the ta_user DDL (db/schema/0100_user.sql) does what its comments promise under PDPA:
// deleting a user removes every personal row, keeps the place signal of their reports without the link to them,
// and keeps proof of the deletion. Also: consents are append-only, no raw coordinates exist, ta_content files stay apart.
//   node db/scripts/test-user-schema.mjs        exit 0 = every case behaved
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const SCHEMA = path.resolve(import.meta.dirname, '../schema');
const db = new DatabaseSync(':memory:');
db.exec(fs.readFileSync(path.join(SCHEMA, '0100_user.sql'), 'utf8'));
db.exec('PRAGMA foreign_keys = ON');
const run = (sql, ...p) => db.prepare(sql).run(...p);
const n = (sql, ...p) => db.prepare(sql).get(...p).n;
let fail = 0;
const ok = (c, label, extra = '') => { if (c) console.log(`  ✔ ${label}`); else { fail++; console.log(`  ✖ ${label} ${extra}`); } };
const throws = (fn) => { try { fn(); return false; } catch { return true; } };
const T = '2026-12-03T00:00:00Z';
const D1 = 'del_' + 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'; // 26 base32 chars

console.log('one user, everything filled in');
run("INSERT INTO users (id, email, locale, created_at) VALUES ('u1', 'relay@privaterelay.example', 'th', ?)", T);
run("INSERT INTO identities VALUES ('apple', 'sub-1', 'u1', ?)", T);
run("INSERT INTO sessions (id, user_id, refresh_hash, device, created_at, expires_at) VALUES ('s1', 'u1', 'h1', 'ios', ?, '2027-01-01')", T);
run("INSERT INTO provider_tokens VALUES ('u1', 'apple', x'00', 1, ?)", T);
run("INSERT INTO consents (user_id, kind, granted, policy_version, channel, at) VALUES ('u1', 'privacy-notice', 1, '2026-12', 'app-ios', ?)", T);
run("INSERT INTO consents (user_id, kind, granted, policy_version, channel, at) VALUES ('u1', 'marketing-email', 0, '2026-12', 'web', '2026-12-04T00:00:00Z')");
run("INSERT INTO users (id, created_at) VALUES ('u2', ?)", T);
run("INSERT INTO consents (user_id, kind, granted, policy_version, channel, at) VALUES ('u2', 'privacy-notice', 1, '2026-12', 'web', ?)", T);
run("INSERT INTO saved_places (user_id, place_id, updated_at) VALUES ('u1', 'nan-cafe-erabica-coffee', ?)", T);
run("INSERT INTO trips (id, user_id, data, updated_at) VALUES ('t1', 'u1', '{\"days\":[]}', ?)", T);
run("INSERT INTO reports (id, place_id, kind, field, user_id, observed_at, received_at, weight) VALUES ('r1', 'nan-eat-wanda', 'closed', 'status', 'u1', ?, ?, 'low')", T, T);
run("INSERT INTO deletion_requests (id, user_id, channel, requested_at, due_by) VALUES (?, 'u1', 'app-ios', ?, '2026-12-31')", D1, T);
ok(true, 'all rows insert with foreign keys on');

console.log('rules');
ok(throws(() => run("INSERT INTO deletion_requests (id, user_id, channel, requested_at, due_by) VALUES ('del_ABCDEFGHIJKLMNOPQRSTUVWXY1', 'u2', 'web', ?, '2026-12-31')", T)), 'a deletion reference with a non-base32 character is refused');
ok(throws(() => run("INSERT INTO deletion_requests (id, user_id, channel, requested_at, due_by) VALUES ('d2', 'u2', 'web', ?, '2026-12-31')", T)), 'a short / guessable deletion reference is refused');
ok(throws(() => run("INSERT INTO deletion_requests (id, user_id, channel, requested_at, due_by) VALUES ('del_ZZZZZZZZZZZZZZZZZZZZZZZZZZ', 'u1', 'web', ?, '2026-12-31')", T)), 'a second open deletion request for the same user is refused (retry returns the first reference)');
ok(throws(() => run("UPDATE consents SET granted = 0")), 'a consent row cannot be edited (append-only)');
ok(throws(() => run("UPDATE sessions SET revoked_at = ? WHERE id = 's1'", T)), 'a session cannot be revoked without a reason (deletion / logout / security)');
run("UPDATE sessions SET revoked_at = ?, revoked_reason = 'deletion' WHERE id = 's1'", T);
ok(n("SELECT count(*) n FROM sessions WHERE id = 's1' AND revoked_reason = 'deletion'") === 1, "revoked for deletion is recorded (only DELETE /me may still use it, API §6.14)");
ok(throws(() => run("INSERT INTO sessions (id, user_id, refresh_hash, created_at, expires_at) VALUES ('s2', 'u1', 'h1', ?, ?)", T, T)), 'a refresh hash cannot be stored twice');
ok(throws(() => run("INSERT INTO sessions (id, user_id, refresh_hash, device, created_at, expires_at) VALUES ('s3', 'u1', 'h3', 'iPhone15,2', ?, ?)", T, T)), 'device is coarse only (ios/android/web), no model string');
const cols = db.prepare("SELECT name FROM pragma_table_info('reports')").all().map((r) => r.name);
ok(!cols.includes('lat') && !cols.includes('lng'), 'reports has no lat/lng (R4: the device sends proximity only)');
const userCols = db.prepare("SELECT name FROM pragma_table_info('users')").all().map((r) => r.name);
ok(!userCols.some((c) => /name|photo|phone|birth/.test(c)), 'users has no name / photo / phone / birth-date column');

console.log('delete the account');
run("DELETE FROM users WHERE id = 'u1'");
for (const t of ['identities', 'sessions', 'provider_tokens', 'consents', 'saved_places', 'trips']) ok(n(`SELECT count(*) n FROM ${t} WHERE user_id = 'u1'`) === 0, `${t}: gone`);
ok(n("SELECT count(*) n FROM reports WHERE id = 'r1' AND user_id IS NULL") === 1, 'report kept as a place signal, link to the user removed');
ok(n("SELECT count(*) n FROM deletion_requests WHERE id = ? AND user_id IS NULL", D1) === 1, 'deletion request kept as proof, without the user id');

console.log('consent proof after deletion (PDPA §33 para 2 · §78: 3 years)');
const arch = db.prepare('SELECT * FROM consent_archive ORDER BY at').all();
ok(arch.length === 2 && arch.every((a) => a.request_id === D1), "both of u1's consent rows archived, tied only to the deletion reference", JSON.stringify(arch));
ok(arch[0].kind === 'privacy-notice' && arch[0].granted === 1 && arch[1].kind === 'marketing-email' && arch[1].granted === 0, 'what was granted and withdrawn is kept as it was');
const acols = db.prepare("SELECT name FROM pragma_table_info('consent_archive')").all().map((r) => r.name);
ok(!acols.some((c) => /user|email|subject|abuse/.test(c)), 'the archive has no user id / email / provider id column', JSON.stringify(acols));
ok(arch.every((a) => a.purge_after.slice(0, 4) - a.archived_at.slice(0, 4) === 3 && a.purge_after.slice(4) === a.archived_at.slice(4)), 'purge_after = archived_at + exactly 3 years', JSON.stringify(arch[0]));
ok(throws(() => run("UPDATE consent_archive SET granted = 1")), 'an archived row cannot be edited');
ok(n("SELECT count(*) n FROM consents WHERE user_id = 'u2'") === 1, "another user's consents are untouched");
run("DELETE FROM users WHERE id = 'u2'");
ok(n("SELECT count(*) n FROM consent_archive WHERE request_id IS NULL") === 1, 'an account removed without a request is archived with no reference at all');

console.log('kept apart from ta_content');
ok(!fs.readdirSync(SCHEMA).some((f) => /^00\d\d_/.test(f) && /CREATE TABLE (users|sessions|consents|trips)\b/.test(fs.readFileSync(path.join(SCHEMA, f), 'utf8'))), 'no account table in any 00xx (ta_content) file');

console.log(fail ? `\n${fail} case(s) FAILED` : '\nall cases behaved');
process.exit(fail ? 1 : 0);
