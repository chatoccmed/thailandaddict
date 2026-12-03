-- thailandaddict · D1 schema v1 — DRAFT (design only · not applied anywhere)
-- Owner: Stream 2 (data). Spec: _internal/streams/PLACE-SCHEMA-v1.md · db/API-v1.md
--
-- Two databases, on purpose:
--   ta_content  (this file)  public, read-mostly, rebuilt from the repo by ingest; safe to export
--                            into per-province offline packs for the app.
--   ta_user     (0100_user.sql, later, Stream 6)  accounts, saved places, trips, wallet — personal
--                            data under PDPA. Never exported, never joined into packs, never used
--                            to train or test AI.
-- Splitting them means a content re-ingest can never touch user data, and a pack can never leak it.
--
-- Conventions: ids are TEXT (stable slugs from content, see PLACE-SCHEMA §2). Dates are ISO
-- 'YYYY-MM-DD' TEXT, timestamps ISO-8601 TEXT UTC. JSON columns are TEXT checked with json_valid().
-- Every fact is a row with its sources; a value with no source is stored with confidence 'unknown'
-- and method 'legacy-unsourced' and is never shown as verified.

PRAGMA foreign_keys = ON;

-- ───────────────────────── reference ─────────────────────────
CREATE TABLE provinces (
  slug         TEXT PRIMARY KEY,               -- 'nan', 'chiang-mai', also hubs like 'pai', 'koh-tao'
  kind         TEXT NOT NULL CHECK (kind IN ('province','city','island','area')),
  parent_slug  TEXT REFERENCES provinces(slug), -- 'pai' -> 'mae-hong-son'
  region       TEXT,                           -- north | northeast | central | east | west | south
  lat          REAL, lng REAL                  -- town centre: for distance only, never a place pin
);

CREATE TABLE i18n_names (                      -- translatable labels for provinces / categories
  entity      TEXT NOT NULL,                   -- 'province' | 'category' | 'subcategory'
  key         TEXT NOT NULL,
  locale      TEXT NOT NULL,                   -- th en zh ru ko ja hi he ar
  name        TEXT NOT NULL,
  PRIMARY KEY (entity, key, locale)
);

-- ───────────────────────── places ─────────────────────────
CREATE TABLE places (
  id            TEXT PRIMARY KEY,              -- 'nan-eat-…' · 'stay-<review slug>'
  category      TEXT NOT NULL CHECK (category IN ('eat','cafe','see','shop','stay','kids')),
  subcategory   TEXT,
  province      TEXT NOT NULL REFERENCES provinces(slug),
  status        TEXT NOT NULL DEFAULT 'unknown'
                CHECK (status IN ('open','temporarily-closed','closed','unknown')),
  -- denormalised from facts for fast list/filter queries; facts table is the truth
  lat           REAL, lng REAL,                -- only precision 'poi' or 'site' is copied here
  price_level   INTEGER CHECK (price_level BETWEEN 1 AND 4),
  f_halal       TEXT NOT NULL DEFAULT 'unknown' CHECK (f_halal IN ('yes','no','unknown')),
  f_vegetarian  TEXT NOT NULL DEFAULT 'unknown' CHECK (f_vegetarian IN ('yes','no','unknown')),
  f_kids        TEXT NOT NULL DEFAULT 'unknown' CHECK (f_kids IN ('yes','no','unknown')),
  f_accessible  TEXT NOT NULL DEFAULT 'unknown' CHECK (f_accessible IN ('yes','no','unknown')),
  f_vegan       TEXT NOT NULL DEFAULT 'unknown' CHECK (f_vegan IN ('yes','no','unknown')),
  f_pets        TEXT NOT NULL DEFAULT 'unknown' CHECK (f_pets IN ('yes','no','unknown')),
  tags          TEXT CHECK (tags IS NULL OR json_valid(tags)),   -- PLACE-TAGS-SPEC vocab, JSON array
  confidence    TEXT NOT NULL DEFAULT 'unknown' CHECK (confidence IN ('high','medium','low','unknown')),
  source_count  INTEGER NOT NULL DEFAULT 0,    -- independent publishers (for the "verified from N" badge)
  verified_at   TEXT,
  hero_img      TEXT,                          -- R2 path; credit in place_images
  content_ref   TEXT,                          -- repo path of the place file (_internal/places/<prov>/<id>.json) or legacy page
  schema_ver    TEXT NOT NULL DEFAULT 'place/1',
  updated_at    TEXT NOT NULL
);
CREATE INDEX places_prov_cat ON places(province, category);
CREATE INDEX places_geo      ON places(lat, lng) WHERE lat IS NOT NULL;
CREATE INDEX places_status   ON places(status);

