-- thailandaddict · ta_content · 0003 — bookable offers (DRAFT, not applied anywhere)
-- Spec: Stream 7 _internal/revenue/OFFERS-SPEC-DRAFT.md (commit 31a76f66) · accepted by Stream 2 2026-12-03 with
-- the notes below. Rules R1–R10 of that spec hold; the ones the DDL itself enforces:
--   R1 no commission / payout / rate column anywhere (check-ranking-independence.mjs fails on one, exit 16)
--   R2 ranking tables (places, facts, lists, list_items) never reference offers or partners; offers point at targets
--   R7 no rating / review columns · R8 no stock / countdown / discount columns
-- target_kind + target_id is one polymorphic reference (no SQL foreign key across four tables): ingest.mjs self-check
-- fails (exit 1) if any live offer's target does not exist.
-- Order of offers for a target is fixed in the API: partner name A→Z, never by anything in these tables.

-- one row per programme we link to: facts about the programme, never about money
CREATE TABLE partners (
  id              TEXT PRIMARY KEY,               -- 'agoda' | 'booking' | 'trip' | 'klook' | '12go' | 'airalo' | …
  name            TEXT NOT NULL,                  -- display name, not translated
  kind            TEXT NOT NULL CHECK (kind IN ('stay','activity','transport','car','transfer','esim','insurance','flight')),
  link_mode       TEXT NOT NULL CHECK (link_mode IN ('stamp','go_route','none')),   -- stamp = affiliate.ts adds the id · go_route = /go/<id> in worker.js
  status          TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('live','pending','held','ended')),   -- held = blocked by a rule (insurance: R9)
  app_use         TEXT NOT NULL DEFAULT 'unknown' CHECK (app_use IN ('allowed','web_only','unknown')),   -- the app gets an offer only when 'allowed'
  terms_url       TEXT,
  terms_checked_at TEXT,                          -- date the full agreement was read
  disclosure_key  TEXT NOT NULL DEFAULT 'aff.generic',  -- i18n key of the disclosure line
  -- R9: insurance programmes stay held until the lawyer answers (STREAM-7 §5 C). Lift by changing this CHECK in a new migration.
  CHECK (kind <> 'insurance' OR status IN ('held','ended'))
);

-- something bookable, attached to a place, a leg, a province or a pre-trip checklist item
CREATE TABLE offers (
  id              TEXT PRIMARY KEY,               -- 'klook-12345' · 'agoda-hid-67890' · '12go-bkk-cnx-train'
  partner_id      TEXT NOT NULL REFERENCES partners(id),
  target_kind     TEXT NOT NULL CHECK (target_kind IN ('place','leg','province','checklist')),
  target_id       TEXT NOT NULL,                  -- places.id · legs.id · provinces.slug · 'esim' | 'insurance' | 'airport-transfer' | 'car'
  product_kind    TEXT NOT NULL CHECK (product_kind IN ('room','tour','ticket','class','transfer','bus','train','ferry','flight','car','esim','insurance')),
  url             TEXT NOT NULL CHECK (url NOT LIKE '%aid=%' AND url NOT LIKE '%cid=%' AND url NOT LIKE '%Allianceid=%' AND url NOT LIKE '%\_\_%\_\_%' ESCAPE '\'),
                                                  -- BARE deep link: no affiliate id, no __PLACEHOLDER__ (R6)
  partner_ref     TEXT,                           -- the partner's own id (Agoda hid, Klook activity id): survives slug renames
  price_from      INTEGER,                        -- THB
  price_as_of     TEXT,
  price_source    TEXT CHECK (price_source IN ('partner_feed','partner_page','manual')),
  valid_from      TEXT, valid_to TEXT,            -- seasonal products
  checked_at      TEXT NOT NULL,                  -- last time the link was seen working, by a PAIRED check (CLAUDE.md: Agoda throttling)
  check_result    TEXT NOT NULL DEFAULT 'ok' CHECK (check_result IN ('ok','redirected','dead','throttled')),   -- throttled ≠ dead
  status          TEXT NOT NULL DEFAULT 'live' CHECK (status IN ('live','hidden')),
  CHECK (price_from IS NULL OR (price_as_of IS NOT NULL AND price_source IS NOT NULL)),  -- R7: a price always says when + where from
  -- R9 by product, whatever the partner (s7 2026-12-03: Klook is live and also sells insurance): an insurance
  -- offer can only be stored hidden until the lawyer answers. Lift with the partners CHECK above.
  CHECK (product_kind <> 'insurance' OR status = 'hidden')
);
CREATE INDEX offers_target ON offers(target_kind, target_id);

CREATE TABLE offer_i18n (                         -- partner product titles, only where we have them
  offer_id        TEXT NOT NULL REFERENCES offers(id) ON DELETE CASCADE,
  locale          TEXT NOT NULL,
  title           TEXT NOT NULL,
  PRIMARY KEY (offer_id, locale)
);
