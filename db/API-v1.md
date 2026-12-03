# Worker API v1 — read-only (DRAFT · design only, nothing deployed)

> Owner: Stream 2 · consumers: s6-app (React Native), s4-planner, s5-ai (MCP), the website later
> Data model: `db/schema/0001_init.sql` · place fields: `_internal/streams/PLACE-SCHEMA-v1.md`
> Status 2026-12-03: **contract proposal** — s6-app builds against mock JSON in these shapes. Changes after s6 starts are additive only, or go to `/api/v2`.

## 0. Ground rules
- Base: `https://thailandaddict.com/api/v1/…` (same Worker; new routes need a claim on `worker.js` + `audit-site.mjs isValidInternal` update — control room).
- **Content endpoints are GET only.** User endpoints (`/auth/*`, `/me/*`, `POST /reports`) are designed in §6.8 and will not go live before the PDPA notice is approved. Existing `POST /api/plan`, `/api/trips`, `/api/suggest`, `/api/email`, `/api/contact` stay as they are (not part of v1).
- `?lang=` one of `th en zh ru ko ja hi he ar` (default `en`). Text falls back to `en`, then `th`; each object says which locale it actually got (`"lang": "en"`). RTL is the client's job.
- Envelope: `{ "data": …, "meta": { "dataVersion": "2026-12-03.1", "lang": "en", "attribution": [ … ] }, "next": "<cursor>|null" }` · errors: `{ "error": { "code": "not_found", "message": "…" } }` with HTTP 400/404/429/500.
- Caching: `ETag` = dataVersion; `Cache-Control: public, max-age=300, stale-while-revalidate=86400`. The app should send `If-None-Match`.
- Pagination: `limit` (default 20, max 100) + opaque `cursor`.
- Rate limit: GET content is generous (start ~600 req/min per IP: many phones share one IP behind mobile CGNAT or hotel Wi-Fi, and ETag/packs keep real traffic low) · write endpoints are strict per IP + per user [to tune].
- No auth in v1 (public data). App identifies itself with header `X-TA-Client: app-ios/1.0.0` for metrics only — no device ids, no personal data.
- **Attribution is data:** whenever a response contains OSM-derived coordinates, `meta.attribution` includes `"© OpenStreetMap contributors (ODbL)"` + link; Mapillary likewise. The app must render it (ODbL — MAP-DATA-POLICY).
- **Ranking never depends on commission.** `booking` links are attached after ranking; no endpoint sorts by partner.

## 1. Endpoints

| # | Method + path | Purpose | Phase |
|---|---|---|---|
| 1 | `GET /api/v1/meta` | dataVersion, counts, supported locales, min app version, attribution strings, pack index URL | 1a |
| 2 | `GET /api/v1/provinces` | all provinces/hubs: slug, kind, region, name, centre (distance only), counts per category, hero image | 1a |
| 3 | `GET /api/v1/provinces/:slug` | one province + its lists + top places per category + active constraints today | 1a |
| 4 | `GET /api/v1/places` | browse/filter places (query params below) | 1a |
| 5 | `GET /api/v1/places/:id` | full place (PlaceDetail) | 1a |
| 6 | `GET /api/v1/places/:id/facts` | evidence: every fact + its sources (powers "verified from N sources" sheet) | 1a |
| 7 | `GET /api/v1/lists?province=&kind=` | ranked lists in a province | 1a |
| 8 | `GET /api/v1/lists/:id` | one ranked list with items (rank + PlaceCard) | 1a |
| 9 | `GET /api/v1/search?q=&province=&category=` | text search across places (all locales), typo-tolerant-ish | 1b |
| 10 | `GET /api/v1/nearby?lat=&lng=&radius=&category=` | places near a point (only places with `poi` geo) | 1b |
| 11 | `GET /api/v1/places/:id/open?at=ISO` | open/closed at a time (or `now`, Asia/Bangkok) + next change | 1b |
| 12 | `GET /api/v1/legs?from=&to=` | travel legs between two provinces/hubs | 1c (needs legs data) |
| 13 | `GET /api/v1/constraints?scope=&from=&to=` | closures/monsoon/haze/festivals overlapping a date range | 1c |
| 14 | `GET /api/v1/entry-rules` | Thailand entry rules (from `entry-rules.json`, with lastChecked) | 1a |
| 15 | `GET /api/v1/packs` | offline pack index: province, version, bytes, sha256, url | 1b |
| 16 | `GET /api/v1/packs/:province` | redirect (302) to the pack file on R2 | 1b |
| 17 | `GET /api/v1/places/:id/booking` | partner links for a place (Agoda/Booking via `/go/b`/Trip/Klook), stamped server-side | 1b |
| 18 | `GET /api/v1/articles/:slug` | guide content as block JSON (same blocks as the site) | 2 |
| 19 | `GET /api/v1/fx` | THB reference rates (§6.1) | 1b |
| 20 | `GET /api/v1/info` · `/info/:id` | travel-safety info as block JSON: emergency, scams, health (§6.2) | 1a |
| 21 | `GET /api/v1/itineraries?province=` · `/itineraries/:id` | ready-made itineraries as data (§6.3) | 1c |
| 22 | `GET /api/v1/moves?since=` | id moves (merged/renamed) for remapping stored ids (§6.4) | 1a |
| — | MCP server `/mcp` | tools: `search_places` `get_place` `get_facts` `get_hours` `get_legs` `check_constraints` `list_rankings` — thin wrappers over 4–13 | 1c |

