# Worker API v1 — read-only (DRAFT · design only, nothing deployed)

> Owner: Stream 2 · consumers: s6-app (React Native), s4-planner, s5-ai (MCP), the website later
> Data model: `db/schema/0001_init.sql` · place fields: `_internal/streams/PLACE-SCHEMA-v1.md`
> Status 2026-12-03: **contract proposal** — s6-app builds against mock JSON in these shapes. Changes after s6 starts are additive only, or go to `/api/v2`.

## 0. Ground rules
- Base: `https://thailandaddict.com/api/v1/…` (same Worker; new routes need a claim on `worker.js` + `audit-site.mjs isValidInternal` update — control room).
- **GET only.** Existing `POST /api/plan`, `/api/trips`, `/api/suggest`, `/api/email`, `/api/contact` stay as they are (not part of v1).
- `?lang=` one of `th en zh ru ko ja hi he ar` (default `en`). Text falls back to `en`, then `th`; each object says which locale it actually got (`"lang": "en"`). RTL is the client's job.
- Envelope: `{ "data": …, "meta": { "dataVersion": "2026-12-03.1", "lang": "en", "attribution": [ … ] }, "next": "<cursor>|null" }` · errors: `{ "error": { "code": "not_found", "message": "…" } }` with HTTP 400/404/429/500.
- Caching: `ETag` = dataVersion; `Cache-Control: public, max-age=300, stale-while-revalidate=86400`. The app should send `If-None-Match`.
- Pagination: `limit` (default 20, max 100) + opaque `cursor`.
- Rate limit: per-IP Workers rate-limit binding (like `RL_PLAN`), ~120 req/min [to tune].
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
