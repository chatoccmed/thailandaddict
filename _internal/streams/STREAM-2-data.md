# สาย 2 · ข้อมูลและการตรวจสอบ (Data Platform & Verification) — แฟ้มงานสด

> ห้องหลัก: s2-data · เริ่ม 2026-12-03 · แผนแม่ = `DEVELOPMENT-PLAN-v5-travel-app.md` §D §E §H Phase 1 · การแบ่งสาย = `WORKSTREAMS-PLAN-2026-12.md`
> 👉 **คนมาทำต่อ (Claude คนละบัญชี) อ่าน `STREAM-2-HANDOFF.md` ก่อน** — บันทึกงาน · แนวทาง · แผนถัดไป
> กฎ: `VERIFICATION-POLICY.md` (แหล่ง/confidence) · `MAP-DATA-POLICY.md` (พิกัด) · `CLAUDE.md`

## 1. หน้าที่ (charter)
ทำให้ข้อมูลทั้งหมดของ ThailandAddict **เรียกใช้ได้ด้วยโปรแกรม และพิสูจน์ได้ว่าจริง** — เพื่อให้แอป (สาย 6), planner (สาย 4) และ AI (สาย 5) อ่านจากแหล่งเดียวกัน
- **เป็นเจ้าของ:** โครงข้อมูล place/fact/source (`PLACE-SCHEMA-v1.md`) · D1 schema + ingest (`db/`) · Worker API v1 + MCP (ออกแบบ; โค้ดใน `worker.js` ต้อง claim) · Verification Engine (ตัวตรวจ deterministic + gate รอบอายุ + คิวคน) · ข้อมูล legs / constraints / hours · offline pack ต่อจังหวัด
- **ไม่ทำ:** เขียนเนื้อหา (สาย 1) · หน้าจอแอป (สาย 6) · build / deploy / push / wrangler (ห้องควบคุม)
- **เส้นแดง:** เว็บต้อง render เหมือนเดิมทุกไบต์ระหว่างย้ายข้อมูลเข้า D1 · ไม่เก็บ/วิเคราะห์ข้อมูล Google · ไม่เดาพิกัด · ค่าไม่มีแหล่ง = unknown · ข้อมูลผู้ใช้แยก DB