### 1.1 `GET /api/v1/places` query params
`province` · `category` (eat|cafe|see|shop|stay|kids, comma list) · `sub` · `tags` (comma, AND) · `halal|vegetarian|vegan|kids|accessible|pets` = `yes` (filters only on confirmed `yes`; `unknown` never matches) · `price` (1–4, comma) · `openAt` (ISO or `now`) · `near=lat,lng` + `radius` (m, ≤50 000) · `sort` = `relevance|distance|name` (no "popular by commission") · `lang` · `limit` · `cursor`

## 2. Shapes (TypeScript, for the app's mock layer)

```ts
type Locale = 'th'|'en'|'zh'|'ru'|'ko'|'ja'|'hi'|'he'|'ar';
type Category = 'eat'|'cafe'|'see'|'shop'|'stay'|'kids';
type Tri = 'yes'|'no'|'unknown';
type Confidence = 'high'|'medium'|'low'|'unknown';

interface Verification {            // drives the badge "✔ verified from 3 sources · 12 Oct 2026"
  confidence: Confidence;
  sourceCount: number;               // independent publishers
  verifiedAt: string | null;         // 'YYYY-MM-DD'
  stale: boolean;                    // past its TTL → show "may be out of date"
}

interface PlaceCard {
  id: string; category: Category; subcategory?: string;
  province: string;
  name: string; lang: Locale;        // localized name + the locale actually served
  nameTh: string;                    // always present (for "show the driver")
  summary?: string;
  image?: { src: string; alt?: string; credit?: string; license?: string };
  geo?: { lat: number; lng: number; precision: 'poi'|'site' };   // never road/area/centroid
  distanceM?: number;                       // when near= was given
  priceLevel?: 1|2|3|4;
  filters: { halal: Tri; vegetarian: Tri; vegan: Tri; kids: Tri; accessible: Tri; pets: Tri };
  status: 'open'|'temporarily-closed'|'closed'|'unknown';
  openNow?: boolean | null;                 // null = hours unknown
  verification: Verification;
  webUrl?: string;                          // page on thailandaddict.com for this locale, if one exists
}

interface PlaceDetail extends PlaceCard {
  address?: string; addressTh?: string; district?: string;
  hours?: {
    weekly?: { d: ('mon'|'tue'|'wed'|'thu'|'fri'|'sat'|'sun')[]; open: string; close: string }[];   // absent = times unknown (read note) — never "closed"
    closedDays?: ('mon'|'tue'|'wed'|'thu'|'fri'|'sat'|'sun')[];
    lastEntry?: string;                // 'HH:MM' last admission (planner: arrive before this)
    exceptions?: { from: string; to: string; closed: boolean; open?: string; close?: string; note?: string }[];
    note?: string; verification: Verification;
  };
  price?: { level?: 1|2|3|4; min?: number; max?: number; currency: 'THB';
            per?: 'person'|'drink'|'night'|'entry'|'item'|'hour';
            entry?: { thai?: number; foreigner?: number; child?: number; note?: string };   // a missing key = not found, not free
            verification: Verification };
  filterNotes?: Partial<Record<'halal'|'vegetarian'|'vegan'|'kids'|'accessible'|'pets', string>>;
  zone?: string;
  contact?: { phone?: string; website?: string; facebook?: string; instagram?: string; line?: string };
  practical?: { parking?: Tri; reservation?: Tri|'recommended'; englishMenu?: Tri; cashOnly?: Tri };
  practicalNotes?: Partial<Record<'parking'|'reservation'|'englishMenu'|'cashOnly', string>>;   // "Street parking"
  food?: { cuisine?: string; foodType?: string; mustOrder?: string[] };
  visit?: { minutes?: number; bestTime?: string };
  images: { src: string; alt?: string; credit?: string; creditHref?: string; license?: string }[];
  externalIds: { osm?: string; googlePlaceId?: string };   // googlePlaceId = open Google live in-app only
  lists: { id: string; title: string; rank: number }[];    // "#3 in Top 10 restaurants in Nan"
  tags: string[];
  attribution: string[];
}

interface FactRecord {               // /places/:id/facts
  field: string; value: unknown; confidence: Confidence; verifiedAt: string | null;
  method: string; conflict: boolean;
  sources: { type: string; tier: 'A'|'B'|'C'|'D'|'F'; publisher: string; url?: string;
             seenAt: string; postedAt?: string; quote?: string }[];
}

interface RankedList { id: string; province: string; kind: string; title: string;
  updatedAt?: string; webUrl?: string;
  items: { rank: number; card: PlaceCard | null; cardName: string }[] }  // card null = no deep page yet

interface Leg { id: string; from: string; to: string; mode: string; doorMinutes?: number;
  firstDep?: string; lastDep?: string; priceMin?: number; priceMax?: number;
  weatherRisk?: 'none'|'low'|'seasonal'|'high'; operator?: string; bookUrl?: string;
  verification: Verification }

interface Constraint { id: string; scope: string; kind: string; from: string; to: string;
  severity: 'info'|'warn'|'block'; text: string; verification: Verification }

interface Pack { province: string; version: string; bytes: number; sha256: string;
  locales: Locale[]; url: string; builtAt: string }
```

