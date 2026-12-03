-- thailandaddict · D1 schema ta_user — DRAFT (design only · not applied anywhere · NOT LIVE before the owner
-- approves the privacy notice under PDPA). Owner: Stream 2 (DDL) · rules: Stream 8 (reports) · Stream 6 (accounts).
-- Spec: db/API-v1.md §6.8 + §6.9 · _internal/streams/STREAM-8-community.md §6.5
--
-- ta_user holds personal data. It is never exported into packs, never joined into ta_content, never used to
-- train or test AI. ingest.mjs loads only db/schema/00xx files, so this file never lands in ta_content.
-- Links run one way: ta_user may hold ta_content ids (place_id, '<placeId>#sN'); ta_content holds nothing from here.
-- Every column with personal data says when it is deleted; a daily cron does it and logs the run.
--
-- This file starts with the report tables (owner 2026-12-04: status reports come first). Accounts, sessions,
-- consents, saved places, trips and deletion requests (s6 §4.4) are added here next (Stream 2 backlog #19).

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
  user_id     TEXT,                            -- NULL = not logged in · SET NULL: account deleted OR queue closed + 90 days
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
