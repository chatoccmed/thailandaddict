# AI tool contract v0 (Stream 5 ↔ Stream 2)

> Draft 2026-12-03 · owner: Stream 5 (AI) · data owner: Stream 2 · status: **proposal, waiting for Stream 2 to agree before API v1 is locked**
> Tool files: `_internal/ai/tools/<name>.json` (`schema: "ai-tool/1"`) · checker: `node _internal/ai/tools/check-tools.mjs` (+ `--self-test` proves every rule turns red)

> **สรุปภาษาไทย:** AI เรียกข้อมูลผ่าน tool 8 ตัว ทุกตัวอ่านอย่างเดียว และห่อ endpoint ของ API v1 (`db/API-v1.md`) ไม่ต่อฐานข้อมูลตรง · ผลลัพธ์ทุกชิ้นมี id ให้อ้าง (`place:` `fact:` `guide:` `leg:` `constraint:`) เพื่อให้ validator ตรวจได้ว่าทุกตัวเลขในคำตอบมาจากข้อมูลจริง · ไฟล์นี้บอกว่า tool แต่ละตัวใช้ endpoint ไหน และ**ขอสาย 2 เพิ่ม 6 จุด** (§3) ที่ API v1 ยังไม่มี

## 1. Rules for every tool
- Read-only. No tool writes data, sends messages, opens a web page or returns a booking link.
- `strict: true`, `additionalProperties: false` on every object. Bounds (radius ≤ 50 km, ≤ 10 results, date ranges) are enforced in gateway code, because strict schemas do not support `minimum`/`maxLength`/… (claude-api skill, structured outputs limits).
- Fixed order in the `tools` array (alphabetical file order, `apiTools()` in `check-tools.mjs`) so the prompt-cache prefix never changes.
- `unknown` is returned as `null` + listed, never left out silently. Empty lists carry a `note`/`coverage` so the model can tell "nothing exists" from "we have no data".
- Results are built in the gateway from API v1 responses. The model never sees `href`, `isAffiliate` or partner prices (V6 + ranking independence).

## 2. Tool → API v1 map

| Tool | API v1 (`db/API-v1.md`) | Phase | Cite id it returns |
|---|---|---|---|
| `search_places` | #9 `/search` (query) · #4 `/places` (filters, `openAt`, `near`) · #10 `/nearby` | 1a/1b | `place:<placeId>` |
| `get_facts` | #6 `/places/:id/facts` + #5 `/places/:id` (labels) | 1a | `fact:<placeId>/<field>` |
| `get_hours` | #5 `/places/:id` (weekly + exceptions → computed for the date) · #11 `/places/:id/open?at=` | 1a/1b | `fact:<placeId>/hours` |
| `get_legs` | #12 `/legs?from=&to=` | 1c | `leg:<legId>` |
| `check_constraints` | #13 `/constraints?scope=&from=&to=` | 1c | `constraint:<id>` |
| `estimate_budget` | #5 `/places/:id` price block, summed in the gateway (no new endpoint) | 1a | `fact:<placeId>/price` |
| `booking_options` | #17 `/places/:id/booking` (gateway keeps the links) | 1b | — (actions only) |
| `get_verified_guidance` | #20 `/info?topic=` · `/info/:id` · #14 `/entry-rules` | 1a | `guide:<docId>` · `guide:<docId>#<key>` |

**Stream 2's MCP list** (`get_place`, `list_rankings`) is for outside agents. The AI gateway does not need them: `get_facts` covers `get_place`, and rankings are editorial (the concierge links to a list page instead of re-ranking). Stream 5 needs nothing extra from the MCP server.

## 3. Asks to Stream 2 (all additive to API v1)

| # | Ask | Why the AI needs it | Where |
|---|---|---|---|
| A1 | **A stable `factId` on `FactRecord`** (proposal: `<placeId>/<field>`, e.g. `nan-see-wat-phumin/hours`) | The validator checks that every number in an answer comes from a fact the block cites (V2/V3). Without an id the model has nothing to cite. If the field path is already unique per place, the gateway can build it itself — then just confirm it is stable across ingests. | `FactRecord` §2 |
| A2 | **`stale` on `FactRecord`** (already on `Verification`) | The model must say "may be out of date" per fact. | `FactRecord` §2 |
| A3 | **`meta.coverage: full\|partial\|none` on `/constraints` and `/legs`** | An empty list today can mean "no closures" or "we never collected data for this park". The AI must not say "Similan is open in June" because a list came back empty. | #12, #13 |
| A4 | **`/search` accepts the same filters as `/places`** (`category`, `halal…=yes`, `openAt`, `near`, `radius`) | One tool call for "halal restaurant open now near me" instead of two. If not, the gateway calls both and intersects — fine, just slower. | #9 |
| A5 | **`legacy-unsourced` facts come back as `confidence: "unknown"` with `value` kept** | The gateway turns them into `null` for the model. Please confirm the API does not drop them (the app may still show them with a warning). | #6 |
| A6 | **InfoDoc topics**: is there a `safety` topic, or does safety live in `scams` + `emergency`? | Tool enum is `entry health emergency scams money transport` (copied from §6.2). | #20 |

Nothing here blocks Stream 6's mock layer: all asks add fields or params.

## 4. What the gateway does with results (Stream 5 code, later)
- Records every id it hands to the model in a per-conversation `seen` set → the validator's V2 ("cite only what you saw") checks against it.
- Turns `410 moved` into `moved: "<newId>"` and lets the model call again (max tool rounds 6, `limits.json`).
- Drops `low`-confidence facts from risky topics (V4) and passes `verification` through so the UI badge matches the API rule (API-v1 §3.3).

## 5. Open points
- `get_legs` and `check_constraints` stay empty until Stream 4's seed data (`STREAM-4-planner.md` §4) is ingested. Until then they return `coverage: "none"` and the eval questions in category C/G expect "could not check".
- `estimate_budget` stays in Stream 5 code (pure function over PlaceDetail.price). Stream 4 may reuse it for V13 (budget as a range).