CREATE TABLE place_i18n (                      -- one row per place × locale that exists
  place_id    TEXT NOT NULL REFERENCES places(id) ON DELETE CASCADE,
  locale      TEXT NOT NULL,
  name        TEXT NOT NULL,
  address     TEXT,
  district    TEXT,
  zone        TEXT,
  summary     TEXT,                            -- 1–2 sentences for cards (from the page's quick answer / intro)
  url_path    TEXT,                            -- '/en/nan-eat-…' : web page for this locale, if any
  PRIMARY KEY (place_id, locale)
);

CREATE TABLE place_external_ids (
  place_id    TEXT NOT NULL REFERENCES places(id) ON DELETE CASCADE,
  system      TEXT NOT NULL,                   -- osm | agoda_hid | klook | wongnai | michelin | cicot | google_place_id | trip | booking
  ext_id      TEXT NOT NULL,
  PRIMARY KEY (place_id, system)
);
CREATE INDEX ext_lookup ON place_external_ids(system, ext_id);

CREATE TABLE place_contacts (
  place_id    TEXT PRIMARY KEY REFERENCES places(id) ON DELETE CASCADE,
  phone TEXT, website TEXT, facebook TEXT, instagram TEXT, line TEXT
);

CREATE TABLE place_images (
  place_id    TEXT NOT NULL REFERENCES places(id) ON DELETE CASCADE,
  pos         INTEGER NOT NULL,
  src         TEXT NOT NULL,                   -- R2 path (img.thailandaddict.com)
  alt         TEXT,
  credit      TEXT, credit_href TEXT, license TEXT,
  PRIMARY KEY (place_id, pos)
);

-- ───────────────────────── verification ─────────────────────────
CREATE TABLE sources (
  id          TEXT PRIMARY KEY,                -- '<place_id>#s1' for page-local sources; global ids for feeds ('agoda-feed-2026-12')
  type        TEXT NOT NULL,                   -- PLACE-SCHEMA §1.1
  tier        TEXT NOT NULL CHECK (tier IN ('A','B','C','D','E','F')),
  publisher   TEXT NOT NULL,                   -- independence key: same publisher = one source
  url         TEXT,
  seen_at     TEXT NOT NULL,
  posted_at   TEXT,
  quote       TEXT                             -- ≤25 words, original language
);
CREATE INDEX sources_publisher ON sources(publisher);

CREATE TABLE facts (                           -- v5 §D.1: fact { placeId, field, value, sources[], verifiedAt, method, confidence }
  id          INTEGER PRIMARY KEY,
  place_id    TEXT NOT NULL REFERENCES places(id) ON DELETE CASCADE,
  field       TEXT NOT NULL,                   -- status | geo | hours | price | filters.halal | … | extra.visitMinutes
  value       TEXT NOT NULL CHECK (json_valid(value)),   -- JSON of the structured value
  method      TEXT NOT NULL,                   -- page-sourced | feed | osm-match | venue-reply | field-check | legacy-unsourced
  confidence  TEXT NOT NULL CHECK (confidence IN ('high','medium','low','unknown')),  -- set by check-place.mjs only
  verified_at TEXT,
  expires_at  TEXT,                            -- verified_at + TTL for this field (VERIFICATION-POLICY §4)
  conflict    INTEGER NOT NULL DEFAULT 0,      -- 1 = sources disagree → human queue, shown as unknown
  UNIQUE (place_id, field)
);
CREATE INDEX facts_expiry ON facts(expires_at);

CREATE TABLE fact_sources (
  fact_id     INTEGER NOT NULL REFERENCES facts(id) ON DELETE CASCADE,
  source_id   TEXT NOT NULL REFERENCES sources(id),
  PRIMARY KEY (fact_id, source_id)
);

CREATE TABLE fact_events (                     -- history: pin moves/drops/keeps, status changes, conflicts
  id          INTEGER PRIMARY KEY,
  place_id    TEXT NOT NULL,
  field       TEXT NOT NULL,
  action      TEXT NOT NULL,                   -- set | move | drop | keep | conflict | resolve | expire
  old_value   TEXT, new_value TEXT,
  evidence    TEXT,                            -- free text / JSON (from pin-fixes.json, pin-keeps.json)
  batch       TEXT,
  at          TEXT NOT NULL
);
CREATE INDEX fact_events_place ON fact_events(place_id);

CREATE TABLE review_queue (                    -- conflicts + risky topics waiting for a human
  id          INTEGER PRIMARY KEY,
  place_id    TEXT, fact_field TEXT,
  reason      TEXT NOT NULL,                   -- conflict | risky-topic | expired | user-report
  detail      TEXT,
  opened_at   TEXT NOT NULL,
  closed_at   TEXT, closed_by TEXT, outcome TEXT
);

-- ───────────────────────── hours (structured, for "open now" and the planner) ─────────────────────────
CREATE TABLE hours (
  place_id    TEXT NOT NULL REFERENCES places(id) ON DELETE CASCADE,
  dow         INTEGER NOT NULL CHECK (dow BETWEEN 1 AND 7),   -- ISO: 1 = Monday
  open_min    INTEGER NOT NULL CHECK (open_min BETWEEN 0 AND 1440),   -- minutes from 00:00
  close_min   INTEGER NOT NULL CHECK (close_min BETWEEN 0 AND 1440),  -- < open_min = past midnight
  PRIMARY KEY (place_id, dow, open_min)
);
CREATE TABLE hours_exceptions (                -- festival closures, temporary changes
  place_id    TEXT NOT NULL REFERENCES places(id) ON DELETE CASCADE,
  date_from   TEXT NOT NULL, date_to TEXT NOT NULL,
  closed      INTEGER NOT NULL DEFAULT 1,
  open_min    INTEGER, close_min INTEGER,
  note        TEXT,
  source_id   TEXT REFERENCES sources(id)
);

-- ───────────────────────── rankings (lists own the rank, not the place) ─────────────────────────
CREATE TABLE lists (
  id          TEXT PRIMARY KEY,                -- content slug: 'top10-popular-restaurants-nan'
  province    TEXT NOT NULL REFERENCES provinces(slug),
  kind        TEXT NOT NULL,                   -- attractions | restaurants | cafes | hotels-popular | hotels-luxury | hotels-budget | hotels-romantic | kids | activities | other
  updated_at  TEXT
);
CREATE TABLE list_i18n (
  list_id TEXT NOT NULL REFERENCES lists(id) ON DELETE CASCADE,
  locale  TEXT NOT NULL, title TEXT NOT NULL, url_path TEXT,
  PRIMARY KEY (list_id, locale)
);
CREATE TABLE list_items (
  list_id     TEXT NOT NULL REFERENCES lists(id) ON DELETE CASCADE,
  rank        INTEGER NOT NULL,
  place_id    TEXT REFERENCES places(id),      -- NULL while the card has no deep page yet
  card_name   TEXT NOT NULL,                   -- name as written on the card (TH)
  PRIMARY KEY (list_id, rank)
);

-- ───────────────────────── planner data (v5 §H) ─────────────────────────
-- 2026-12-03: Stream 4 proposal (_internal/planner/PROPOSAL-s2-legs-constraints.md) folded in: terminals,
-- leg segments, leg ↔ constraint links, per-year constraint dates, planner_rule/risky. Additive only.
-- Seeds: db/seed/{terminals,legs,constraints}.json (Stream 4 writes, with sources) → ingest.mjs loads.
CREATE TABLE terminals (                       -- airports, stations, piers: the place a leg actually leaves from
  id            TEXT PRIMARY KEY,               -- 'bkk-dmk', 'surat-donsak-pier', 'chumphon-lomprayah-pier'
  kind          TEXT NOT NULL CHECK (kind IN ('airport','rail_station','bus_terminal','pier','van_stop','town')),
  province_slug TEXT NOT NULL REFERENCES provinces(slug),
  lat REAL, lng REAL,                           -- MAP-DATA-POLICY: a checked OSM node only · none = NULL (never guessed)
  osm_id        TEXT,                           -- 'node/123' | 'way/456'
  iata          TEXT                            -- airports only
);
CREATE TABLE terminal_i18n (terminal_id TEXT NOT NULL REFERENCES terminals(id) ON DELETE CASCADE,
  locale TEXT NOT NULL, name TEXT NOT NULL, PRIMARY KEY (terminal_id, locale));

CREATE TABLE legs (                            -- ~300 travel legs
  id          TEXT PRIMARY KEY,                -- 'bkk-nan-flight', 'chiang-mai-pai-van'
  from_slug   TEXT NOT NULL REFERENCES provinces(slug),   -- kept: "from Chiang Mai to Nan" searches by province
  to_slug     TEXT NOT NULL REFERENCES provinces(slug),
  from_terminal TEXT REFERENCES terminals(id),  -- NULL = province level only
  to_terminal   TEXT REFERENCES terminals(id),
  mode        TEXT NOT NULL CHECK (mode IN ('flight','train','bus','van','ferry','speedboat','longtail','car','taxi','songthaew','combo')),
                                               -- combo = one ticket over several modes (see leg_segments)
  door_minutes INTEGER,                        -- door-to-door, WORST NORMAL CASE (incl. waiting for the connection);
                                               -- the planner's "travel day" (>240) and "last departure" rules use this
  door_minutes_min INTEGER,                    -- best normal case, for display only
  first_dep   TEXT, last_dep TEXT,             -- 'HH:MM'
  frequency   TEXT,                            -- short text from the source ("every 30 min") · unknown = NULL
  book_ahead  INTEGER CHECK (book_ahead IN (0,1)),   -- source says book in advance
  book_opens_days INTEGER,                     -- booking opens N days before travel (trains) → "what to book when"
  price_min   INTEGER, price_max INTEGER,      -- THB
  weather_risk TEXT CHECK (weather_risk IN ('none','low','seasonal','high')),   -- set by ingest from leg_constraints, never typed
  operator    TEXT,
  book_url    TEXT,                            -- DEPRECATED: bare link; ingest copies it into offers (target_kind 'leg'). Dropped once s4 reads offers
  confidence  TEXT NOT NULL DEFAULT 'unknown',
  verified_at TEXT, expires_at TEXT
);
CREATE INDEX legs_from_to ON legs(from_slug, to_slug);
CREATE TABLE leg_sources (leg_id TEXT NOT NULL REFERENCES legs(id) ON DELETE CASCADE,
  source_id TEXT NOT NULL REFERENCES sources(id), PRIMARY KEY (leg_id, source_id));
CREATE TABLE leg_segments (                    -- parts of a combo ticket (bus → pier → boat): the risk sits in one part
  leg_id        TEXT NOT NULL REFERENCES legs(id) ON DELETE CASCADE,
  seq           INTEGER NOT NULL,              -- 1, 2, 3 in travel order
  mode          TEXT NOT NULL CHECK (mode IN ('flight','train','bus','van','ferry','speedboat','longtail','car','taxi','songthaew')),
  from_terminal TEXT REFERENCES terminals(id), to_terminal TEXT REFERENCES terminals(id),
  minutes_max   INTEGER,                       -- from a source · NULL = unknown
  operator      TEXT,
  PRIMARY KEY (leg_id, seq)
);

CREATE TABLE constraints (                     -- park closures, monsoon, haze, festivals, holidays
  id          TEXT PRIMARY KEY,                -- 'similan-closed-season'
  scope       TEXT NOT NULL,                   -- 'place:<id>' | 'province:<slug>' | 'region:<r>' | 'country' | 'leg:<id>' | 'terminal:<id>'
  kind        TEXT NOT NULL,                   -- park-closed | monsoon | ferry-risk | haze | heat | festival | public-holiday | alcohol-ban
  date_from   TEXT NOT NULL, date_to TEXT NOT NULL,   -- 'MM-DD' for yearly rules or full dates
  yearly      INTEGER NOT NULL DEFAULT 0,
  per_year    INTEGER NOT NULL DEFAULT 0,      -- 1 = dates are announced each year: valid only for years with a constraint_instances row;
                                               --     a trip year without one is 'unannounced' (never last year's dates reused)
  severity    TEXT CHECK (severity IN ('info','warn','block')),
  planner_rule TEXT CHECK (planner_rule IS NULL OR planner_rule IN
                ('exclude_place','add_buffer_day','prefer_other_coast','suggest_rainy_fallback','move_booking_earlier','note')),
  risky       INTEGER NOT NULL DEFAULT 0,      -- boats / border / health / natural hazard (VERIFICATION-POLICY §5): needs high confidence + a human check before it is shown
  i18n        TEXT CHECK (i18n IS NULL OR json_valid(i18n)),   -- {"th":"…","en":"…"}
  confidence  TEXT NOT NULL DEFAULT 'unknown',
  verified_at TEXT, expires_at TEXT
);
CREATE INDEX constraints_scope ON constraints(scope);
CREATE TABLE constraint_sources (constraint_id TEXT NOT NULL REFERENCES constraints(id) ON DELETE CASCADE,
  source_id TEXT NOT NULL REFERENCES sources(id), PRIMARY KEY (constraint_id, source_id));
CREATE TABLE constraint_instances (            -- the dates actually announced for one year
  constraint_id TEXT NOT NULL REFERENCES constraints(id) ON DELETE CASCADE,
  year        INTEGER NOT NULL,
  date_from   TEXT NOT NULL, date_to TEXT NOT NULL,   -- full 'YYYY-MM-DD'
  confidence  TEXT NOT NULL DEFAULT 'unknown',
  verified_at TEXT,
  PRIMARY KEY (constraint_id, year)
);
CREATE TABLE constraint_instance_sources (constraint_id TEXT NOT NULL, year INTEGER NOT NULL,
  source_id TEXT NOT NULL REFERENCES sources(id), PRIMARY KEY (constraint_id, year, source_id),
  FOREIGN KEY (constraint_id, year) REFERENCES constraint_instances(constraint_id, year) ON DELETE CASCADE);
CREATE TABLE leg_constraints (leg_id TEXT NOT NULL REFERENCES legs(id) ON DELETE CASCADE,
  constraint_id TEXT NOT NULL REFERENCES constraints(id) ON DELETE CASCADE, PRIMARY KEY (leg_id, constraint_id));

CREATE TABLE country_rules (                   -- mirror of astro/src/data/entry-rules.json (that file stays the source)
  key         TEXT PRIMARY KEY,
  value       TEXT NOT NULL CHECK (json_valid(value)),
  last_checked TEXT NOT NULL,
  max_age_days INTEGER NOT NULL
);

-- ───────────────────────── search ─────────────────────────
-- FTS5 over names/addresses in all locales. [verify] D1 FTS5 support + tokenizer behaviour for Thai
-- (no spaces between words): plan B = trigram tokenizer, plan C = prebuilt n-gram table.
CREATE VIRTUAL TABLE place_search USING fts5(
  place_id UNINDEXED, locale UNINDEXED, name, address, summary,
  tokenize = 'trigram'
);

-- ───────────────────────── offline packs + data version ─────────────────────────
CREATE TABLE packs (
  province    TEXT NOT NULL REFERENCES provinces(slug),
  version     TEXT NOT NULL,                   -- data version it was cut from
  r2_key      TEXT NOT NULL,                   -- packs/<province>/<version>.sqlite
  bytes       INTEGER NOT NULL,
  sha256      TEXT NOT NULL,
  locales     TEXT NOT NULL,                   -- JSON array of locales inside
  built_at    TEXT NOT NULL,
  PRIMARY KEY (province, version)
);
CREATE TABLE meta (k TEXT PRIMARY KEY, v TEXT NOT NULL);   -- data_version, ingested_at, git_sha