## 2. Backlog Phase 1 (เรียงตามลำดับทำ)
| # | งาน | ผลงาน | ขึ้นกับ | สถานะ |
|---|---|---|---|---|
| 1 | PLACE-SCHEMA v1 — ตกลงกับสาย 1 ก่อนนำร่องน่าน | `_internal/streams/PLACE-SCHEMA-v1.md` (sidecar `_internal/places/<prov>/<id>.json`) | — | ✅ s1 ยอมรับแล้ว (§11) |
| 2 | D1 DDL ร่าง (content DB) | `db/schema/0001_init.sql` (ทดสอบกับ SQLite 3.51 ในเครื่องแล้ว) | — | ✅ ร่าง |
| 3 | API v1 สัญญา + shapes ให้แอปทำ mock | `db/API-v1.md` | — | ✅ s6-app ยืนยันว่าครอบคลุมครบ (รวม §6 · c19d9609) |
| 4 | `check-place.mjs` — ตัวตรวจบล็อก `place` + คำนวณ confidence แบบ deterministic · พิสูจน์ว่าแดงด้วยตัวอย่างผิด | `db/scripts/check-place.mjs` + `test-check-place.mjs` · ตัวคำนวณ confidence/TTL/วันตรวจซ้ำ แยกเป็น `db/scripts/lib/confidence.mjs` (ใช้ร่วมกับ ingest และ gate ของสาย 4) | #1 | ✅ 2026-12-03 · เพิ่ม `hours.lastEntry` + คีย์แปลกใน hours = error (เทส 77) · ยังไม่อยู่ใน build gate |
| 5 | zod schema ของ `place` (optional) เพิ่มใน `astro/src/lib/schemas.mjs` | patch + claim | #1, ห้องควบคุม | ⏳ |
| 6 | ingest v0: repo JSON → ไฟล์ SQLite ในเครื่อง (ไม่แตะ Cloudflare) — reviews→stay places, restaurant blocks→eat places (legacy-unsourced), hotel-coords/pin-fixes/pin-keeps→geo facts+events, entry-rules→country_rules, lists/list_items | `db/scripts/ingest.mjs` → `db/out/ta_content.sqlite` (gitignored) + `test-ingest.mjs` (21 กรณี) | #2 | 🟡 2026-12-03 ส่วนแรกเสร็จ: `_internal/places` (น่าน 29 ที่) + รายการจัดอันดับที่มี placeId · ที่เหลือ (โรงแรม, pin-fixes, entry-rules, moves, ชื่อ 7 ภาษา) = HANDOFF §3 ลำดับ 4 |
| 7 | mock fixture จาก ingest จริง (น่าน) ให้ s6-app — ข้อมูลจริงจาก repo ไม่ใช่ข้อมูลแต่ง | `db/scripts/export-mock.mjs` → `db/mock/nan/` (99 ไฟล์ th+en) + `test-export-mock.mjs` (ตัวตรวจรูปร่างตาม API-v1) | #6 | ✅ 2026-12-03 (`b02d0401`) |
| 8 | gate รอบอายุ (hours 90 วัน · status 180 · ราคา 90 · เรือ/ฤดู 30) แบบเดียวกับ check-entry-rules — เตือนก่อน แดงเมื่อสาย 1 ใช้บล็อก place แล้ว | `db/scripts/check-freshness.mjs` + เทส 9 กรณี | #4 | ✅ 2026-12-03 (`b2fbac15`) เตือนอย่างเดียว · `--strict` แดงเมื่อ owner สั่ง |
| 9 | Worker API v1 (1a) — โค้ดเป็นโมดูลแยก `db/worker/api-v1.js` ให้ `worker.js` import แค่บรรทัดเดียว (ลดการชนไฟล์ core) | โมดูล + เทส local (`wrangler dev` ไม่ต้อง deploy — ถามห้องควบคุมก่อนรัน) | #6, D1 สร้างแล้ว | ⏳ |
| 10 | สร้าง D1 `ta_content` บนบัญชี chatoccmed + binding ใน `wrangler.jsonc` | — | **owner พิมพ์ OK + ห้องควบคุมทำ** | ⏳ |
| 11 | badge "ยืนยันจาก N แหล่ง · วันที่" บนเว็บ (layout) | patch layout + claim | #4, #6 | ⏳ |
| 12 | offline pack ต่อจังหวัด (SQLite บน R2) + `/packs` | `db/scripts/build-pack.mjs` | #6, #9 | ⏳ |
| 13 | constraints.json (อุทยานปิด มรสุม หมอกควัน เทศกาล วันหยุด) — ทุกแถวมีแหล่งทางการ | ข้อมูล + gate | — (ทำคู่ได้ · ห้องย่อย Sonnet) | ⏳ |
| 14 | legs ~300 ขา (รถไฟ บขส. เรือ สายการบิน) | ข้อมูล + แหล่ง | — (ห้องย่อย Sonnet) | ⏳ |
| 15 | hours 500 จุดยอดนิยม (จากแหล่ง A เท่านั้น ไม่ใช่ Google) | facts | #4 | ⏳ |
| 16 | MCP server (tools ตาม v5 §H) | `db/worker/mcp.js` | #9 | ⏳ |
| 17 | คิวตรวจโดยคน (review_queue) — เริ่มเป็นไฟล์ markdown รายสัปดาห์ให้ owner/ผู้ตรวจ | รายงาน | #4 | ⏳ |

