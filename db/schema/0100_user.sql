-- thailandaddict · D1 schema ta_user — DRAFT (design only · not applied anywhere · NOT LIVE before the owner
-- approves the privacy notice under PDPA). Owner: Stream 2 (DDL) · rules: Stream 8 (reports) · Stream 6 (accounts).
-- Spec: db/API-v1.md §6.8 + §6.9 · _internal/streams/STREAM-8-community.md §6.5
--
-- ta_user holds personal data. It is never exported into packs, never joined into ta_content, never used to
-- train or test AI. ingest.mjs loads only db/schema/00xx files, so this file never lands in ta_content.
-- Links run one way: ta_user may hold ta_content ids (place_id, '<placeId>#sN'); ta_content holds nothing from here.
-- Every column with personal data says when it is deleted; a daily cron does it and logs the run.
--
-- Report tables first (owner 2026-12-04: status reports come first), then the MVP account tables s6 asked for
-- (STREAM-6-app.md §4.4): users · identities · sessions · provider_tokens · consents · saved_places · trips ·
-- deletion_requests · deletion_log. v1.1 (trip_members, push_tokens, wallet_items, expenses) comes later.
-- Deleting a user = DELETE FROM users: every personal row cascades away (consents are first copied, unlinked, into
-- consent_archive for 3 years: see the end of this file), reports keep the place signal with
-- user_id set to NULL, and deletion_requests/deletion_log keep only what proves the deletion happened.

PRAGMA foreign_keys = ON;

-- one row per place + field with open reports: what the owner reviews (not one row per report)
CREATE TABLE report_queue (
  id          INTEGER PRIMARY KEY,
  place_id    TEXT NOT NULL,                   -- ta_content places.id (no FK: other database)
  field       TEXT NOT NULL CHECK (field IN ('status','hours','price','geo','other')),
  opened_at   TEXT NOT NULL,
  reports     INTEGER NOT NULL DEFAULT 0,      -- running count, for the owner's summary
  independent INTEGER NOT NULL DEFAULT 0,      -- distinct user_id / abuse_key in the last 7 days
  weight_max  TEXT CHECK (weight_max IN ('high','medium','low')),
  detail      TEXT CHECK (detail IS NULL OR json_valid(detail)),   -- counts per kind, reported values, date range
  closed_at   TEXT,
  outcome     TEXT CHECK (outcome IN ('confirmed-with-source','not-confirmed','hold-unknown','spam')),
  source_ref  TEXT,                            -- '<placeId>#sN' once the aggregate source is in the place file
  closed_by   TEXT                             -- 'owner' (no personal identifiers)
);
-- at most one open row per place + field
CREATE UNIQUE INDEX report_queue_open ON report_queue(place_id, field) WHERE closed_at IS NULL;

CREATE TABLE reports (
  id          TEXT PRIMARY KEY,                -- random (not sequential), returned to the client as reportId
  place_id    TEXT NOT NULL,                   -- ta_content places.id
  kind        TEXT NOT NULL CHECK (kind IN ('open','temporarily-closed','closed','moved','hours-changed','price-changed','other')),
  field       TEXT NOT NULL CHECK (field IN ('status','hours','price','geo','other')),   -- derived from kind
  value       TEXT CHECK (value IS NULL OR json_valid(value)),   -- {hours:{weekly,closedDays}} | {priceLevel}
  note        TEXT CHECK (note IS NULL OR length(note) <= 200),  -- DELETE: queue closed + 90 days
  locale      TEXT,
  client      TEXT CHECK (client IN ('app-ios','app-android','web')),
  user_id     TEXT REFERENCES users(id) ON DELETE SET NULL,   -- NULL = not logged in · SET NULL: account deleted OR queue closed + 90 days
  observed_at TEXT NOT NULL,                   -- when the user tapped, in server time: received_at − (sentAt − observedAt)
                                               -- when the client sends sentAt (device clock may be wrong, R3) · ≤14 days old
  received_at TEXT NOT NULL,
  -- Location (R4, 2026-12-03): the device works out "near the place?" itself from the place pin it already has
  -- and sends only the result. No coordinates of the user are sent or stored.
  in_radius   INTEGER CHECK (in_radius IN (0,1)),                 -- NULL = not shared, or the place has no pin (server sets NULL then)
  distance_m  INTEGER CHECK (distance_m IN (50,200,1000,5000,99999)),   -- distance band from the device · kept
  accuracy_m  INTEGER CHECK (accuracy_m IS NULL OR accuracy_m BETWEEN 0 AND 500),   -- GPS accuracy the device reported · kept
  client_report_id TEXT,                       -- random UUID made on the device when tapped (R2): a retried send returns the
                                               -- first reportId even after a network change · DELETE: ≤30 days (with abuse_key)
  abuse_key   TEXT,                            -- hash(IP + salt rotated every 30 days); app and web alike, no device id (R5) · DELETE: ≤30 days
  weight      TEXT NOT NULL CHECK (weight IN ('high','medium','low')),
  state       TEXT NOT NULL DEFAULT 'new' CHECK (state IN ('new','screened','queued','used','rejected','spam')),
  queue_id    INTEGER REFERENCES report_queue(id),
  outcome     TEXT,                            -- what the reporter may be told (GET /api/v1/reports/:id, R1)
  closed_at   TEXT,
  CHECK (in_radius IS NULL OR distance_m IS NOT NULL),
  CHECK (in_radius IS NOT 1 OR distance_m <= 1000)                -- "near" with a far band is a broken client → 400
);
CREATE INDEX reports_place_field ON reports(place_id, field, observed_at);
CREATE INDEX reports_abuse ON reports(abuse_key, received_at) WHERE abuse_key IS NOT NULL;
CREATE UNIQUE INDEX reports_client_id ON reports(client_report_id) WHERE client_report_id IS NOT NULL;
CREATE INDEX reports_user ON reports(user_id, received_at) WHERE user_id IS NOT NULL;