## 3. Rules the app must keep (so the data stays honest on screen)
1. `unknown` is shown as "Unknown / ไม่ทราบ", never hidden and never shown as "no".
2. A filter chip (halal, accessible…) matches **only `yes`**.
3. Show the verification badge only when `confidence` is `high` or `medium`; `low` shows "check before you go"; `unknown` shows no badge. `stale: true` shows "may be out of date".
4. No pin without `geo`. No `geo` → "Open address in Maps" (Apple/Google/Grab) using `addressTh`.
5. Google content (Places/Street View) may be shown **live** in-app with Google's attribution, keyed by `googlePlaceId`; never cached into the pack or sent back to us.
6. Render `meta.attribution` wherever a map or OSM-derived data is shown.

## 4. Offline packs (how the app works without signal)
- One SQLite file per province, cut from `ta_content` (never `ta_user`), containing places + i18n (requested locales) + hours + lists + constraints for that province + verification summary (not full source quotes). Target ≤5 MB per province without images; map tiles (PMTiles) are a separate file (Stream 6 + 2).
- The app downloads via `/api/v1/packs/:province`, verifies `sha256`, and swaps atomically. `meta.dataVersion` tells it when a newer pack exists.

## 5. Not in v1
User accounts, saved places sync, trips in D1, reviews by users, write endpoints → `ta_user` DB + v1.1/v2, owned with Stream 6/8, after the PDPA notice is approved.

## 6. Additions agreed with s6-app (2026-12-03 · additive only)
Source: `_internal/streams/STREAM-6-app.md` §4.2 / §4.4 (commit b3ce04a5).

### 6.1 `GET /api/v1/fx` (owner: Stream 2)
```ts
interface Fx { base: 'THB'; rates: Record<string, number>;   // 1 THB = rates[CUR] units of CUR
  asOf: string;                                           // date of the reference rate
  sources: { publisher: string; url: string; asOf: string }[];
  kind: 'reference';                                      // NOT what an exchange booth or ATM pays: the app says so
  verification: Verification }
```
- Sources to evaluate: Bank of Thailand reference rates + ECB euro reference rates. **[must read both terms before use: reuse, attribution, API key]**. If they disagree by more than a set tolerance → `confidence: low` and the app shows both.
- A snapshot goes into the country pack (§6.6) so the converter works offline, with "rates from <date>".

### 6.2 `GET /api/v1/info` · `GET /api/v1/info/:id`: emergency · scams · health (owner of data: Stream 2 · writer: Stream 1 · health = Doctor Chat review)
- Answer to the app's question: **guides are sent as block JSON, not raw HTML.** Same block kinds as the site (`h2` `p` `list` `tip` `table` `localtips` `cta`). Inline markup inside text is limited to `<strong> <em> <a href>`. The app renders a whitelist and drops anything else.
- This small set comes forward to 1a. Other `/articles/:slug` stay Phase 2.
```ts
interface InfoDoc { id: string;            // 'emergency-numbers' | 'common-scams' | 'health-basics' | …
  topic: 'emergency'|'scams'|'health'|'entry'|'money'|'transport';
  title: string; lang: Locale; updatedAt: string;
  blocks: Block[];                          // site article blocks, sanitized
  facts?: { key: string; value: string; verification: Verification;   // e.g. key 'tourist-police', value '1155'
            sources: { publisher: string; url: string; seenAt: string }[] }[];
  verification: Verification }               // risky topic: only high is shown as verified
```
Emergency numbers are **facts** (official sources only, VERIFICATION-POLICY §5), so a phone number in the app always has its source.