| 18 | ข้อเพิ่มจาก s6-app (API-v1 §6): `/fx` (อ่านเงื่อนไข ธปท.+ECB ก่อน) · `/info` emergency/scams/health เป็น block JSON (สาย 1 เขียน) · `/moves` + ตาราง `place_moves` · รูป `variants` (ต้องเลือกวิธี resize) · `/meta` flags/notices · pack format + country pack | API-v1 §6 | — | 🟡 สัญญาแล้ว ยังไม่ทำ |
| 19 | DDL `ta_user` (`db/schema/0100_user.sql`) ตาม s6 §4.4 — ยังไม่เปิดใช้จนกว่า owner อนุมัตินโยบายความเป็นส่วนตัว | DDL + `test-user-schema.mjs` (15 กรณี) | s6-app | ✅ ส่วน MVP ครบ 2026-12-03 (`3f97a572`) · v1.1 (trip_members · push_tokens · wallet/expenses) ยังไม่ทำ |
| 21 | **planner data ตามข้อเสนอสาย 4** — terminals · leg_segments · constraint_instances ฯลฯ | DDL ใน `0001` + API-v1 §6.12 | สาย 4 | 🟡 DDL+สัญญาเสร็จ 2026-12-03 (`becc2b7c`) · รอสาย 4 เขียน seed `db/seed/*.json` → สาย 2 เขียน ingest |
| 22 | **offers/partners ตามข้อเสนอสาย 7** | `0003_offers.sql` + API-v1 §6.13 | สาย 7 | 🟡 DDL+สัญญาเสร็จ 2026-12-03 · เหลือ ingest offers จากลิงก์ในเนื้อหา + `db/seed/partners.json` (สาย 7) |
| 20 | ข้อมูลแผนสำเร็จรูป (itineraries) — สาย 4 เป็นเจ้าของโมเดล สาย 2 เก็บ+เสิร์ฟ+ตรวจว่าทุกจุดชี้ placeId จริง | `/itineraries` | สาย 4 | ⏳ |

ลำดับเหตุผล: #1 ปลดล็อกสาย 1 → #4 ทำให้สเปกบังคับได้ → #6 พิสูจน์ว่าข้อมูลเดิมเข้า D1 ได้โดยไม่ต้องใช้ Cloudflare → #7 ทำให้แอปมีข้อมูลจริงให้ทดสอบ → #9/#10 ขึ้นจริง

## 3. ความพึ่งพา
- **รับจาก:** สาย 1 (หน้าเจาะลึกที่มีบล็อก `place`) · ห้องควบคุม (claim ไฟล์ core, สร้าง D1, deploy) · owner (งบ, ยืนยันสร้าง resource)
- **ส่งให้:** สาย 6 (API + pack + mock) · สาย 4 (legs/constraints/hours + `/legs` `/constraints`) · สาย 5 (MCP + facts สำหรับ validator) · สาย 3 (ข้อความที่ต้องแปลใน `place_i18n`) · สาย 9 (gate รอบอายุ) · สาย 8 (ภายหลัง: user-report เป็นแหล่ง tier B)

## 4. ความเสี่ยง
| ความเสี่ยง | ทางลด |
|---|---|
| **ขีดจำกัด D1** [ต้องยืนยันกับเอกสาร Cloudflare ก่อนสร้าง]: ขนาดต่อ DB (Workers Paid ~10 GB), จำนวน bound parameter ต่อ query (~100), ขนาด statement, เขียนได้ทีละ writer เดียว | ประเมินขนาด: ~25k places × 9 ภาษา + ~300k facts ≈ ไม่กี่ร้อย MB · ingest ใช้ batch · API อ่านอย่างเดียว + edge cache |
| **ค่าใช้จ่าย** [ต้องยืนยันราคาปัจจุบัน]: D1 คิดตาม rows read/written + storage — ค่าเริ่มที่รวมใน Workers Paid น่าจะพอระยะแรก แต่ query ที่ scan ทั้งตาราง (กรองไม่มี index) เผาโควตาเร็ว | index ตาม query ใน API-v1 · `Cache-Control` + ETag · offline pack ลดการเรียกซ้ำ · วัด rows read ต่อ endpoint ตั้งแต่วันแรก |
| **ภาษาไทยไม่มีช่องว่าง** — FTS5 ตัดคำไม่ได้ | ใช้ tokenizer `trigram` (ทดสอบในเครื่องแล้วว่า SQLite รับ) [ต้องยืนยันว่า D1 รองรับ] · ทางสำรอง: ตาราง n-gram ที่สร้างตอน ingest |
| **PDPA/GDPR** — ทริป ตำแหน่ง ตั๋ว รายจ่าย อีเมล = ข้อมูลส่วนบุคคล | แยก `ta_user` จาก `ta_content` · v1 ไม่มีข้อมูลผู้ใช้ · ⚠️ **พบตอนนี้:** `/api/email` และ `/api/contact` ใน `worker.js` เก็บอีเมลลง KV `TRIPS` **ไม่มีวันหมดอายุ** (`put` ไม่มี `expirationTtl`) — ต้องมีนโยบายเก็บ/ลบ (แจ้งห้องควบคุม, ไม่ใช่งานที่สาย 2 แก้เอง) |
| ingest ทำให้เว็บเปลี่ยนโดยไม่ตั้งใจ | Phase 1 ingest **อ่านอย่างเดียว** จาก repo · เว็บยัง build จาก JSON เหมือนเดิม · เปลี่ยนแหล่ง render ทีหลังพร้อม A/B diff |
| ข้อมูลเดิมไม่มีแหล่ง → ตัวเลข "verified" ต่ำมากตอนเริ่ม | ตั้งใจ: legacy = unknown ดีกว่าโกหก · รายงานความครอบคลุมรายจังหวัด |
| ไฟล์ core ชนกับห้องอื่น (`worker.js`) | โค้ด API อยู่ในโมดูลของสาย 2 · `worker.js` แก้แค่ import + route · claim ก่อนทุกครั้ง |

