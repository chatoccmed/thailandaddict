# STREAM 2 — ส่งต่องาน (สำหรับคนที่มาทำต่อบนเครื่องนี้ ด้วย Claude คนละบัญชี)

> เขียน 2026-12-03 โดยห้องหลักสาย 2 (s2-data) · **อัปเดต 2026-12-03 ค่ำ โดยห้องสาย 2 บัญชีใหม่** (ดูแถวท้ายตาราง §1) · อ่านไฟล์นี้ก่อน แล้วค่อยอ่าน `STREAM-2-data.md` (backlog เต็ม + ความเสี่ยง)
> ไฟล์นี้มี 3 ส่วน: **(1) บันทึกงานที่ทำแล้ว · (2) แนวทางการทำงาน · (3) แผนงานถัดไปตามลำดับ**
> ข้อเท็จจริงในไฟล์นี้เป็นสถานะ ณ วันที่เขียน — ตรวจซ้ำก่อนใช้ (`git log` · ไฟล์ใน `_internal/places/` · claim)

---

## 0. อ่านก่อนเริ่ม 5 นาที (สำคัญที่สุด)

1. **สาย 2 = แพลตฟอร์มข้อมูลและการตรวจสอบ** ทำให้ข้อมูลสถานที่ "เรียกใช้ด้วยโปรแกรมได้ + พิสูจน์ได้ว่าจริง" เพื่อให้แอป (สาย 6) planner (สาย 4) และ AI (สาย 5) อ่านจากแหล่งเดียว
2. **ยังไม่มีอะไรขึ้น Cloudflare** — ยังไม่ได้สร้าง D1 ทุกอย่างรันในเครื่องเป็นไฟล์ SQLite (`db/out/`, gitignored) · การสร้าง D1 ต้องให้ owner พิมพ์ OK เอง
3. **สาย 2 ไม่ build / deploy / push / รัน wrangler** — ห้องควบคุม (หรือ owner) เป็นคนทำ · สาย 2 commit ในเครื่องเท่านั้น
4. **confidence (high/medium/low/unknown) คำนวณโดย `db/scripts/check-place.mjs` ที่เดียว** — คนเขียนเนื้อหาห้ามใส่เอง · ingest ก็ไม่คำนวณเอง แต่เอาผลจากตัวตรวจ
5. **ถ้าคุณใช้ Claude คนละบัญชี จะส่งข้อความหาห้องเดิม (s1-content, s6-app, ห้องควบคุม) ไม่ได้** · ประสานงานผ่าน**ไฟล์ในรีโป** (`_internal/ACTIVE-WORK-CLAIMS.md` + `_internal/streams/STREAM-<n>-*.md` ของแต่ละสาย) และผ่าน **owner**

---

## 1. บันทึกงาน (ทำอะไรไปแล้ว)