-- proof that the retention cron ran (no personal data): what was cleared, how many rows, when
CREATE TABLE retention_log (
  id        INTEGER PRIMARY KEY,
  ran_at    TEXT NOT NULL,
  rule      TEXT NOT NULL,                     -- 'reports.note-close+90d' | 'reports.user_id' | 'reports.abuse_key-30d' (+ client_report_id)
  rows      INTEGER NOT NULL
);

-- ───────────────────────── accounts (MVP · s6 §4.4) ─────────────────────────
CREATE TABLE users (
  id          TEXT PRIMARY KEY,                -- random, ours; never the provider's subject
  email       TEXT,                            -- optional; Apple may give a private relay address · DELETE: with the user
  locale      TEXT,
  created_at  TEXT NOT NULL,
  last_seen_at TEXT                            -- day precision is enough (inactive-account policy, if the owner sets one)
  -- no name, no photo, no phone, no birth date: not needed for anything the app does
);
CREATE TABLE identities (                      -- sign in with Apple / Google; one user may link both
  provider    TEXT NOT NULL CHECK (provider IN ('apple','google')),
  subject     TEXT NOT NULL,                   -- the provider's stable user id ('sub')
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at  TEXT NOT NULL,
  PRIMARY KEY (provider, subject)
);
CREATE INDEX identities_user ON identities(user_id);
CREATE TABLE sessions (
  id          TEXT PRIMARY KEY,                -- random
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  refresh_hash TEXT NOT NULL UNIQUE,           -- SHA-256 of the refresh token; the token itself is never stored
  device      TEXT CHECK (device IN ('ios','android','web')),   -- coarse only: no model, no device id
  created_at  TEXT NOT NULL,
  expires_at  TEXT NOT NULL,                   -- DELETE: expired + 7 days (cron)
  revoked_at  TEXT,
  revoked_reason TEXT CHECK (revoked_reason IN ('logout','deletion','security')),   -- 'deletion': only DELETE /me may still use it (API §6.14)
  CHECK ((revoked_at IS NULL) = (revoked_reason IS NULL))
);
CREATE INDEX sessions_user ON sessions(user_id);
CREATE TABLE provider_tokens (                 -- only what account deletion needs: Apple revoke (s6 §5.0 A2, TN3194)
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider    TEXT NOT NULL CHECK (provider IN ('apple')),
  token_enc   BLOB NOT NULL,                   -- refresh token, AES-GCM encrypted; key = Worker secret, never in D1
  key_version INTEGER NOT NULL,                -- so the key can be rotated
  created_at  TEXT NOT NULL,
  PRIMARY KEY (user_id, provider)
);
CREATE TABLE consents (                        -- history, append-only: a change is a new row, never an edit
  id          INTEGER PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind        TEXT NOT NULL,                   -- 'privacy-notice' | 'analytics' | 'marketing-email' | 'push' … (s6 privacy centre)
  granted     INTEGER NOT NULL CHECK (granted IN (0,1)),
  policy_version TEXT NOT NULL,                -- version of the notice the user saw
  channel     TEXT NOT NULL CHECK (channel IN ('app-ios','app-android','web')),
  at          TEXT NOT NULL
);
CREATE INDEX consents_user ON consents(user_id, kind, at);
CREATE TRIGGER consents_no_update BEFORE UPDATE ON consents
  BEGIN SELECT RAISE(ABORT, 'consents are append-only: insert a new row'); END;