## 5. ต้องให้ owner ตัดสิน
1. **อนุญาตสร้าง D1 `ta_content` บนบัญชี chatoccmed** (ฟรี/อยู่ในค่า Workers Paid เดิม ถ้าไม่เกินโควตา) — ต้องพิมพ์ OK ในห้องควบคุม
2. **งบข้อมูลรายเดือน** (v5 N.3): ตอนนี้แผนสาย 2 **ไม่ต้องใช้ API ที่เสียเงิน** (OSM/Mapillary/เว็บทางการ/ฟีด Agoda ที่มีอยู่) · ถ้าจะใช้ Google Places API เพื่อ*แสดงสด*ในแอป = มีค่าใช้จ่ายต่อครั้ง ต้องตัดสินภายหลัง (สาย 6)
3. **ผู้ตรวจท้องถิ่น/ส่งข้อความถามร้าน** (แหล่ง A ที่แม่นที่สุด) — ต้องมีคนกดส่ง + งบ · ยังไม่จำเป็นในนำร่อง
4. นิยาม halal = "รับรอง CICOT เท่านั้น" (PLACE-SCHEMA §5) — ยืนยันว่าเห็นด้วย (เป็นเรื่องเสี่ยงที่กระทบกลุ่มเป้าหมายมุสลิม)

## 6. ต้องการจากห้องควบคุม
- สร้าง D1 + binding (`d1_databases` ใน `wrangler.jsonc`) หลัง owner OK · ผมส่ง DDL ให้ (`wrangler d1 execute --file db/schema/0001_init.sql`)
- อนุญาตรัน `wrangler dev` ในเครื่อง (local D1, ไม่แตะ production) เพื่อทดสอบ API — หรือบอกว่าห้ามแตะ wrangler แม้แต่ local
- ตอนถึง #5/#9/#11: เปิด claim ให้ `schemas.mjs`, `worker.js`, layout
- เรื่อง KV อีเมลไม่มี TTL (ข้อ 4) ส่งต่อให้คนที่ถือ `worker.js`

