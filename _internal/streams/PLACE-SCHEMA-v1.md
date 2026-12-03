# PLACE-SCHEMA v1: structured data for each "place" (Stream 2 ↔ Stream 1)

> v1 · 2026-12-03 · owner: Stream 2 (data and verification) · main users: Stream 1 (content, Nan pilot), Streams 4/5/6 (planner, AI, app)
> Status: **v1 agreed** = a merge of the Stream 2 draft and Stream 1's proposal (2026-12-03, see §11) · `schema: "place/1"`
> Source rules = `_internal/VERIFICATION-POLICY.md` · coordinate rules = `_internal/MAP-DATA-POLICY.md` · tag vocabulary = `_internal/PLACE-TAGS-SPEC.md`

> **สรุปภาษาไทย:** ทุกสถานที่ (ร้าน คาเฟ่ ที่เที่ยว ช็อป ที่พัก ที่เที่ยวเด็ก) มีไฟล์ข้อมูล 1 ไฟล์ที่ `_internal/places/<จังหวัด>/<id>.json` แยกจากร้อยแก้ว · หน้าเว็บใส่แค่ `placeId` · ทุกค่า (สถานะ เวลาเปิด ราคา พิกัด ตัวกรองฮาลาล/มังสวิรัติ/เด็ก/รถเข็น) ต้องชี้ไปที่แหล่ง · ไม่รู้ = ไม่ใส่ หรือ "unknown" · ระดับความมั่นใจคำนวณด้วยโค้ด ไม่ใช่คนเขียน · เว็บแสดงผลเหมือนเดิม

---

## 0. Principles

1. **One file per place, separate from the prose** — `_internal/places/<province>/<place-id>.json`
   - The page JSON (TH and every translation) adds just **one field: `"placeId": "<id>"`** at the top level. The prose is written exactly as before.
   - Why a separate file: re-checking hours or prices edits only the place file, never the prose or the 9 language twins (no drift between twins) · parallel agents write separate files and never conflict (one shared JSONL per province would conflict) · ingest and the checker read a small file · a place with no page yet (list cards in step 2) can still have a file.
   - Websites render unchanged: `schemas.mjs` does not reject `placeId`, and no layout reads it yet.
