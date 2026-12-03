-- thailandaddict · ta_content · 0002 — moved place ids (API-v1 §6.4) — DRAFT, not applied to D1 yet.
-- A place id is fixed for life (PLACE-SCHEMA §2), but two pages can be merged into one or a place can be
-- removed (closed for good, never existed). The app stores place ids in saved lists and trips, so it needs a
-- table that maps an old id to its new home. to_id NULL = removed. Ships in every pack (offline remap).
CREATE TABLE place_moves (
  from_id   TEXT PRIMARY KEY,                    -- the id that no longer exists
  to_id     TEXT REFERENCES places(id),          -- NULL = removed, nothing to move to
  reason    TEXT NOT NULL CHECK (reason IN ('merged','renamed','removed')),
  at        TEXT NOT NULL                        -- data version (YYYY-MM-DD…) the move first appeared in
);
CREATE INDEX place_moves_at ON place_moves(at);