| วันที่ | ทำอะไร | commit (ในเครื่อง ยังไม่ push ตอนเขียน) |
|---|---|---|
| 2026-12-03 | ร่างโครงข้อมูลสถานที่ `PLACE-SCHEMA-v1.md` · DDL ของ D1 `db/schema/0001_init.sql` · สัญญา API `db/API-v1.md` · แฟ้มงาน `STREAM-2-data.md` | `fd69371c` |
| 2026-12-03 | รวมข้อเสนอของสาย 1 เข้า schema: **ไฟล์ละ 1 สถานที่** ที่ `_internal/places/<จังหวัด>/<id>.json` · หน้าเว็บ/การ์ดเก็บแค่ `"placeId"` · 6 หมวด (eat/cafe/see/shop/stay/kids) · ค่าเป็น `yes/no/unknown` | `33f75d11` |
| 2026-12-03 | เพิ่มสิ่งที่แอป (สาย 6) ขอใน API-v1 §6: `/fx` · `/info` · `/itineraries` · id ที่ย้าย (410 + `/moves`) · รูป 3 ขนาด · รูปร่าง Booking/Meta · pack format + country pack · namespace `ta_user` | `c19d9609` · `d44d0d2f` |
| 2026-12-03 | ตัวตรวจ `db/scripts/check-place.mjs` + เทส (พิสูจน์ว่าแดงจริงด้วยตัวอย่างผิด) | `78cc9adc` |
| 2026-12-03 | ไฟล์จริงชุดแรกจากสาย 1 เผยช่องโหว่ 4 จุด → แก้: วัดความสดจาก `postedAt` · เพจโซเชียลที่ไม่มีวันที่โพสต์ไม่นับเป็นหลักฐาน "ยังเปิด" · เว็บรีวิว/บล็อกห้ามเป็นแหล่งพิกัด · เพิ่มประเภท `blog` | `5995d9e7` · `110af5f8` |
| 2026-12-03 | แช่แข็งคาเฟ่น่านจริง 9 ไฟล์เป็นข้อมูลทดสอบ + snapshot ผล confidence (`real-nan-expected.json`) · เทส 65 กรณีผ่าน | `9f67d313` |
| 2026-12-04 | ตอบสาย 8 เรื่องรายงานสถานะจากผู้ใช้ → `db/API-v1.md` §6.9 (ผู้ใช้กี่คน = 1 แหล่ง · ไม่ทำให้ fact หมดอายุเอง · `url:null` · คิวอยู่ใน `ta_user`) · ร่าง `db/schema/0100_user.sql` (reports + report_queue + retention_log) · กฎตัวตรวจ `user-report-shape` (เทส 74) | (commit ถัดจาก `03e0e60d`) |
| 2026-12-03 | **`db/scripts/ingest.mjs`** — repo → SQLite ในเครื่อง (น่านก่อน) + `test-ingest.mjs` 21 กรณีผ่าน · ตาราง `place_moves` (`db/schema/0002_place_moves.sql`) · `db/.gitignore` (out/) · ไฟล์ส่งต่องานนี้ | (commit ของไฟล์นี้) |