2. **Unknown = leave it out.** Fields with no source stay empty; a 3-state field defaults to `"unknown"`. Never guess.
3. **Every value has evidence.** Each value points at `sources[]` with `src: ["s1","s2"]`. One source can back several fields (the venue's FB gives hours and status) without being repeated.
4. **Writers never set confidence.** Deterministic code (`db/scripts/check-place.mjs`, from Stream 2) computes it from the sources under VERIFICATION-POLICY §2 and writes it back. If a writer sets it, the checker recomputes it and flags a mismatch.
5. **Facts are language-neutral.** Only short labels are translatable (`name` `address` `district` `zone` `hoursNote` `note`), stored as `{th,en}`. Stream 3 adds other languages to the same object later (`{th,en,zh,…}`).
6. **Google is never a source of a value** (ToS §3.2.3). Store only `googlePlaceId`, so the app can open Google live.

---

## 1. The place file: full spec

**Every value in the example is made up (format only). Do not copy it.**

```jsonc
// _internal/places/nan/nan-cafe-example-garden.json
{
  "schema": "place/1",

  // ── identity ─────────────────────────────────────────────
  "id": "nan-cafe-example-garden",     // required · fixed for life (§2)
  "category": "cafe",                  // required · eat | cafe | see | shop | stay | kids (§3)
  "subcategory": "garden-cafe",        // optional · controlled vocabulary §3.1
  "province": "nan",                   // required · hub slug, same as the page's `cluster`
  "district": { "th": "<อำเภอ>", "en": "<district>" },
  "zone":     { "th": "<ย่าน>", "en": "<zone>" },        // the zone label already used for map grouping
  "name":     { "th": "<ชื่อไทย>", "en": "<English name>", "local": null },   // th+en required
  "address":  { "th": "<ที่อยู่ตามแหล่ง>", "en": "<…>" },   // as the source writes it, no invented numbers
  "pages":    { "th": "<slug TH>", "en": "<slug EN>" },      // deep pages that carry "placeId" (filled when they exist)
  "method":   "desk",                  // how the whole place was checked: desk | owner-reply | field | user-report (a field can override)

  // ── status ─────────────────────────────────────────────
  "status": { "v": "open", "src": ["s1","s2"] },   // open | temporarily-closed | closed | unknown · closed = risky topic, needs ≥2 sources

  // ── coordinates (only when verified) ─────────────────────
  "geo": {
    "lat": 18.00000, "lng": 100.00000,             // ≥5 decimal places
    "precision": "poi",                            // poi = the place's own node/building/entrance · site = area-weighted centroid of the place's own polygon (parks, large sites)
    "via": "osm",                                  // osm | overpass | nominatim | mapillary | venue | field
    "osm": "node/<id>",
    "src": ["s3"]
  },
  // No verified coordinates → omit geo entirely. road / area / district or province centre = forbidden (MAP-DATA-POLICY)

  // ── opening hours ───────────────────────────────────────────
  "hours": {
    "weekly": [
      { "d": ["mon","tue","wed","thu","fri"], "open": "08:00", "close": "17:00" },
      { "d": ["sat","sun"], "open": "08:00", "close": "18:00" }
    ],
    "closedDays": ["wed"],                         // closed every Wednesday (may repeat weekly, for clarity)
    "lastEntry": "16:30",                          // optional · last admission, from a source (sights/parks) · must fall inside every weekly window · added 2026-12-03 for the planner (s4)
    "note": { "th": "<เช่น ปิดหน้าฝน>", "en": "<e.g. closed in rainy season>" },
    "src": ["s1"]
  },
  // d = an array of days (not "mon-fri"; strings are parsed wrong) · close < open = past midnight · 24 h = "00:00"→"24:00"
  // A source that says only "open daily" with no times → no hours; write that in note, src as usual

  // ── price ───────────────────────────────────────────────
  "price": {
    "level": 2,                                    // 1–4 (§4)
    "min": 60, "max": 180, "currency": "THB",
    "per": "drink",                                // person | drink | entry | night | item | hour
    "entry": { "thai": 20, "foreigner": 100, "child": 0, "note": { "th": "…", "en": "…" } },   // see/kids entry fee
    "src": ["s1"]
  },

  // ── traveller filters: 3 states, 'yes' | 'no' | 'unknown' (default unknown) ─
  "filters": {
    "halal":       { "v": "unknown" },
    "vegetarian":  { "v": "yes", "src": ["s2"], "note": { "th": "…", "en": "…" } },
    "vegan":       { "v": "unknown" },
    "kidFriendly": { "v": "unknown" },
    "accessible":  { "v": "unknown" },            // = wheelchair (§5)
    "petFriendly": { "v": "unknown" }
  },

  // ── practical (3 states, same format as filters) ─────────────────
  "practical": {
    "parking":     { "v": "yes", "src": ["s2"] },
    "reservation": { "v": "no" },                 // yes = reservations taken · no = not taken · or "recommended"
    "englishMenu": { "v": "unknown" },
    "cashOnly":    { "v": "unknown" }
  },

  // ── food and visit (optional, by category) ─────────────────────
  "food": {                                        // eat / cafe
    "cuisine":  { "th": "<…>", "en": "<…>" },
    "foodType": "<same vocabulary as foodType on the ranked cards>",
    "mustOrder": [{ "th": "<…>", "en": "<…>" }],
    "src": ["s2"]
  },
  "visit": {                                       // see / kids / shop
    "minutes": 60,
    "bestTime": { "th": "…", "en": "…" },
    "src": ["s4"]
  },

  // ── contact / booking / external ids ─────────────────────────
  "contact":  { "phone": "+66…", "website": null, "facebook": "https://www.facebook.com/<page>", "instagram": null, "line": null },
  "bookable": { "klookUrl": null, "agodaHid": null, "bookingUrl": null, "tripUrl": null },   // bare URLs; affiliate id is stamped at render (affiliate.ts / worker /go/b)
  "externalIds": { "osm": "node/<id>", "wongnai": null, "michelin": null, "cicot": null, "googlePlaceId": null },

  // ── images ─────────────────────────────────────────────
  "media": [ { "src": "<R2 path>", "alt": "…", "credit": "…", "creditHref": "…", "license": "CC BY-SA 4.0" } ],
  "social": { "igPost": null, "fbPage": null },   // embeds, same as on the ranked cards

  // ── sources (the heart of it all) ─────────────────────────────
  "sources": [
    { "id": "s1", "type": "facebook", "tier": "A", "publisher": "<venue>-fb",
      "url": "https://www.facebook.com/<page>/posts/<id>", "seenAt": "2026-12-05", "postedAt": "2026-11-20",
      "quote": "<the source's own words, verbatim, ≤25 words>", "supports": ["hours","status","price"] },
    { "id": "s2", "type": "review-site", "tier": "F", "publisher": "wongnai",
      "url": "https://www.wongnai.com/<…>", "seenAt": "2026-12-05",
      "quote": "<…>", "supports": ["status","filters.vegetarian","practical.parking","food"] },
    { "id": "s3", "type": "osm", "tier": "D", "publisher": "osm",
      "url": "https://www.openstreetmap.org/node/<id>", "seenAt": "2026-12-05",
      "quote": "amenity=cafe name=<…>", "supports": ["geo"] }
  ],

  // ── check results: written by check-place.mjs (writers leave these out) ──
  "verifiedAt": "2026-12-05",          // set by writer = the day you actually finished checking sources (never ahead or backdated)
  "confidence": "medium",              // ← checker = lowest of status/hours/price that exist (geo is judged by MAP-DATA-POLICY, reported in fieldConfidence only)
  "fieldConfidence": { "status": "high", "hours": "medium", "geo": "medium", "price": "low" },   // ← checker
  "fieldVerifiedAt": { "status": "2026-12-05", "hours": "2026-12-05" }                         // ← checker (from sources' seenAt)
}
```

**Required** (checker fails without them): `schema` · `id` · `category` · `province` · `name.th` · `name.en` · `status` · `sources` (≥1) · `verifiedAt`
**Everything else is optional.** Fill in what has a source.
**Badge** = `confidence` (lowest of status/hours/price) + date = the **oldest** `fieldVerifiedAt` among those fields + number of independent publishers. `verifiedAt` stays the writer's own check date. Geo is excluded from the page level because coordinates have their own acceptance rules (MAP-DATA-POLICY); a single OSM node would otherwise pull every page down to `low`.

### 1.1 `sources[]` field by field
| Field | Meaning |
|---|---|
| `id` | `s1`, `s2`… unique within the file |
| `type` | `official-site` · `facebook` · `instagram` · `line` · `gov` · `operator` · `michelin` · `cicot` · `jci` · `venue-reply` · `field-check` · `user-report` · `ota-feed` · `osm` · `mapillary` · `review-site` · `blog` · `news` |
| `tier` | A–F per VERIFICATION-POLICY §3 (A origin · B field · C partner · D open maps · F reviews/news) · **E (Google) is not allowed as a source of a value** |
| `publisher` | **The independence key.** Sources with the same publisher count as 1 (several OTAs on the same hotel feed = 1 · several news sites citing one announcement = the announcing agency) |
| `url` | Direct link to the page where the value appears |
| `seenAt` | The date you actually opened it, `YYYY-MM-DD` |
| `postedAt` | The source's own post/update date, if visible. **When present, it decides how old the evidence is** (re-reading a 2025 review today does not make it fresh) |
| `quote` | ≤25 words, original language, verbatim |
| `supports` | Fields this source confirms: `status` `geo` `hours` `price` `filters.halal` `practical.parking` `food` `visit` … |
| `method` | (optional) override the place's `method` for this source: `owner-reply` · `field` · `user-report` |

A field that has a value but no `src` → the checker gives it `unknown` (not shown as verified).

**Social posts as proof of "open" (`status`):** a venue's FB/IG/LINE counts for `status` **only with `postedAt`** (a dated post inside the 180-day window); an undated page is not counted, because an abandoned page still exists. Point `url` at **the post's permalink**, not the page root, so anyone can re-check the date. `quote` = the first words of that post; if the post has no text (photo only), the page name is accepted, because the permalink + `postedAt` carry the evidence.

**Sources of a pin (`geo.src`):** only `osm` · `mapillary` · the venue's own channels (`official-site`, `facebook`, `instagram`, `line`, `venue-reply`) · `field-check` · `gov`. Review sites, blogs, news and OTA pages are **not** pin sources (their maps are usually someone else's, often Google, data). The checker rejects them.

