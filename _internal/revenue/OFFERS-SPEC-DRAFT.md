# `offers` + `partners` — data spec proposal (Stream 7 → Stream 2)

> **Status:** DRAFT proposal by Stream 7, 2026-12-03. Nothing here is in `db/schema` — Stream 2 owns the DDL and `db/API-v1.md`, and decides. Stream 7 does not edit those files.
> **สรุปไทย:** ข้อมูล "ของที่จองได้" (ลิงก์พาร์ตเนอร์ ราคาเริ่มต้น ป้ายเปิดเผย) แยกตารางจากข้อมูลจัดอันดับโดยสิ้นเชิง · ไม่มีช่องค่าคอมที่ไหนเลย · อันดับคำนวณเสร็จก่อน แล้วค่อยแนบ offer · ใช้ได้ทั้งเว็บ แอป planner และ concierge
> Backlog: STREAM-7 §8 #12 (marketplace stage 1). Rules it serves: STREAM-7 §7 · `PARTNER-DISPLAY-RULES.md` · `db/API-v1.md` §0 "Ranking never depends on commission".

---

## 1. Why a separate model
Today a booking link lives in three unrelated places, each with its own shape:
- place pages / roundup items: `agodaUrl`, `bookingUrl`, `tripUrl`, `klookUrl`, `ctaHref`, `stayHref` (content JSON)
- planner legs: `legs.book_url` (`0001_init.sql`)
- `place_external_ids` rows `agoda_hid` / `klook` / `trip` / `booking` (ids, not links)

`BookingOption` (API-v1 §6.7) covers only `/places/:id/booking` and five partners. The app's "bookable" screen, the planner's `book[]` per leg, the pre-trip checklist (eSIM, insurance, car, transfer) and the concierge all need the same thing: *what can be booked here, from whom, labelled honestly*. One model, read by all of them.

## 2. Hard rules (each one is checkable)
| # | Rule | How it is enforced |
|---|---|---|
| R1 | No commission / payout / rate column anywhere in `ta_content` — not on `offers`, not on `partners` | `check-ranking-independence.mjs` already fails on such column names in `db/schema/*.sql` (exit 16) |
| R2 | Ranking tables (`lists`, `list_items`, `places`, `facts`) have no FK to `offers` or `partners`. Offers point at places/legs, never the other way | DDL review (Stream 2) · proposed extra check: `list_items` must not gain an `offer_id` column |
| R3 | Offers are attached **after** ranking, in the API layer. No endpoint or query sorts places by anything in `offers` | `ORDER BY` on commission words is already gated; Stream 2 keeps offer joins out of list queries |
| R4 | Order of offers for one target = **fixed: partner name A→Z** (as API-v1 §6.7). Optional user-chosen sort by `price_from` in the UI. Never by partner value | API contract · a test in Stream 2's suite |
| R5 | A place with zero offers is still a full place in every list ("book direct" / contact shown instead) | already true on the site: many ranked items carry no booking link (`check-ranking-independence.mjs` prints the count as an info line) |
| R6 | The stored link is **bare** (no affiliate id). Ids are stamped server-side in one place, like `stampAffiliate()` in `astro/src/lib/affiliate.ts` today, or via `/go/<partner>` in `worker.js` | proposed: `check-affiliate-placeholders.mjs`-style scan of the `offers` seed for `aid=`/`cid=`/`Allianceid=`/`__TOKEN__` |
| R7 | No ratings, review counts or review text copied from the partner shown as ours. `price_from` only with `as_of` + source | DDL has no rating column on `offers` |
| R8 | No urgency fields: no `stock_left`, `ends_in`, `viewers_now`, `discount_pct` without a verifiable `was_price` | DDL simply has none · dark-pattern lint covers the rendered text |
| R9 | Insurance offers stay `status='held'` until the lawyer answers STREAM-7 §5 C (see `LAWYER-BRIEF.md`) | `partners.kind='insurance'` rows ship with `status='held'`; API never returns `held` |
| R10 | Partner terms read before going live: `terms_checked_at` set, `app_use` known. API returns an offer to the app only if `app_use='allowed'` | API filter on `X-TA-Client: app-*` |