### 6.3 `GET /api/v1/itineraries?province=&days=` · `/itineraries/:id`
- **Owner of the template content and model: Stream 4 (planner)**. Stream 2 stores and serves it (D1 `itineraries`, `itinerary_stops`) and checks every stop resolves to a real `placeId` (or a `legId`).
```ts
interface Itinerary { id: string; province: string; days: number; title: string; lang: Locale;
  audience?: string[]; season?: string; webUrl?: string;
  plan: { day: number; stops: { time?: string; placeId?: string; legId?: string; note?: string;
                                card?: PlaceCard | null }[] }[] }
```
Stops that cannot be linked to a place yet carry `note` only. They are never matched by guessing.

### 6.4 Moved ids: `GET /api/v1/places/:oldId` + `GET /api/v1/moves?since=`
- Place ids never change when a web slug changes (PLACE-SCHEMA §2). Ids only "move" when two places are merged (duplicates), as in `MOVED_PAGES`.
- `/places/:oldId` → HTTP **410** + `{ "error": { "code": "moved", "movedTo": "<newId>" } }`. Not a 301, because fetch would follow it silently and the app would never re-key what it stored.
- `/moves?since=<dataVersion>` → `[{ from, to, reason: 'merged'|'removed', at }]` (`to: null` = removed). The same table ships in every pack, so remapping works offline.
- D1: table `place_moves(from_id PK, to_id, reason, at)` (added in the next DDL change).

### 6.5 Images: sizes
Every image object gains `variants`:
```ts
image: { src: string; alt?: string; credit?: string; creditHref?: string; license?: string;
         variants: { thumb: string; card: string; hero: string } }   // ~160w · ~480w · ~1200w, webp
```
The app uses only `variants` URLs and never builds resize URLs itself, so the server can change how it resizes. **[decide with control room/owner: Cloudflare image transformations on img.thailandaddict.com (cost per unique transform) vs variants pre-generated into R2 at upload]**. Until decided, all three may point at `src`.

### 6.6 Packs: format + country pack
- Province pack = SQLite with these `ta_content` tables filtered to one province: `provinces` (all rows) · `places` · `place_i18n` (requested locales) · `place_external_ids` (osm, google_place_id only) · `place_contacts` · `place_images` · `hours` · `hours_exceptions` · `lists` · `list_i18n` · `list_items` · `constraints` (scope in province) · `place_search` · `place_moves` · plus `pack_meta(k,v)` with `schema = 'pack/1'`, `dataVersion`, `province`, `builtAt`, `locales`.
- **Not in packs:** `sources` quotes, `facts` evidence rows (online only via `/facts`), anything from `ta_user`, anything from Google.
- **Country pack** (shipped inside the app binary, refreshed online): `provinces` + `i18n_names` · `country_rules` · `info` docs (§6.2) · country/region `constraints` · `fx` snapshot · `place_moves`. `pack_meta.schema = 'pack/1'`.
- Map tiles (PMTiles): built in CI (not on this Mac), same version scheme as packs. Decide after s6's MapLibre spike.

### 6.7 `/places/:id/booking` and `/meta` shapes
```ts
interface BookingOption { partner: 'agoda'|'booking'|'trip'|'klook'|'12go';
  href: string;              // already via /go/* or stamped with our affiliate id server-side; app never adds ids
  isAffiliate: boolean;      // app shows the disclosure when true
  label: string;             // localized: "Check prices on Agoda"
  priceFrom?: { amount: number; currency: 'THB'; asOf: string } }
// order is fixed (partner name A→Z), never by commission

interface Meta { dataVersion: string; locales: Locale[];
  minAppVersion: string; latestAppVersion: string;
  flags: Record<string, boolean>;          // kill switches, e.g. { assistant: true, planner: true }
  notices: { id: string; severity: 'info'|'warn'|'critical'; text: string; url?: string;
             from?: string; to?: string }[];
  counts: Record<string, number>; attribution: string[];
  packs: { index: string; countryVersion: string } }
```

### 6.8 User data: `ta_user` (design next, not live in v1)
Namespace decided: **`/api/v1/auth/*`, `/api/v1/me/*`, `POST /api/v1/reports`**, i.e. the same v1 contract version with its own DB (`ta_user`) and its own rate limits, not a v2. Tables as listed by s6 (users · sessions with hashed refresh tokens · encrypted provider token only if Apple revoke-on-delete requires it [verify] · append-only consents · saved_places + trips synced by `since` + tombstones · reports → `report_queue` in `ta_user` (§6.9) · deletion_requests + log; v1.1 trip_members, push_tokens, wallet_items/expenses). Wallet and expenses stay on the device in MVP. DDL = `db/schema/0100_user.sql` (Stream 2 backlog). **No write endpoint goes live before the owner approves the privacy notice (PDPA).** Consents after account deletion (owner 2026-12-03, no lawyer, reasoned default): copied to `consent_archive` without user id or email, linked only by the deletion request reference the user holds, purged after 3 years (PDPA §33 para 2 legal-claims exception · §78 three-year limit · §39(4) retention stated). The privacy notice must say so.