**Validity windows** (age from `postedAt`, else `seenAt`): status 180 days · hours 90 · price 90 · filters/practical 365 · food/visit 730 · geo none. The last three are placeholders until the owner sets them.

---

## 2. `id`: rules
- Format: `<province>-<category>-<kebab-case English name, ≤40 chars>`, e.g. `nan-cafe-<name>`, `nan-see-wat-phumin`. No country prefix: the brand covers Thailand only, and the province already makes it unique.
- **Set once, never changed or reused.** If a shop is renamed, its slug changes or its category moves, the id stays (D1 ties everything to the id; the file name = the id).
- On a clash, append `-2` or `-<district>` · branches = separate ids
- **Hotels that already have a review:** id = `stay-` + the review slug minus `review-`; ingest builds these automatically (nothing to backfill) · **new hotel reviews:** create a place file + `placeId` like other categories
- The checker verifies the id is unique across the repo and matches the file name

## 3. `category` (6 values = the app's main filter buttons)
| Value | For | Mapping from Stream 1's kind |
|---|---|---|
| `eat` | restaurants · street food · food markets | restaurant |
| `cafe` | cafés · bakeries · dessert shops | cafe |
| `see` | sights · temples · museums · nature · viewpoints · activities | attraction |
| `shop` | markets · walking streets · malls · souvenirs · crafts | (new) night market where people go to shop |
| `stay` | every kind of lodging | hotel |
| `kids` | places built for children (water parks, zoos, farms, children's museums) | attraction with a kids focus · ordinary sights children can visit = `see` + `filters.kidFriendly` |

### 3.1 `subcategory` (v1 vocabulary · to add a value, tell Stream 2 and add it to this table)
- eat: `northern-thai` `isan` `southern-thai` `central-thai` `seafood` `noodle` `streetfood` `vegetarian` `halal` `international` `fine-dining` `buffet` `night-market-food`
- cafe: `specialty-coffee` `bakery` `dessert` `view-cafe` `garden-cafe` `tea`
- see: `temple` `museum` `nature` `waterfall` `viewpoint` `park` `beach` `island` `cave` `historic` `activity` `community`
- shop: `night-market` `market` `walking-street` `mall` `souvenir` `handicraft` `local-product`
- stay: `hotel` `resort` `hostel` `homestay` `villa` `apartment`
- kids: `water-park` `zoo` `aquarium` `play-center` `farm` `science`

`tags` (PLACE-TAGS-SPEC) **stay on the page JSON's top level as now** (gen-feeds reads them there). Ingest reads tags from the page with `placeId` and merges them in.

## 4. `price.level`
| level | eat/cafe (per person) | stay (per night) | see/kids (foreigner entry) |
|---|---|---|---|
| 1 | < ฿150 | < ฿1,000 | free – ฿100 |
| 2 | ฿150–400 | ฿1,000–2,500 | ฿101–300 |
| 3 | ฿401–1,000 | ฿2,501–6,000 | ฿301–1,000 |
| 4 | > ฿1,000 | > ฿6,000 | > ฿1,000 |
Prices are always shown as a **range + date** · if the source gives a level but no figures, set only `level` + `src`.

## 5. Definitions of the 3-state values (must be the same on every page, or the app's filters lie)
| Field | `yes` needs this evidence | `no` | Not allowed |
|---|---|---|---|
| `halal` | **CICOT certification** (name found in the CICOT database → put it in `externalIds.cicot`) or a provincial Islamic Committee certificate seen in a tier-A source · "no pork" only = `unknown` + note | source says pork or alcohol is served | **Risky topic:** not shown as yes in the app until it is high + human-checked |
| `vegetarian` | ≥1 vegetarian/jay dish the source names | source says there are none | don't infer it from "has vegetables" |
| `vegan` | the source says vegan explicitly | — | don't treat jay/vegetarian as vegan |
| `kidFriendly` | source mentions high chairs / kids' corner / kids' menu / stroller-friendly paths / kids' activities / no age limit and not dangerous (sights) | age limit / bar / dangerous paths | don't infer it from photos with children |
| `accessible` | step-free entrance or ramp **and** a wheelchair-accessible toilet (entrance only → `unknown` + note) | stairs only | **Risky topic**, same as halal |
| `petFriendly` | source says pets are allowed | source says no pets | — |
| `practical.*` | source says so directly | source says the opposite | — |

`unknown` shows in the app as "Unknown". The place is not hidden, and a filter matches only `yes`.

## 6. What each category **should** find (checker warns, does not fail)
| Category | Should have |
|---|---|
| eat / cafe | status · hours · price · all filters (unknown is fine) · food.mustOrder · practical.reservation |
| see / kids | status · hours · price.entry · visit.minutes · filters.kidFriendly · filters.accessible |
| shop | status · hours (markets: the days they run) · price.level |
| stay | status · bookable.agodaHid · geo · price.level |

## 7. Linking "ranking" pages and "deep" pages
- Each card in a top-10 page (`restaurant` block) **adds `placeId`**. List → place joins on that field.
- The facts live in **the place file only**. Old cards keep their `hours`/`halal`/`veg`/`lat`/`lng` (no need to delete them), but **on conflict the place file wins** and the checker reports which card to fix.
- Rank belongs to the list, not the place → D1 `list_items`
- `pageHref` on cards (a link to the deep page) = Stream 1 asks the control room for the schema/layout change. Not part of this spec.

## 8. Legacy data: how it is ingested (Stream 1 does not backfill)
| Old data | Goes into D1 as |
|---|---|
| `restaurant` block: `hours` (string) · `halal`/`veg` (boolean) · `priceRange` · `lat/lng` | a fact with `confidence = unknown`, `method = legacy-unsourced` → **kept but shows no badge and is not used by filters** until it has a source · old `halal:true` does **not** become `yes` |
| hotel review `lat/lng` + `_internal/hotel-coords.json` | geo fact · `poi` only becomes a pin |
| `pin-fixes.json` / `pin-keeps.json` | `fact_events` (history of coordinate checks) |
| Agoda feed `hid` | `externalIds` + a tier-C source "bookable = still open" |
| `entry-rules.json` | `country_rules` (the file stays the source + its gate keeps running) |

## 9. Stream 1 workflow for each new deep page
1. Research → write `_internal/places/<province>/<id>.json` (sources first, then values that point at them)
2. Write the TH/EN page as before + add `"placeId": "<id>"` at the top level · add `placeId` to the card in the ranking page
3. Run `node db/scripts/check-place.mjs _internal/places/<province>/` (Stream 2 delivers it next). Before that, write to this spec; files written earlier still count.

## 10. Changing the spec
New optional fields = record them in §11 and add them (still `place/1`) · changing a meaning, deleting a field or making one required = `place/2` + a script to convert existing files

## 11. Record of agreements
| Date | Who | Topic |
|---|---|---|
| 2026-12-03 | s2-data | v1 draft (inline `place` block) sent to s1-content |
| 2026-12-03 | s1-content | sent its proposal: kind restaurant/cafe/attraction/hotel, facts[] inline, asked id format / inline vs sidecar / who sets confidence |
| 2026-12-03 | s2-data | **merged into v1:** • **sidecar per place** `_internal/places/<province>/<id>.json` (not a province JSONL, which parallel agents would conflict on) + pages carry `placeId` • id = `<province>-<category>-<name>` • category stays 6 values (eat/cafe/see/shop/stay/kids) because the owner wants shop + kids lists; s1's kind maps per §3 • sources[] + `src` per field instead of facts[] with repeated sources (maps straight onto D1 `sources`/`fact_sources`) • adopted from s1: zone · pages(slug) · method · `temporarily-closed` · precision `site` (polygon centroid of the place itself) · per `drink` · entry.note · food{cuisine,foodType,mustOrder} · vegan · petFriendly · practical{parking,reservation,englishMenu,cashOnly} · bookable · media · social · page-level verifiedAt = oldest / confidence = lowest • confidence = computed by the checker only (both sides agree) • 3 states = string `yes/no/unknown`, not boolean |
| 2026-12-03 | s1-content | **accepted v1 as written.** Deep pages: `articles`(+`-en`) type `food` for eat/cafe (`restaurant-<name>-<city>`, `cafe-<name>-<city>`), type `attraction` for see/kids; hotels stay in `reviews`. No new fields needed now. Expected in Nan: status/hours/price mostly medium (venue FB, Fine Arts Dept, DNP); geo ≈ half (own OSM node only); halal/accessible/pet/englishMenu/cashOnly/vegan mostly unknown. First files: `_internal/places/nan/nan-cafe-*.json` |
| 2026-12-03 | s2-data | checker detail: page-level confidence/date exclude geo (see §1) · TTL per field in `db/scripts/check-place.mjs` |
| 2026-12-03 | s2-data | after the first 2 real Nan files: source type `blog` added · evidence age from `postedAt` · social sources prove `status` only when dated (s1 asked) · review sites rejected as pin sources · food/visit window 730 days |

## 12. What Stream 2 delivers
1. `db/scripts/check-place.mjs`: required fields · vocabulary · `src` points at sources that exist · quote ≤25 words · no future dates · geo is `poi`/`site` and passes check-coords rules · id = file name · placeId on pages/cards exists · computes confidence per the policy · **proven to fail on bad examples before use**
2. A real Nan fixture after Stream 1 sends its first file
3. Ingest `_internal/places/**` + legacy → D1 (`db/schema/0001_init.sql`)