-- ───────────────────────── sync: saved places + trips (since + tombstones, last write wins) ─────────────────────────
CREATE TABLE saved_places (
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  place_id    TEXT NOT NULL,                   -- ta_content places.id; moved ids are remapped via place_moves (API §6.4)
  list_name   TEXT NOT NULL DEFAULT '',        -- '' = default list
  updated_at  TEXT NOT NULL,                   -- server time of the last write (sync cursor)
  deleted     INTEGER NOT NULL DEFAULT 0 CHECK (deleted IN (0,1)),   -- tombstone · purged 90 days after deleted [to tune]
  PRIMARY KEY (user_id, place_id, list_name)
);
CREATE INDEX saved_sync ON saved_places(user_id, updated_at);
CREATE TABLE trips (
  id          TEXT PRIMARY KEY,                -- random
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  data        TEXT NOT NULL CHECK (json_valid(data)),   -- trip document; place references are placeIds only
  share_id    TEXT UNIQUE,                     -- set only when the user shares (/t/:id); NULL = private
  updated_at  TEXT NOT NULL,
  deleted     INTEGER NOT NULL DEFAULT 0 CHECK (deleted IN (0,1))      -- tombstone · purged 90 days after deleted [to tune]
);
CREATE INDEX trips_sync ON trips(user_id, updated_at);

-- ───────────────────────── account deletion (app + web) ─────────────────────────
CREATE TABLE deletion_requests (               -- what the user is told: received → done, and by when
  id          TEXT PRIMARY KEY CHECK (length(id) = 30 AND substr(id, 1, 4) = 'del_' AND NOT substr(id, 5) GLOB '*[^A-Z2-7]*'),
                                               -- 'del_' + 26 base32 (130 random bits) · returned ONCE in the DELETE /me response
                                               -- (API §6.14), never emailed: it is the only link to consent_archive
  user_id     TEXT REFERENCES users(id) ON DELETE SET NULL,   -- NULL once the account is gone (the request row stays as proof)
  channel     TEXT NOT NULL CHECK (channel IN ('app-ios','app-android','web')),
  requested_at TEXT NOT NULL,
  due_by      TEXT NOT NULL,                   -- the date promised to the user [days: owner sets in the privacy notice]
  completed_at TEXT,
  apple_revoked INTEGER CHECK (apple_revoked IN (0,1))   -- NULL = no Apple identity · 0 = revoke failed, user told to remove it themselves
);
-- one open request per user: a retry returns the same reference instead of making a second one
CREATE UNIQUE INDEX deletion_requests_open ON deletion_requests(user_id) WHERE completed_at IS NULL AND user_id IS NOT NULL;
CREATE TABLE deletion_log (                    -- no identifiers: proof of what a deletion removed
  request_id  TEXT NOT NULL REFERENCES deletion_requests(id),
  at          TEXT NOT NULL,
  rows        TEXT NOT NULL CHECK (json_valid(rows))   -- {"sessions":2,"saved_places":14,"trips":1,"reports_unlinked":3,"consents_archived":2}
);

-- ───────────────────────── consent proof kept after the account is gone ─────────────────────────
-- Owner 2026-12-03: no lawyer is available, so this is a reasoned default, not legal advice; change it if counsel
-- ever says otherwise. Reasoning, from the PDPA (English translation, pdpathailand.com):
--   §33 para 2: the erasure right does not apply "to the extent that" keeping data is necessary for legal claims
--               or for compliance with the law → we may keep only what proves consent, nothing else.
--   §78: a compensation claim is barred 3 years after the person knows of the damage and who the controller is
--               (long stop 10 years after the act). A user who deletes their account knows who we are, so 3 years.
--   §39(4): the record of processing must state the retention period → it is this column, not a guess in code.
-- So on DELETE FROM users the consent rows are copied here WITHOUT user_id, email or provider ids. The only link
-- back is the deletion request id, a random reference that only the user was shown: if they ever complain, they
-- can give it to us; we cannot look anyone up by it. Rows are purged 3 years after the deletion (daily cron,
-- retention_log rule 'consent_archive-3y').
CREATE TABLE consent_archive (
  id          INTEGER PRIMARY KEY,
  request_id  TEXT REFERENCES deletion_requests(id),   -- NULL if the account was removed without a request
  kind        TEXT NOT NULL,
  granted     INTEGER NOT NULL CHECK (granted IN (0,1)),
  policy_version TEXT NOT NULL,
  channel     TEXT NOT NULL,
  at          TEXT NOT NULL,                   -- when the user gave or withdrew it (copied as is)
  archived_at TEXT NOT NULL,
  purge_after TEXT NOT NULL                    -- archived_at + 3 years · DELETE: on this day (cron)
);
CREATE INDEX consent_archive_purge ON consent_archive(purge_after);
CREATE TRIGGER consent_archive_no_update BEFORE UPDATE ON consent_archive
  BEGIN SELECT RAISE(ABORT, 'consent_archive is append-only'); END;
-- BEFORE DELETE runs before the ON DELETE CASCADE removes the consents rows
CREATE TRIGGER users_archive_consents BEFORE DELETE ON users
BEGIN
  INSERT INTO consent_archive (request_id, kind, granted, policy_version, channel, at, archived_at, purge_after)
  SELECT (SELECT id FROM deletion_requests WHERE user_id = OLD.id ORDER BY requested_at DESC LIMIT 1),
         kind, granted, policy_version, channel, at,
         strftime('%Y-%m-%dT%H:%M:%SZ', 'now'), strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '+3 years')
  FROM consents WHERE user_id = OLD.id ORDER BY at, id;
END;