## 6.1 คำตอบถึงสายอื่น (เขียนในไฟล์ เพราะคนทำต่อใช้ Claude คนละบัญชีและไม่เห็นข้อความ)
- **2026-12-03 (บัญชีใหม่) · ตอบ 3 สายใน `db/API-v1.md`:** สาย 6 R1–R5 รายงานสถานะ → §6.11 (รับทุกข้อ · **ไม่เก็บพิกัดผู้ใช้แล้ว** เครื่องส่งแค่ "ใกล้/ไกล") · สาย 4 legs/constraints → §6.12 (รับทั้ง 5 ข้อ · ใช้ `visit.minutes` เดิม + `hours.lastEntry` ใหม่ · seed `db/seed/` สาย 4 เขียน · gate ใช้ `lib/confidence.mjs`) · สาย 7 offers → §6.13 (ไฟล์ `0003` · target แบบ polymorphic + ingest ตรวจ · pack มี offer แต่ไม่มีราคา · gate เพิ่มได้)
- **s8-community · รายงานสถานะจากผู้ใช้ (2026-12-04):** คำตอบเต็มอยู่ใน `db/API-v1.md` §6.9 · สรุป:
  - (a) ผู้ใช้กี่คนก็นับเป็น **1 แหล่ง** (publisher `thailandaddict-user-reports`)
  - (b) รายงาน**ไม่**ทำให้ fact หมดอายุเอง · API แสดงแถบ "กำลังตรวจ" (`pendingReport`) แทน · owner สั่ง `hold-unknown` เองได้
  - (c) `url: null` และใช้ id `sN` ในไฟล์สถานที่ ไม่ใช้ `ur:`/`ta:report/`
  - (d) `reports` อยู่ใน `ta_user` · **เปลี่ยนจากข้อเสนอ:** คิวรายงานย้ายไปเป็น `report_queue` ใน `ta_user` เพราะ `ta_content` ถูกสร้างใหม่ทุกครั้งที่ ingest แถวคิวที่เปิดอยู่จะหาย
  - เปลี่ยนอีก 2 จุด: รูปแบบ placeId = `nan-eat-…` · salt ของ `abuse_key` หมุนทุก 30 วัน ไม่ใช่รายวัน ไม่งั้นนับคนเดียวซ้ำเป็นหลายคน
  - ตัวตรวจมีกฎใหม่ `user-report-shape` (เทส 74 กรณีผ่าน) · DDL `db/schema/0100_user.sql`

## 7. คำถามค้าง
- (ไม่มี — s1 ตอบ 4 คำถามแล้ว · s6 ส่งความต้องการ `ta_user` แล้วใน `STREAM-6-app.md` §4.4)

## 8. Done log
- 2026-12-03 (บัญชีใหม่) — mock จริงให้แอป `db/mock/nan/` + ตัวตรวจรูปร่าง · ingest: รูปจากการ์ดที่มีเครดิต (10 รูป), ชื่อรายการไม่มี HTML, data version = hash ของข้อมูล · `lib/confidence.mjs` · `check-freshness.mjs` · ตอบสาย 4/6/7 (DDL `0001`/`0003`/`0100` + API §6.11–6.13) · `ta_user` ส่วน MVP · commit `b02d0401` `c0f49bb9` `becc2b7c` `b2fbac15` `3f97a572`
- 2026-12-04 — ตอบสเปกรายงานสถานะของสาย 8 (API-v1 §6.9) · `0100_user.sql` ตาราง reports/report_queue/retention_log · กฎตัวตรวจ `user-report-shape` + เทส 9 กรณีใหม่ (รวม 74)
- 2026-12-03 — `ingest.mjs` ส่วนแรก: น่าน 29 สถานที่ · 161 ข้อเท็จจริง · 114 แหล่ง · 3 รายการ (การ์ดผูก placeId 29/29) → SQLite 636 KB · confidence มาจากตัวตรวจ ไม่คำนวณซ้ำ · ตัวตรวจเจอ error = ไม่เขียนไฟล์ · ตาราง `place_moves` (0002) · เขียน `STREAM-2-HANDOFF.md` ให้คนทำต่อ
- 2026-12-03 — ไฟล์สถานที่จริงชุดแรก: คาเฟ่น่าน 9 ร้าน (s1 commit 60f82614) ผ่านตัวตรวจ 0 error · การ์ดใน top10 คาเฟ่น่านมี placeId ครบ 9/9 ทั้ง TH/EN · ทุกหน้าได้ confidence **low** เพราะราคามีแหล่งเดียว (Wongnai) · สถานะ high ทั้ง 9 · แช่แข็งเป็น fixture + snapshot ผลไว้ (`db/scripts/fixtures/real/`, `real-nan-expected.json`) · เทส 65 กรณีผ่าน
- 2026-12-03 — s1-content ยอมรับ PLACE-SCHEMA v1 · s6-app ส่งความต้องการ API → API-v1 §6 · check-place.mjs + เทส 46 กรณีผ่าน (TTL ของ filters/practical/food/visit = 365 วันชั่วคราว รอ owner กำหนด)
- 2026-12-03 — เปิดห้อง · ร่าง PLACE-SCHEMA v1, D1 DDL (ทดสอบ SQLite 3.51 ผ่าน), API v1 · ส่ง s1-content และ s6-app แล้ว