### 6.9 User status reports: `POST /api/v1/reports` (answer to s8-community, 2026-12-04)
Spec owner for the rules: Stream 8 (`_internal/streams/STREAM-8-community.md` §6.5, commit 167b95aa). Stream 2 owns the DDL and the endpoint. DDL draft = `db/schema/0100_user.sql` (tables `reports` + `report_queue`). **Not live before the owner approves the privacy notice (PDPA).** Stream 2 accepts §6.5 with the changes marked **[change]** below; s8 updates §6.5 to match.

**Answers to s8 §6.3**
| # | Question | Answer |
|---|---|---|
| a | Several independent users = 1 source or more? | **1 source, always.** Every used report shares the publisher `thailandaddict-user-reports`, so `check-place.mjs` counts all of them as one publisher. Tier B alone = `low`; plus one non-A publisher = `medium`; plus a tier-A source (the venue's own dated post, a government notice) = `high`. `closed` already needs ≥2 publishers (`closed-evidence`), so it always needs at least one source that is not a user. This is the strict reading of VERIFICATION-POLICY tier B ("a signal to check, never change status from reports alone"). Loosening it later is an owner decision, not a Stream 2 one. |
| b | Can a report expire a fact early (show unknown while we check)? | **No, not automatically.** A report is a signal, not a value (policy tier B). If reports could blank a fact, one person with a few devices could switch any place to "unknown". While a `report_queue` row is open, the API adds `pendingReport` to the place (below) so the app shows the §6.4 "being checked" strip and the main status stays the same. **The owner can blank it by hand:** when reviewing a row the owner judges credible but cannot confirm yet, they set the outcome `hold-unknown`. Ingest then sets `facts.conflict = 1` for that field and the API shows it as unknown until the row closes (policy §2: conflicting sources are shown as unknown). |
| c | `url: null` for an internal source? | **Yes, `url: null`.** The checker already exempts `type: user-report` from the https rule. **[change] No `ta:report/<id>` and no `ur:` id in `ta_content`.** The source is written into the repo place file like any other (`id: "sN"`), because `ta_content` is rebuilt from the repo on every ingest and a row added straight into D1 would be wiped. The link runs one way only: `report_queue.source_ref = "<placeId>#sN"` in `ta_user`. `ta_content` keeps nothing that points back at a person or a report. |
| d | `reports` in `ta_user`, apart from facts? | **Yes.** And **[change] the queue moves too:** the grouped user-report queue is `report_queue` in `ta_user`, not `review_queue` in `ta_content`. `ta_content` is rebuilt on every ingest, so open queue rows there would vanish. `review_queue` in `ta_content` keeps only items that ingest re-derives each run (`conflict`, `expired`, `risky-topic`); `reason = 'user-report'` is retired there. |

**How a used report reaches `ta_content`** (owner closes a `report_queue` row as `confirmed-with-source`):
1. The owner, or a tool the owner runs, adds two entries to the place file `_internal/places/<prov>/<id>.json`: the second, non-user source that confirms the change, and one aggregate user-report source:
   `{ "id": "sN", "type": "user-report", "tier": "B", "publisher": "thailandaddict-user-reports", "url": null, "seenAt": "<queue close date>", "postedAt": "<latest observedAt date>", "quote": "3 reports: temporarily-closed, 2026-12-01..03", "supports": ["status"] }`
2. The field value changes, with `src` pointing at both entries. The checker must pass, then it is committed and ingested.
3. `report_queue.source_ref` is set to `<placeId>#sN`, and the reporters see "checked, updated".
- `quote` is built from structured fields only (count, kind, date range). **The user's `note` is never copied into `ta_content`.**
- `postedAt` = the latest observation, so the TTL (status 180 d, hours/price 90 d) runs from when someone actually saw it.
- New checker rules (`check-place.mjs`, error `user-report-shape`): a `user-report` source must have tier B, publisher `thailandaddict-user-reports`, `url` null or missing, and a quote with no `@`, no `http` and no phone-like digit run.

**Request: accepted as drafted, with these changes**
- **[change]** `placeId` uses the PLACE-SCHEMA format `<province>-<category>-<name>`, e.g. `nan-eat-huan-phuka`, not `eat-nan-…`. An unknown id → `404`. A moved id → `410 moved` (§6.4), and the app re-sends to `movedTo`.
- `kind` → field: `open` / `temporarily-closed` / `closed` → `status` · `moved` → `geo` · `hours-changed` → `hours` · `price-changed` → `price` · `other` → `other` (queued for the owner, never touches a fact).
- `value.hours` uses the place-file shape `{weekly:[{d:[…], open, close}], closedDays}`. `value.priceLevel` is 1–4. Anything else in `value` → `400`.
- `observedAt`: not older than 14 days → otherwise `400`. Clock handling = §6.11 R3 (superseded the 60 s slack).
- `note` ≤ 200 characters.
- ~~`location` {lat,lng}~~ → **`proximity`**, worked out on the device (§6.11 R4). Optional and opt-in each time.
- Response: `202 {reportId, status:"received"}`. Duplicates → `202` with the existing `reportId`: same `clientReportId` (§6.11 R2), or the same `abuse_key` / user for the same place + kind within 24 h.
- Distance (computed on the device since §6.11 R4, same numbers):
  - near = within 150 m of a `poi` pin or 400 m of a `site` pin, plus `accuracyM`.
  - If the place has no pin, the server stores `in_radius = null` whatever the client sent. 10 of the 29 Nan places have none today.
  - `distance_m` is a band only: `50 | 200 | 1000 | 5000 | 99999`.
- **[change] Salt rotation must cover the counting window.** "≥2 independent reports within 7 days" compares `abuse_key`s. If the salt rotated daily, one device reporting on two days would look like two people. So the salt rotates every 30 days, and the key is deleted with it (≤30 days, as s8 proposed). Independence across a salt change is decided by `user_id` only. Without a login the two reports count as possibly the same person, which is the safe side.
- Retention follows s8's §6.5 table: `note` at close + 90 days, `user_id` → null on account deletion or at close + 90 days, `abuse_key` + `clientReportId` ≤30 days. No user coordinates exist to delete (§6.11 R4). A daily cron deletes them, and its run is logged.

**PlaceDetail addition (read side, public, no personal data)**
```ts
pendingReport?: { field: 'status'|'hours'|'price'|'geo'; kind: string; reports: number; latest: string /* ISO date */ }
// present only while a report_queue row for this place is open AND ≥2 independent reports in the last 7 days (s8 §6.4).
// kind 'closed' is sent as kind 'disputed' so the app shows the neutral wording of s8 §6.4, never "closed".
```
The Worker reads it from `ta_user.report_queue` with an aggregate query, counts only. Packs never include it (online only).

### 6.10 Changes found while cutting the first real mock (2026-12-03 · additive)
The mock in `db/mock/nan/` (`db/scripts/export-mock.mjs`, 29 real Nan places, th + en) showed four places where the §2 types did not fit the data. All four are additive, and s6 has no app code yet:
- `hours.weekly` is **optional**. 6 of 10 Nan attractions have only a note, because sources disagree or no source gives times. An empty or missing `weekly` means *unknown*. The app must show the note and must never show "closed". `closedDays` added (it is in PLACE-SCHEMA §4).
- `price.per` gains `'drink'` (cafés). `price.entry` gains `note`, and a key left out means *not found*, not 0. Example: Kad Kuang has no foreigner rate in any source.
- `practicalNotes` added beside `filterNotes`, for example "Street parking" or "Car park (a 2024 review says limited)".
- Image text per locale: `alt` is the place name in the served locale. `credit` keeps the author, site and licence exactly as written, and outside Thai the prefix "ภาพโดย" becomes "Photo:". Only **credited** images are served, so an image without a credit line is not loaded (4 Nan page heroes have none: see STREAM-2-HANDOFF).
- `foodType` is a Thai-only label in today's data, so it is served in `th` only until it has an English value.

### 6.11 Status reports: answers to s6-app R1–R5 (2026-12-03 · `STREAM-6-app.md` §4.5)
s6 compared its app needs with §6.9 and raised R1–R6 (R6 was already closed). Stream 2 accepts all of them. DDL = `db/schema/0100_user.sql`.
| # | s6 asked | Answer |
|---|---|---|
| R1 | A user who is not logged in cannot see what happened to the report | **Accepted.** `GET /api/v1/reports/:reportId` → `{ reportId, status: 'received'\|'checking'\|'closed', outcome?: 'updated'\|'not-confirmed', closedAt? }` and nothing else. `reportId` is random (≥128 bits) and works as the key. `spam` and `hold-unknown` are shown as `checking` / `not-confirmed`, never as a label about the person. Unknown id → `404`. Rate-limited like the POST. |
| R2 | An offline retry after a network change counts as a second person | **Accepted.** Optional `clientReportId`: a UUID made on the device when the user taps. Column `client_report_id` has a unique index, so the same id → `202` with the first `reportId`. Deleted at ≤30 days with `abuse_key`. The 24 h place + kind rule stays as a backstop for clients that do not send it. |
| R3 | A device clock that runs fast gets `400` every time | **Accepted.** The client sends `sentAt` (same clock as `observedAt`). The server stores `observed_at = received_at − (sentAt − observedAt)`, so the device's clock error cancels out. `sentAt − observedAt` must be 0 … 14 days, otherwise `400`. Without `sentAt` (old clients, web), `observedAt` may be up to 10 minutes in the future and is then clamped to `received_at`. |
| R4 | No need to send the user's coordinates at all | **Accepted.** s8 agrees (`STREAM-8-privacy-notice-reports.md` row 1). Request field `location{lat,lng,accuracyM}` → `proximity{ inRadius: boolean, distanceBand: 50\|200\|1000\|5000\|99999, accuracyM: number }`, computed on the device with the radii in §6.9. Columns `lat`/`lng` are removed and `accuracy_m` (0–500) is kept. The server rejects inconsistent input (`inRadius` true with a band over 1000 m → `400`, enforced by a table CHECK). If `accuracyM` > 500, it drops `proximity` and keeps the report. This loses no fraud protection: coordinates could be faked before too. The privacy notice and the store labels lose the **raw-coordinates** row, but **proximity stays a location row**: Apple and Google Play count data as collected once it leaves the device and is stored. `in_radius` + `distance_m` are stored, and are linked to the person while `user_id` is set (s8 correction, `STREAM-8-rules-check.md` A/B, commit 94d2461a). |
| R5 | Spam limits keyed on IP alone block real people behind hotel Wi-Fi / CGNAT | **Accepted, with a limit.** `abuse_key = hash(IP + 30-day salt)` for app and web alike, because the app sends no device id (s6 §4.1). Caps [to tune]: web 3/day per key, app 20/day per key, 1 per place + kind per key per day. Independence for `pendingReport` ("≥2 independent in 7 days") counts distinct `user_id` first, then distinct `abuse_key` among logged-out reports. **What is left:** one logged-out person on two networks can still look like 2 people. The harm stops at the "being checked" strip, because a fact never changes without a non-user source (§6.9 a). App Attest / Play Integrity → v1.1 **[verify]**. |

### 6.12 Planner data: Stream 4 proposal accepted (2026-12-03 · `_internal/planner/PROPOSAL-s2-legs-constraints.md`)
All five points of the proposal are in `db/schema/0001_init.sql`. That file is still an unapplied draft, so the changes go straight into it, and new subject areas get their own numbered file. Once D1 exists, every change becomes a new migration file.
1. **Terminals:** `terminals` + `terminal_i18n` · `legs.from_terminal/to_terminal` (NULL = province level). Pins follow MAP-DATA-POLICY: a checked OSM node or NULL.
2. **Combo tickets:** `legs.mode` gains `combo` · `longtail` · `taxi`, and `leg_segments` (seq, mode, terminals, minutes_max, operator).
3. **Leg columns:** `door_minutes` is documented as the **worst normal case**. New columns: `door_minutes_min` · `frequency` · `book_ahead` · `book_opens_days`, plus `leg_constraints`. `weather_risk` is **set by ingest** from linked `ferry-risk`/`monsoon` constraints with severity ≥ warn, never typed. `book_url` is deprecated in favour of offers (§6.13).
4. **Constraints:** `constraint_instances` (+ sources) per year · `per_year` · `planner_rule` · `risky` · scopes `leg:<id>` and `terminal:<id>`. A `per_year` constraint with no row for the trip's year is returned as `status: 'unannounced'` with `lastKnown`, never filtered out and never given guessed dates. `risky = 1` rows need confidence `high` and a human check before the API returns them as anything but "unknown".
5. **API:** `Leg`, `Constraint` and `Terminal` gain the fields listed in the proposal §5 as written. `GET /api/v1/legs?terminal=` added.
- **Proposal §6, place fields:** keep the place-file names, not new `facts.field` names. Use `visit.minutes`, which already exists (PLACE-SCHEMA §4), and the new **`hours.lastEntry`** ('HH:MM'). The checker accepts `lastEntry` and errors when it falls outside an opening window or is not a time (3 new must-fail tests).
- **Seeds:** `db/seed/terminals.json`, `db/seed/legs.json`, `db/seed/constraints.json`. **Stream 4 writes them**, with sources in the place-file source shape (id, type, tier, publisher, url, seenAt, postedAt, quote). **Stream 2 writes the ingest** when the first rows arrive. **Gate:** Stream 4 writes `check-planner-data.mjs` and imports `confidenceOf()` / `TTL` from `db/scripts/lib/confidence.mjs`, the same calculator the place checker uses, so confidence is never computed twice. TTL for `legs` / `constraints` is not set yet: Stream 4 proposes values and the owner confirms them.

### 6.13 Offers: Stream 7 proposal accepted (2026-12-03 · `_internal/revenue/OFFERS-SPEC-DRAFT.md`, commit 31a76f66)
DDL = `db/schema/0003_offers.sql` (partners · offers · offer_i18n), as proposed, plus two CHECKs:
- `url` may not contain `aid=` / `cid=` / `Allianceid=` / `__…__`, so a bare link is enforced by the database itself (R6).
- `price_from` requires `price_as_of` + `price_source` (R7).

Answers to the proposal §6:
1. **New file `0003_offers.sql`** (a new subject area). The planner changes went into `0001` because they extend tables that live there.
2. **Polymorphic `target_kind` + `target_id` accepted.** SQL cannot enforce it, so `ingest.mjs`'s self-check fails (exit 1) when a live offer points at a place / leg / province / checklist item that does not exist.
3. **Packs: yes for `place` and `leg` offers, filtered at pack-build time** to `partners.status = 'live'`, `app_use = 'allowed'`, `offers.status = 'live'` and `check_result in ('ok','redirected')`. `href` is stored already stamped / `/go/`-routed in the pack (the app never adds ids) with `checkedAt`. `price_from` is **not** in packs: a stale offline price is worse than none.
4. **Yes**: the ranking gate may also fail on any column in `places`, `facts`, `lists`, `list_items` that references `offers` / `partners` (by name `offer_id` / `partner_id` or by `REFERENCES offers|partners`).
- `Offer` (proposal §4) replaces `BookingOption` (§6.7) as its superset: `partner` becomes a plain string (a `partners.id`), and the order stays fixed A→Z by `partnerName`.
- **R9 by product as well as by partner** (s7, 2026-12-03): Klook is live and also sells insurance, so the hold is also on the product. `0003` CHECKs: an `insurance` partner must be `held`/`ended`, and an offer with `product_kind = 'insurance'` can only be stored `hidden`, whatever the partner. There is no lawyer (owner, 2026-12-03), so the hold stays until the owner lifts it on purpose. Lifting it = a new migration that changes both CHECKs.
- `db/seed/partners.json` (Stream 7, 11 rows) is loaded by ingest. Only the `partners` array is read; `_` keys are notes. An unknown key or a CHECK failure stops the ingest, and nothing is written.
- The ingest of offers (from content links + `place_external_ids` + `legs.book_url`) is Stream 2 backlog. Stream 7 owns the `partners` seed rows (`db/seed/partners.json`), because only it knows sign-up state and terms.

### 6.14 Account deletion: `DELETE /api/v1/me` + status by reference (2026-12-03 · asked by s8 for the privacy notice)
The privacy notice (s8, commit 62bf571f) promises that the consent record kept after deletion (§6.8, `consent_archive`) can be linked back only by a deletion reference **shown to the user**. These endpoints make that promise true.

```ts
// DELETE /api/v1/me (signed in; the app and the web deletion page both call this) → 202
interface DeletionReceipt {
  deletionId: string;        // the reference: 'del_' + 26 base32 chars (130 random bits) = deletion_requests.id
  requestedAt: string;       // ISO time
  dueBy: string;             // YYYY-MM-DD the notice promises [days: owner, in the notice]
  appleRevoked: boolean | null;   // null = no Apple sign-in · false = revoke failed → show "remove Thailandaddict in Apple ID settings"
  kept: { consentRecordUntil: string };   // YYYY-MM-DD = deletion + 3 years (consent_archive.purge_after)
}
// GET /api/v1/deletions/:deletionId (no sign-in: the account no longer exists) → 200
interface DeletionStatus { deletionId: string; state: 'received' | 'done'; dueBy: string; completedAt: string | null; }
```
- **The response is the only place the reference is given.** It is not emailed: the email is deleted with the account, and an email would tie the reference back to a person. The app (s6) and the web page (control room) must show it on the confirmation screen with **copy** and **share/save** buttons before the session ends, with one line: "keep this if you ever need to contact us about your data".
- Asking again while a request is open returns the **same** `deletionId` (one open request per user: unique index in `0100_user.sql`), so a double tap or retry does not make a second reference.
- **Sessions after the 202 (s6 question):** every session of the user is revoked at once with `revoked_reason = 'deletion'`. From then on the user's tokens get `401` on everything **except a retried `DELETE /me`**, which answers `202` with the same receipt. That way a response lost on the network can still be fetched, and nothing else can read or change data that is about to go. This works until the deletion runs (by `dueBy`). After that the sessions are gone with the user, and a retry gets `401 { error: 'account-deleted' }`. A session revoked by logout or for security never gets the receipt. The app saves the receipt before showing it (s6 §4.6), so the `401` case only matters if the response was lost and the deletion has already run. Then the app says the deletion is done and that no reference could be fetched.
- `GET /deletions/:id` returns status only, no personal data. Unknown id → `404`. The id is unguessable (130 bits), and the endpoint is rate-limited per `abuse_key` like reports.
- After the user is deleted, `consent_archive` rows carry this id; `deletion_requests` keeps it with `user_id` NULL.
