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
    weekly: { d: ('mon'|'tue'|'wed'|'thu'|'fri'|'sat'|'sun')[]; open: string; close: string }[];
    exceptions?: { from: string; to: string; closed: boolean; open?: string; close?: string; note?: string }[];
    note?: string; verification: Verification;
  };
  price?: { level?: 1|2|3|4; min?: number; max?: number; currency: 'THB';
            per?: 'person'|'night'|'entry'|'item'|'hour';
            entry?: { thai?: number; foreigner?: number; child?: number };
            verification: Verification };
  filterNotes?: Partial<Record<'halal'|'vegetarian'|'vegan'|'kids'|'accessible'|'pets', string>>;
  zone?: string;
  contact?: { phone?: string; website?: string; facebook?: string; instagram?: string; line?: string };
  practical?: { parking?: Tri; reservation?: Tri|'recommended'; englishMenu?: Tri; cashOnly?: Tri };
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
Namespace decided: **`/api/v1/auth/*`, `/api/v1/me/*`, `POST /api/v1/reports`**, i.e. the same v1 contract version with its own DB (`ta_user`) and its own rate limits, not a v2. Tables as listed by s6 (users · sessions with hashed refresh tokens · encrypted provider token only if Apple revoke-on-delete requires it [verify] · append-only consents · saved_places + trips synced by `since` + tombstones · reports → `review_queue` · deletion_requests + log; v1.1 trip_members, push_tokens, wallet_items/expenses). Wallet and expenses stay on the device in MVP. DDL = `db/schema/0100_user.sql` (Stream 2 backlog). **No write endpoint goes live before the owner approves the privacy notice (PDPA).**