## 3. Proposed DDL (for Stream 2 to adapt — new file, e.g. `db/schema/0003_offers.sql`)
```sql
-- partners: one row per programme we link to. Facts about the programme, never about money.
CREATE TABLE partners (
  id              TEXT PRIMARY KEY,               -- 'agoda' | 'booking' | 'trip' | 'klook' | '12go' | 'airalo' | 'discovercars' | 'kiwitaxi' | 'safetywing'
  name            TEXT NOT NULL,                  -- display name, not translated
  kind            TEXT NOT NULL CHECK (kind IN ('stay','activity','transport','car','transfer','esim','insurance','flight')),
  link_mode       TEXT NOT NULL CHECK (link_mode IN ('stamp','go_route','none')),  -- stamp = affiliate.ts adds the id · go_route = /go/<id> in worker.js
  status          TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('live','pending','held','ended')),
                                                  -- pending = owner has not signed up · held = blocked by a rule (R9) · ended = programme closed
  app_use         TEXT NOT NULL DEFAULT 'unknown' CHECK (app_use IN ('allowed','web_only','unknown')),  -- STREAM-7 §3.1 item 1
  terms_url       TEXT,
  terms_checked_at TEXT,                          -- ISO date the full agreement was read (STREAM-7 §3.1)
  disclosure_key  TEXT NOT NULL DEFAULT 'aff.generic'   -- i18n key of the disclosure line (Stream 3 translates)
);

-- offers: something bookable, attached to a place, a leg, a province or the pre-trip checklist.
CREATE TABLE offers (
  id              TEXT PRIMARY KEY,               -- 'klook-12345' · 'agoda-hid-67890' · '12go-bkk-cnx-train'
  partner_id      TEXT NOT NULL REFERENCES partners(id),
  target_kind     TEXT NOT NULL CHECK (target_kind IN ('place','leg','province','checklist')),
  target_id       TEXT NOT NULL,                  -- places.id · legs.id · provinces.slug · checklist item ('esim','insurance','airport-transfer','car')
  product_kind    TEXT NOT NULL CHECK (product_kind IN ('room','tour','ticket','class','transfer','bus','train','ferry','flight','car','esim','insurance')),
  url             TEXT NOT NULL,                  -- BARE deep link, no affiliate id (R6)
  partner_ref     TEXT,                           -- partner's own product/hotel id (agoda hid, klook activity id) — survives slug renames
  price_from      INTEGER,                        -- THB, optional
  price_as_of     TEXT,                           -- required when price_from is set
  price_source    TEXT CHECK (price_source IN ('partner_feed','partner_page','manual')),
  valid_from      TEXT, valid_to TEXT,            -- seasonal products (e.g. a ferry only Nov–Apr)
  checked_at      TEXT NOT NULL,                  -- last time the link was seen working (paired check — CLAUDE.md Agoda lesson)
  check_result    TEXT NOT NULL DEFAULT 'ok' CHECK (check_result IN ('ok','redirected','dead','throttled')),
  status          TEXT NOT NULL DEFAULT 'live' CHECK (status IN ('live','hidden'))
);
CREATE INDEX offers_target ON offers(target_kind, target_id);

CREATE TABLE offer_i18n (                         -- partner product titles, only where we have them
  offer_id        TEXT NOT NULL REFERENCES offers(id) ON DELETE CASCADE,
  locale          TEXT NOT NULL,
  title           TEXT NOT NULL,
  PRIMARY KEY (offer_id, locale)
);
```
Deliberately absent: any money-per-click / rate / payout column (R1) · rating / review columns (R7) · stock / countdown columns (R8) · an `offer_id` on `list_items` (R2).

**Migration of `legs.book_url`:** keep it read-only for now so the planner keeps working; the ingest writes one `offers` row per leg with a link (`target_kind='leg'`). Drop `book_url` in a later schema version once Stream 4 reads `offers`.

## 4. API shape (additive to API-v1 — Stream 2 decides)
```ts
// extends BookingOption (§6.7) — every existing field kept, new ones optional
interface Offer {
  partner: string;              // partners.id — no longer a closed union of five
  partnerName: string;
  productKind: 'room'|'tour'|'ticket'|'class'|'transfer'|'bus'|'train'|'ferry'|'flight'|'car'|'esim'|'insurance';
  href: string;                 // stamped or /go/<partner> — the app never adds ids
  isAffiliate: true;            // every row from this table is affiliate; "book direct" is not an Offer
  disclosure: string;           // localized line from partners.disclosure_key
  label: string;                // localized CTA, e.g. "Check prices on Klook"
  title?: string;               // offer_i18n, when present
  priceFrom?: { amount: number; currency: 'THB'; asOf: string };
  checkedAt: string;
}
// GET /api/v1/places/:id/booking      → Offer[] (target_kind='place'), A→Z by partnerName
// GET /api/v1/legs?from=&to=          → each leg gains book: Offer[]
// GET /api/v1/offers?checklist=esim   → pre-trip checklist rows (Stream 4 + 6)
// GET /api/v1/offers?province=nan&kind=tour  → stage-1 "bookable" screen (Stream 6)
// Filters always applied: partners.status='live' · offers.status='live' · check_result in ('ok','redirected')
//                         · for app clients: partners.app_use='allowed' (R10)
```

## 5. Seed (what exists today → rows)
| Source in repo | → `partners` | → `offers` |
|---|---|---|
| `astro/src/lib/affiliate.ts` (Agoda · Trip.com · Klook stamped) | `agoda` `trip` `klook` · `link_mode='stamp'` · `status='live'` | place/roundup links from content JSON + `place_external_ids` |
| `worker.js` `/go/b` (Booking.com via CJ) | `booking` · `link_mode='go_route'` · `live` | same |
| `__12GO_AID__` (16 pages) · `legs.book_url` | `12go` · `pending` until the owner signs up | leg offers, hidden from the API while `pending` |
| `__AIRALO_REF__` · `trip.html` AFF `airalo` | `airalo` · `pending` | checklist `esim` |
| `__SAFETYWING_REF__` · `trip.html` AFF `safetywing`/`ekta` | `safetywing` `ekta` · **`held`** (R9) | checklist `insurance` |
| `trip.html` AFF `discovercars`/`drivehub` | `pending` | checklist `car` |
| GetYourGuide `__GYG_PARTNER_ID__` | not seeded (owner parked it 2026-07-11) | — |
`app_use` starts as `'unknown'` for every partner — STREAM-7 §3.1 item 1 has no confirmed answer from any programme yet, so the app shows no offers until the owner reads each agreement. Website rendering is not affected.

## 6. Questions for Stream 2
1. New file `0003_offers.sql`, or fold into `0001_init.sql` before anything is deployed?
2. Is `target_kind/target_id` (polymorphic) acceptable, or do you prefer one table per target (`place_offers`, `leg_offers`)? Stream 7 has no preference as long as R2 holds.
3. Do offers ship in province packs (offline)? Proposal: yes for `place`/`leg` offers (hrefs work offline-queued), with `checkedAt` so the app can say "link checked on …".
4. OK for the ranking gate to also fail if `list_items` (or any ranking table) gets a column referencing `offers`/`partners`? Stream 7 would add that check.