| 2026-12-03 ค่ำ (บัญชีใหม่) | **mock จริงให้แอป** `db/scripts/export-mock.mjs` → `db/mock/nan/` (99 ไฟล์ th+en รูปร่างตาม API-v1) + `test-export-mock.mjs` (ตัวตรวจรูปร่าง ปฏิเสธฟิลด์แต่ง/ค่าผิด/พินระดับถนน/แหล่ง Google) · ingest: รูปจากการ์ดรายการที่มีเครดิต, ชื่อรายการตัด HTML, **data version = hash ของไฟล์ข้อมูล** (ไม่ผูก commit) · API-v1 §6.10 | `b02d0401` `c0f49bb9` |
| 2026-12-03 ค่ำ | แยกตัวคำนวณ confidence/TTL/วันตรวจซ้ำเป็น `db/scripts/lib/confidence.mjs` (checker + ingest + gate ของสาย 4 ใช้ตัวเดียว) · `check-freshness.mjs` (#8) | `c0f49bb9` `b2fbac15` |
| 2026-12-03 ค่ำ | ตอบ 3 สาย: สาย 6 R1–R5 (§6.11 · ไม่เก็บพิกัดผู้ใช้) · สาย 4 planner (§6.12 · ตาราง terminals/leg_segments/constraint_instances ใน `0001` · `hours.lastEntry`) · สาย 7 offers (§6.13 · `0003_offers.sql`) | `becc2b7c` |
| 2026-12-03 ค่ำ | `ta_user` ส่วน MVP (#19): users · identities · sessions · provider_tokens · consents (แก้ไม่ได้) · saved_places · trips · deletion_requests/log + `test-user-schema.mjs` | `3f97a572` |
| 2026-12-03 ค่ำ | ingest โหลด `db/seed/partners.json` (สาย 7) · กันประกันทั้งที่ระดับพาร์ตเนอร์และระดับสินค้า (R9: Klook ขายประกันด้วย) · แถวมีคีย์แปลก เช่น commission → ล้มทั้งก้อน ไม่เขียนอะไร | `e84a86a9` |
| 2026-12-03 ค่ำ | **ความยินยอมหลังลบบัญชี** (owner: ไม่มีทนาย ให้ AI ตัดสิน) → คัดลอกไป `consent_archive` **ไม่มี user_id/อีเมล** ผูกได้แค่เลขอ้างอิงคำขอลบที่ผู้ใช้ถือ · ลบทิ้งเมื่อครบ 3 ปี · เหตุผลจาก PDPA ม.33 ว.2 (ข้อยกเว้นเพื่อการต่อสู้ทางกฎหมาย) · ม.78 (อายุความ 3 ปี) · ม.39(4) (ต้องระบุระยะเวลาเก็บ) · เทส +7 | `3a75772a` |
| 2026-12-03 ค่ำ | API-v1 §6.14 ลบบัญชี (สาย 8 ขอ: ประกาศสัญญาว่าผู้ใช้ได้เลขอ้างอิง) → `DELETE /api/v1/me` คืน `deletionId` **ครั้งเดียว ไม่ส่งอีเมล** + `GET /api/v1/deletions/:id` ดูสถานะโดยไม่ต้อง login · DDL: เลขอ้างอิง `del_`+base32 26 ตัว (เดาไม่ได้) · คำขอที่ยังเปิดได้ 1 รายการต่อคน (กดซ้ำได้เลขเดิม) · เทส +3 | `8a9262d6` |
| 2026-12-03 ค่ำ | §6.14 ตอบคำถามสาย 6: หลัง 202 ตัด session ทันที (`revoked_reason='deletion'`) · token เดิมใช้ได้อย่างเดียวคือ `DELETE /me` ซ้ำ → ได้ใบรับเดิม จนกว่าการลบจะรันจริง · DDL `sessions.revoked_reason` + เทส +2 | (commit นี้) |

**ผล ingest น่านจริง (2026-12-03):** 29 สถานที่ (คาเฟ่ 9 · ร้านอาหาร 10 · ที่เที่ยว 10) · 161 ข้อเท็จจริง · 114 แหล่ง · 3 รายการจัดอันดับ (คาเฟ่ / ร้านอาหาร / ที่เที่ยว) การ์ดผูก placeId ครบ 29/29 · ไฟล์ 636 KB
- confidence ของหน้า: low 27 · medium 1 · unknown 1 — **ต่ำเพราะราคามีแหล่งเดียว (Wongnai)** ไม่ใช่ข้อมูลผิด · วิธียกถูกที่สุด = ราคาจากเพจ FB/IG ของร้านเองที่มีวันที่
- 10 สถานที่ไม่มีพิกัด (ตั้งใจ: ไม่มีแหล่งระดับ poi/site → ไม่ปัก ตาม MAP-DATA-POLICY)
- **รูป:** หน้าเจาะลึกน่านไม่มีรูป (ใช้ emoji) · รูปที่มีเครดิตมาจากการ์ด 10 ที่เที่ยว (Wikimedia CC) = 10 รูป 7 สถานที่ · **รูปหัวหน้า 4 รูป (`/images/cm/doi-phu-kha-national-park.jpg` · `sao-din-na-noi` · `wat-phrathat-chae-haeng` · `wat-phumin-guide`) ไม่มีเครดิตเลย** → ingest ไม่โหลดเข้าแอป (เว็บยังแสดงอยู่ — บอกสาย 1/9 ให้หาที่มา)
- **รอบอายุ (check-freshness):** เกินแล้ว 1 (เวลาเปิดถนนคนเดินกาดข่วงเมือง แหล่งลงวันที่ 2025-02-21) · ครบใน 30 วัน 3 · **ครบใน 120 วัน 60 รายการ** — เวลา/ราคาเกือบทั้งหมดเห็นวันเดียวกัน (2026-12-03) TTL 90 วัน → ต้องตรวจซ้ำพร้อมกันราว **2027-03-04**

**ตกลงกับห้องอื่นแล้ว:**
- สาย 1 (เนื้อหา): ยอมรับ PLACE-SCHEMA v1 ทั้งฉบับ (§11) · หน้าเจาะลึกอยู่ใน `articles` (type `food` / `attraction`) · โรงแรมอยู่ใน `reviews`
- สาย 6 (แอป): ยืนยันว่า API v1 ครอบคลุมสิ่งที่ต้องการ (รวม §6)

---

## 2. แนวทางการทำงาน (กติกาที่ต้องรักษา)

### 2.1 กติกาของรีโปนี้ (หลายห้องแก้โฟลเดอร์เดียวกันพร้อมกัน)
- **commit เฉพาะไฟล์ของตัวเอง:** `git commit -m "..." -- <path1> <path2>` · ห้าม `git add -A` / `git add .`
- **ห้ามสลับ branch · ห้ามสร้าง git worktree · ห้าม `git sparse-checkout disable` · ห้าม stash/reset** — จะโหลดรูปหลาย GB และทับงานห้องอื่น
- **ห้าม build / deploy / push / wrangler** (แม้ `wrangler dev` ในเครื่อง ก็ยังรอห้องควบคุมอนุญาต)
- ไฟล์ core (`worker.js` · `wrangler.jsonc` · `astro/src/layouts/*` · `astro/src/lib/schemas.mjs` · `_internal/gen-*.mjs` · `_internal/prebuild.mjs`) แก้ได้ต่อเมื่อ**เขียน claim ใน `_internal/ACTIVE-WORK-CLAIMS.md` ก่อน** · สาย 2 ยังไม่เคยแตะไฟล์เหล่านี้
- รีโปเป็นสาธารณะ: ห้าม commit token / id บัญชีส่วนตัว / ข้อมูลส่วนบุคคล
- ไฟล์ของสาย 2: โฟลเดอร์ `db/` ทั้งหมด **ยกเว้น `db/seed/`** (สาย 4 เขียน legs/constraints/terminals · สาย 7 เขียน partners — สาย 2 เขียน ingest ที่อ่านไฟล์เหล่านั้น) · `_internal/streams/STREAM-2-*.md` · `_internal/streams/PLACE-SCHEMA-v1.md` · (`_internal/places/` เป็นของ**สาย 1** — สาย 2 อ่านอย่างเดียว)

### 2.2 กติกาข้อมูล (ล็อก — มาจาก owner และนโยบาย)
- ทุกข้อเท็จจริงต้องมีแหล่ง + วันที่ · confidence: high = ≥2 ผู้เผยแพร่อิสระ รวม tier A ≥1 · medium = tier A 1 แหล่ง หรือไม่ใช่ A 2 ผู้เผยแพร่ · low = 1 แหล่งที่ไม่ใช่ A · unknown = ไม่มี · **ผู้เผยแพร่เดียวกันนับเป็น 1** (Wongnai 2 ลิงก์ = 1)
- **ห้ามใช้ Google Maps / Street View เป็นแหล่ง** (tier E ห้ามเป็นที่มาของค่า · ตัวตรวจแดงทันที)
- **ไม่เดาพิกัด** — เก็บได้แค่ precision `poi` / `site` · ห้ามจุดกลางจังหวัด/ถนน · แหล่งพิกัดได้เฉพาะ OSM, Mapillary, เว็บ/เพจทางการ, คำตอบจากร้าน, ภาครัฐ
- "ปิดถาวร" ต้องมี ≥2 ผู้เผยแพร่ · ฮาลาล "yes" ต้องมาจาก CICOT หรือหน่วยงานรัฐเท่านั้น (รอ owner ยืนยันนิยาม)
- เราไม่ได้ไปสถานที่จริง → ห้ามเขียนว่า "ไปมาเอง" · ค่าไม่มีแหล่ง = unknown ดีกว่าโกหก
- ข้อมูลผู้ใช้ (บัญชี ทริป อีเมล) อยู่คนละ DB (`ta_user`) ห้ามปนใน `ta_content` หรือ pack

### 2.3 วิธีรันเครื่องมือ (Mac เครื่องนี้: `node` = /opt/homebrew/bin/node v26 · ต้อง Node ≥ 22.13 เพราะใช้ `node:sqlite` ในตัว ไม่ต้องติดตั้งอะไร)
```bash
node db/scripts/check-place.mjs                      # ตรวจไฟล์สถานที่ทั้งหมด (exit 1 = มี error)
node db/scripts/check-place.mjs _internal/places/nan # ตรวจจังหวัดเดียว
node db/scripts/test-check-place.mjs                 # เทสตัวตรวจ (74 กรณี)
node db/scripts/ingest.mjs --province nan            # สร้าง db/out/ta_content.sqlite
node db/scripts/test-ingest.mjs                      # เทส ingest (30 กรณี)
node db/scripts/export-mock.mjs                      # db/out → db/mock/<จังหวัด>/ (รัน ingest ก่อน)
node db/scripts/test-export-mock.mjs                 # ตรวจรูปร่าง mock ตาม API-v1 (รวมไฟล์ที่ commit แล้ว)
node db/scripts/check-freshness.mjs [--days 30]      # ข้อเท็จจริงที่เลย/ใกล้วันตรวจซ้ำ (เตือน · --strict = แดง)
node db/scripts/test-check-freshness.mjs             # 9 กรณี
node db/scripts/test-user-schema.mjs                 # ta_user: ลบบัญชีแล้วข้อมูลส่วนตัวหายครบ (15 กรณี)
```
- **ทุกครั้งที่ข้อมูลน่านหรือ schema เปลี่ยน:** `ingest --today 2026-12-03` → `export-mock` → `test-export-mock` แล้ว commit `db/mock/` ด้วย (เทสใช้ --today คงที่ ผลจะไม่ขยับตามวัน)
- ingest รันตัวตรวจก่อนเสมอ · ถ้าตัวตรวจเจอ error → **ไม่เขียนไฟล์เลย** (exit 1)
- ใส่ `--today YYYY-MM-DD` ให้ผลซ้ำได้ (เทสใช้ 2026-12-03) · `--json` ได้รายงานแบบเครื่องอ่าน
- ดูข้อมูลใน DB: `node -e 'const {DatabaseSync}=require("node:sqlite");const d=new DatabaseSync("db/out/ta_content.sqlite");console.log(d.prepare("select id,confidence from places").all())'`

### 2.4 เมื่อแก้ตัวตรวจ (check-place.mjs)
- แก้ตัวตรวจแล้ว**ต้องเพิ่มเทสที่พิสูจน์ว่าแดงจริง** ใน `test-check-place.mjs` (must-fail)
- ถ้า confidence ของไฟล์จริงเปลี่ยน เทส snapshot จะแดง → ถ้าตั้งใจเปลี่ยน ให้อัปเดต `db/scripts/real-nan-expected.json` และเขียนเหตุผลใน commit · อย่าแก้ snapshot เพื่อให้เทสเขียวเฉยๆ
- ค่า TTL อยู่**ที่เดียว**: `db/scripts/lib/confidence.mjs` (status 180 · hours 90 · price 90 · filters/practical 365 · food/visit 730 · geo ไม่หมดอายุ) — 365/730 เป็นค่าชั่วคราวรอ owner · วันตรวจซ้ำ = วันที่แหล่งเลิกนับ (วันที่แหล่ง + TTL + 1) ตรงกับกฎ confidence
- 🚨 แก้ regex ต้องทดสอบกับข้อความจริง (`node --check` ไม่พอ — `\b` อาจกลายเป็นอักขระ backspace ตอนเขียนผ่าน bash, ดู CLAUDE.md)

### 2.4.1 รายงานสถานะจากผู้ใช้ (ตกลงกับสาย 8 แล้ว · API-v1 §6.9)
- รายงานผู้ใช้เข้า `ta_content` ได้ทางเดียว: owner ปิดคิวเป็น `confirmed-with-source` → เพิ่มแหล่งรวม 1 แถว (`type user-report` · tier B · publisher `thailandaddict-user-reports` · `url null` · quote เป็นจำนวน/ชนิด/ช่วงวันที่ ห้ามมีข้อความของผู้ใช้) **คู่กับแหล่งที่ 2 ที่ไม่ใช่ผู้ใช้** ลงไฟล์สถานที่ใน repo แล้วค่อย ingest
- อย่าเขียนแถวเข้า D1 `ta_content` ตรงๆ — ingest สร้างใหม่ทั้งก้อน แถวที่ใส่เองจะหาย

### 2.5 เมื่อมีจังหวัดใหม่ (สาย 1 เขียนไฟล์ใน `_internal/places/<จังหวัด>/`)
1. `node db/scripts/check-place.mjs _internal/places/<จังหวัด>` → ต้อง 0 error
2. `node db/scripts/ingest.mjs --province <จังหวัด>` (หรือไม่ใส่ `--province` = ทุกจังหวัด)
3. ดูคำเตือนในรายงาน: การ์ดที่ `placeId` ไม่มีไฟล์ → บอกสาย 1 (ผ่าน owner/ไฟล์ STREAM-1)

---

## 3. แผนงานถัดไป (เรียงตามลำดับ · เลขตรงกับ backlog ใน `STREAM-2-data.md` §2)

| ลำดับ | งาน | เสร็จเมื่อ | ต้องรอใคร |
|---|---|---|---|
| ~~1~~ | ✅ เสร็จ 2026-12-03 · ~~#7 mock จริงให้แอป~~ — `db/scripts/export-mock.mjs` อ่าน `db/out/ta_content.sqlite` → `db/mock/nan/*.json` ตามรูปร่างใน `db/API-v1.md` (PlaceCard · PlaceDetail · RankedList · meta) | ไฟล์ mock ตรงกับ TS shapes ใน API-v1 · ทุกค่ามาจาก DB ไม่มีค่าแต่ง · มีเทส | — |
| ~~2~~ | ✅ ส่วน MVP เสร็จ 2026-12-03 (v1.1 ยังเหลือ) · ~~#19 DDL `ta_user` ส่วนที่เหลือ~~ — ตารางรายงานทำแล้ว (2026-12-04) · เหลือ บัญชี · session · ความยินยอม · saved · ทริป · ลบบัญชี ใน `db/schema/0100_user.sql` ตาม `STREAM-6-app.md` §4.4 | โหลดใน SQLite ผ่าน · ทุกตารางมีคอลัมน์สำหรับลบ/หมดอายุ · ไม่ถูก ingest โหลด (ingest โหลดแค่ `00xx`) | ใช้จริงได้หลัง owner อนุมัติประกาศความเป็นส่วนตัว |
| ~~3~~ | ✅ เสร็จ (เตือน) · ~~#8 gate รอบอายุ~~ — `db/scripts/check-freshness.mjs`: รายงานข้อเท็จจริงที่ `expires_at` ใกล้/เลยแล้ว แยกจังหวัด | เตือน (ไม่แดง) ไปก่อน · แดงเมื่อ owner สั่ง | — |
| **1 (ถัดไป)** | **#6 ส่วนที่เหลือของ ingest** (+ ingest seed planner `db/seed/*.json` เมื่อสาย 4 ส่งแถวแรก · ingest offers จากลิงก์ในเนื้อหา §6.13) — โรงแรม (`reviews` → `stay-*` places, legacy-unsourced) · `hotel-coords.json` / `pin-fixes.json` / `pin-keeps.json` → geo facts + `fact_events` · `entry-rules.json` → `country_rules` · `duplicate-reviews.json` / `renamed-slugs.json` → `place_moves` · ชื่อภาษาอื่น (zh/ru/ko/ja/hi/he/ar) จากหน้า twin | จำนวนแถวตรงกับไฟล์ต้นทาง · เทสผ่าน · ค่าที่ไม่มีแหล่งเป็น unknown ทั้งหมด | — |
| 5 | **#5 zod `place`** ใน `astro/src/lib/schemas.mjs` | build gate รับ/ปฏิเสธเหมือนตัวตรวจ | claim + ห้องควบคุม |
| 6 | ใส่ `check-place.mjs` ใน `_internal/build-test.sh` | gate แดงเมื่อไฟล์สถานที่ผิด | ห้องควบคุม |
| 7 | **#9 Worker API v1** เป็นโมดูล `db/worker/api-v1.js` (`worker.js` แค่ import) | endpoint 1a ตอบตามสัญญา · เทสกับ local D1 | owner OK สร้าง D1 (#10) + อนุญาต `wrangler dev` |
| 8 | #12 offline pack · #11 badge บนเว็บ · #13 constraints · #14 legs · #15 hours 500 จุด · #16 MCP · #17 คิวคน | ดู `STREAM-2-data.md` | ตามแต่ละข้อ |

### ข้อสังเกตที่รู้แล้ว (ยังไม่แก้ ตั้งใจ)
- `place_i18n` มีแค่ th/en (ไฟล์สถานที่มีแค่ 2 ภาษา) · ภาษาอื่นให้ API ถอยไป en ไปก่อน — แผนลำดับ 4
- ค้นหาแบบ trigram ต้องพิมพ์ **≥3 ตัวอักษร** · คำ 1–2 ตัวอักษรต้องใช้ `LIKE` สำรอง (ต้องเขียนใน API)
- ยังต้องยืนยันว่า D1 รองรับ FTS5 tokenizer `trigram` (SQLite ในเครื่อง 3.53 รับแล้ว)
- ชนิดรายการ (`lists.kind`) เดาจาก slug (cafes / restaurants / attractions …) · ถ้าเจอ `other` ให้เพิ่มกฎใน `KIND` ของ ingest
- `expires_at` = วันแรกที่แหล่งซึ่งยังนับอยู่วันนี้จะหมดอายุ (= วันที่ควรตรวจซ้ำ) ไม่ใช่วันที่ระดับ confidence จะตกแน่นอน
- `hero_img` เอามาจาก `heroImg` ของหน้าไทย · `media[]` ในไฟล์สถานที่ยังว่างทุกไฟล์

---

## 4. รอ owner / ห้องควบคุมตัดสิน
0. ~~ความยินยอมหลังลบบัญชี~~ ✅ ตัดสินแล้ว 2026-12-03 (owner: "เราไม่มีทนาย มีแต่เอไอ") → เก็บแบบไม่ผูกตัวตน 3 ปี (`consent_archive` ท้าย `0100_user.sql`) · **ค่าตั้งต้นที่มีเหตุผล ไม่ใช่คำปรึกษากฎหมาย** — ถ้าวันหน้ามีทนายบอกต่าง แก้ไฟล์เดียว · ที่ยังเหลือ: จำนวนวันที่สัญญาว่าจะลบเสร็จ (`deletion_requests.due_by`) + ประโยค "เก็บหลักฐานความยินยอม 3 ปี ไม่ผูกตัวตน" ต้องเขียนลงประกาศความเป็นส่วนตัว (สาย 8)
1. **OK สร้าง D1 `ta_content` บนบัญชี chatoccmed** (owner ต้องพิมพ์เอง)
2. อนุญาต `wrangler dev` ในเครื่อง (local D1 ไม่แตะ production) หรือไม่
3. นิยาม **ฮาลาล = รับรอง CICOT เท่านั้น** — ยืนยัน
4. TTL ของ filters/practical (ตอนนี้ 365 วัน) และ food/visit (730 วัน) — ค่าชั่วคราว
5. วิธีย่อรูป 3 ขนาด (Cloudflare Image Transformations หรือทำไว้ล่วงหน้า)
6. เงื่อนไขการใช้อัตราแลกเปลี่ยน ธปท. / ECB สำหรับ `/fx` (ยังไม่ได้อ่าน)
7. ⚠️ **PDPA:** `/api/email` และ `/api/contact` ใน `worker.js` เก็บอีเมลลง KV `TRIPS` **ไม่มีวันหมดอายุ** — ต้องมีนโยบายเก็บ/ลบ (คนถือ `worker.js` แก้ ไม่ใช่สาย 2)
8. ใส่ `check-place.mjs` ใน build gate เมื่อไหร่
