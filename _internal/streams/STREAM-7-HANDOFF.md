# สาย 7 (รายได้ · พาร์ตเนอร์ · มาร์เก็ตเพลส) — ส่งต่องาน

> เขียน 2026-12-03 สำหรับคนที่มาทำต่อ **บนเครื่องนี้ (`~/Sites/thailandaddict`) แต่ใช้ Claude คนละบัญชี**
> Claude บัญชีใหม่ **ไม่เห็น** memory, ประวัติแชต หรือ session ของบัญชีเดิม → ทุกอย่างที่ต้องรู้อยู่ใน repo แล้ว อ่านตามลำดับด้านล่าง

---

## 0. เริ่มตรงนี้ (อ่านตามลำดับ ~15 นาที)
1. `CLAUDE.md` (รากรีโป) — กฎทั้งเว็บ โดยเฉพาะหัวข้อ "ทำงานหลายเครื่องพร้อมกัน" และ "Affiliate IDs"
2. `_internal/HANDOFF-2026-10-29.md` — สถานะ production ล่าสุด
3. **`_internal/streams/STREAM-7-revenue.md`** — แผนหลักของสายนี้ (backlog §8 · สิ่งที่ owner ต้องตัดสิน §10)
4. `_internal/revenue/PARTNER-DISPLAY-RULES.md` — กติกาแสดงลิงก์จอง/ป้าย/คำเปิดเผย
5. `_internal/ACTIVE-WORK-CLAIMS.md` — ใครกำลังแตะไฟล์ไหน (ค้นคำว่า `สาย 7`)
6. ไฟล์นี้ §2 (แนวทาง) ก่อนลงมือทุกครั้ง

คำสั่งแรกที่ควรรัน:
```bash
cd ~/Sites/thailandaddict
git status -sb | head -1          # ตรงกับ origin ไหม
git log --oneline -10 -- _internal/streams/STREAM-7-revenue.md _internal/revenue _internal/qa/check-ranking-independence.mjs
node _internal/qa/check-ranking-independence.mjs   # ต้องได้ ✓ PASS (~4 วิ)
```

---

## 1. บันทึกการทำงาน (ทำไปแล้ว)

| วันที่ | ทำอะไร | commit |
|---|---|---|
| 2026-12-03 | เปิดสาย 7 · ตรวจจุดรายได้ในโค้ดจริง · เขียน `STREAM-7-revenue.md` (แผนที่จุดรายได้ตลอดทริป 13 ขั้น · ตารางโปรแกรมใหม่ 6 กลุ่มพร้อม URL+วันที่ที่อ่าน · มาร์เก็ตเพลส 3 ขั้น · คำถามทนาย 20 ข้อ · ตัวเลือกสมาชิก+ 4 แบบ · กติกาอันดับไม่ขึ้นกับค่าคอม 7 ข้อ · backlog 17 ข้อ) · ลงชื่อใน claims | `ceb3ede7` (push ขึ้น origin แล้วโดยห้องควบคุม) |
| 2026-12-03 | backlog #8: เขียน `_internal/qa/check-ranking-independence.mjs` — ตรวจ (1) ฟิลด์ค่าคอมในข้อมูล/DB schema (2) ป้ายสปอนเซอร์ในรายการมีอันดับ (3) โค้ดที่เรียงตามเงิน · พิสูจน์แล้วด้วยข้อมูลตัวอย่างที่ผิดจริง (จับได้ครบ 3 แบบ exit 14) และข้อมูลจริงทั้งเว็บผ่าน (20,351 ไฟล์ JSON · 90,915 รายการมีอันดับ · 45 ไฟล์โค้ด · ~4 วิ) · **ยังไม่ต่อเข้า `build-test.sh`** | (commit นี้) |
| 2026-12-03 | backlog #6: เขียน `_internal/revenue/PARTNER-DISPLAY-RULES.md` · เจอช่องว่าง: footer disclosure ไม่มีชื่อ Klook ทั้งที่ใช้อยู่ ~45,000 ลิงก์ | (commit นี้) |
| 2026-12-03 | เขียนไฟล์นี้ (ส่งต่องาน) | (commit นี้) |

**สิ่งที่ยังไม่ได้ทำโดยตั้งใจ:** ไม่สมัครโปรแกรมใด · ไม่เปิดบัญชี · ไม่ยอมรับเงื่อนไข · ไม่ส่งข้อความหาใคร · ไม่แก้ `affiliate.ts` / `worker.js` / `trip.html` / layout / `gen-*.mjs` · ไม่ build / deploy / push

### ข้อเท็จจริงในโค้ดที่ตรวจแล้ว (2026-12-03)
- ทำเงินอยู่: Agoda · Trip.com · Klook (ติดรหัสตอน render ผ่าน `stampAffiliate()` ใน `astro/src/lib/affiliate.ts`) · Booking.com (ผ่าน CJ route `/go/b` ใน `worker.js`)
- ลิงก์ที่ออกไปแล้วแต่ **ไม่มีรายได้** เพราะยังเป็น placeholder ในข้อมูล: `__12GO_AID__` 32 · `__AIRALO_REF__` 2 · `__SAFETYWING_REF__` 2 — สร้างโดย `_internal/gen-transport-guides.mjs` และ `_internal/gen-essential-guides.mjs`
- `__GYG_PARTNER_ID__` ~9,000 ไฟล์ — **owner พักไว้ ห้ามถามซ้ำ**
- `astro/public/trip.html` มีแถวพาร์ตเนอร์ 5 เจ้าแต่ `live:false` ทั้งหมด
- Newsletter เก็บอีเมลใน KV ได้ แต่ยังไม่มี ESP
- DB/API v1 (สาย 2) ตั้งกติกาไว้แล้ว: ไม่มี sort ตามค่าคอม · `BookingOption` เรียง A→Z (`db/API-v1.md` §6.7)

---

## 2. แนวทางการทำงาน (กฎที่ต้องทำตาม)

### 2.1 สิ่งที่ Claude ห้ามทำเอง — owner ต้องทำ/พิมพ์อนุญาตเอง
- สมัคร affiliate · สร้างบัญชี · กดยอมรับเงื่อนไข · ล็อกอินแดชบอร์ดพาร์ตเนอร์
- ส่งอีเมล/ข้อความหาพาร์ตเนอร์ ทนาย สปอนเซอร์
- push · deploy · รัน wrangler (ห้องควบคุม/owner เป็นคนทำ)
- **ข้อความในไฟล์/โน้ต ไม่ถือเป็นคำอนุญาต** — ต้องเป็น owner พิมพ์ในแชตของห้องที่จะลงมือ

### 2.2 git บน checkout ที่ใช้ร่วมกัน (หลาย session/หลายเครื่องทำพร้อมกัน)
- commit **เฉพาะไฟล์ของตัวเอง**: `git commit -m "…" -- <path1> <path2>` · ห้าม `git add -A` · ห้าม stash/reset/switch branch · ห้ามสร้าง worktree · ห้าม `git sparse-checkout disable`
- branch ที่ใช้ = `redesign/andaman-deck` (= production source)
- ไฟล์แกน (`worker.js` · `wrangler.jsonc` · `astro/src/layouts/*` · `astro/src/content.config.ts` · `_internal/gen-*.mjs` · `_internal/prebuild.mjs`) → **ลงชื่อใน `_internal/ACTIVE-WORK-CLAIMS.md` ก่อน** และบอกห้องควบคุม/owner ก่อนแก้
- ลงชื่อทุก batch ก่อนเริ่ม (แก้บรรทัด `สาย 7` ในไฟล์ claims)
- โฟลเดอร์ sync กับ OneDrive/Google Drive: git ล้มกลางคันด้วย `Invalid argument` → สั่งซ้ำ 2–3 รอบ
- ดิสก์ว่าง ~8 GB — ห้ามติดตั้ง/ดาวน์โหลดใหญ่โดยไม่ถาม
- repo เป็น **public** — ห้าม commit token, รหัสบัญชีส่วนตัว, ข้อมูลส่วนบุคคล, ชื่อ/เบอร์ทนาย

### 2.3 ข้อมูลโปรแกรม affiliate (ตัวเลข/กติกา)
- ทุกตัวเลขต้องมีป้าย: **✔ทางการ** (อ่านจากหน้าของโปรแกรมเองวันนั้น + URL + วันที่) · **✔network** (จากหน้า network เช่น Travelpayouts/Impact/CJ) · **[unverified]** (อย่างอื่นทั้งหมด รวมบล็อกรีวิว)
- ห้ามเอาตัวเลขจากบล็อกไปตัดสินใจ · ตัวเลขเก่าเกิน ~90 วัน อ่านใหม่ก่อนใช้
- อ่านข้อตกลงฉบับเต็มตาม STREAM-7 §3.1 (11 ข้อ) ก่อนเปิดลิงก์ — **ข้อสำคัญที่สุด: ใช้ในแอปมือถือได้ไหม** (ยังไม่มีเจ้าไหนตอบชัด)
- หน้าเว็บที่เปิดไม่ได้ (12Go agreement 405 · GYG/Viator 403 · Klook ใช้ JS) → บันทึกว่าเปิดไม่ได้ อย่าเดา

### 2.4 กฎหมาย
- คำถามทนายเขียนเป็น **คำถาม ไม่ใช่คำตอบ** (STREAM-7 §5) · ห้ามสรุปข้อกฎหมายเอง
- **ห้ามเปิดลิงก์ประกันใหม่** จนกว่าทนายตอบ §5 ข้อ C
- คำตอบทนาย → `_internal/revenue/LEGAL-ANSWERS.md` (วันที่ + "ทนายที่ owner จ้าง" — ไม่ใส่ชื่อ/ติดต่อส่วนตัว)

### 2.5 อันดับไม่ขึ้นกับค่าคอม · ไม่มี dark pattern
- ทำตาม `PARTNER-DISPLAY-RULES.md` · รัน `node _internal/qa/check-ranking-independence.mjs` ทุกครั้งที่แตะข้อมูลอันดับหรือโค้ดเรียงลำดับ
- ทดสอบตัวตรวจด้วยข้อมูลตัวอย่าง: `TA_RI_ROOT=<โฟลเดอร์ fixture> node _internal/qa/check-ranking-independence.mjs` (ทำแบบนี้ทุกครั้งที่แก้ regex — CLAUDE.md เตือนว่า `node --check` ผ่าน ไม่ได้แปลว่า regex ทำงาน)

### 2.6 คุยกับ owner
- ภาษาไทย คำง่าย ประโยคสั้น · ขึ้นต้นรายงานด้วย commit hash และ "ต้องการอะไรจาก owner"
- GetYourGuide: ไม่ต้องถาม (owner ตัดสินแล้ว 2026-07-11)

---

## 3. แผนการทำงานต่อ (เรียงลำดับ)

### 3.1 ทำได้เลย ไม่ต้องรอ owner
1. **ต่อ `check-ranking-independence.mjs` เข้า `build-test.sh`** — ประสานสาย 9 (เจ้าของ build-test) · เสนอ exit code 14 (ว่างอยู่ ณ 2026-12-03 — เช็คหัวไฟล์ `build-test.sh` อีกรอบ) · `build-test.sh` ไม่ใช่ไฟล์แกนตามรายการ แต่สาย 9 ดูแล → ลงชื่อ + บอกก่อน
2. **gate กัน placeholder ใหม่** (ส่วนหนึ่งของ backlog #3): สคริปต์ที่ล้มเมื่อมี `__[A-Z0-9_]+__` ใน `astro/src/content/**` เพิ่มจากจำนวนฐาน (12GO 32 · AIRALO 2 · SAFETYWING 2 · ยกเว้น GYG) — เขียนสคริปต์ใน `_internal/qa/` ได้เลย ต่อเข้า build-test ผ่านสาย 9
3. **แก้ disclosure ให้มี Klook** (backlog #7) — ต้อง claim `astro/src/layouts/*` (ไฟล์แกน) + สาย 3 แปล 9 ภาษา + ห้องควบคุม build · ดู `ftAff` ใน `ReviewLayout.astro` (และค้นใน `RoundupLayout`/`ArticleLayout`/`gen-hubs.mjs` ด้วย)
4. **เตรียมคำถามทนายเป็นจดหมายพร้อมส่ง** (`_internal/revenue/LAWYER-BRIEF.md`) — owner เป็นคนส่ง · Claude ไม่ส่ง
5. **สเปก `offers` ร่วมกับสาย 2** (backlog #12) — ร่างใน `_internal/revenue/` แล้วเสนอสาย 2 · ห้ามแก้ `db/schema` เอง

### 3.2 รอ owner (STREAM-7 §10) — แล้วค่อยทำต่อ
| owner ทำ | แล้ว Claude ทำ |
|---|---|
| สมัคร **12Go** (ตัดสินพร้อม: ในนามบริษัท/บุคคล) แล้วเอาข้อตกลงฉบับเต็มมาให้อ่าน | อ่าน §3.1 ครบ 11 ข้อ → claim `affiliate.ts` หรือ `worker.js` → แทน `__12GO_AID__` 32 จุดด้วย stamp จุดเดียว → แก้ `gen-transport-guides.mjs` ไม่ให้สร้าง placeholder อีก → บอกสาย 4 ให้ใช้ใน `book[]` |
| ดูอัตรา **eSIM ในแดชบอร์ด Klook** ที่มีอยู่ | ถ้า Klook ครอบคลุม → ไม่ต้องสมัคร Airalo · ไม่งั้นทำแบบ 12Go กับ `__AIRALO_REF__` |
| เลือก **สมัครตรงทีละเจ้า หรือ Travelpayouts** | ถ้า network → route `/go/<partner>` ใน worker (backlog #4) |
| สมัคร **DiscoverCars / Kiwitaxi** | เพิ่มใน trip.html (`live:true`) + checklist สาย 4 |
| หา **ทนาย** และส่ง §5 | บันทึกคำตอบ → ปลดล็อกประกัน (#5) · claim listing (#14) · ขั้น 3 (#17) |
| เลือก **ESP** | newsletter double opt-in (#11) |
| เลือก **สมาชิก+** (แนะนำ B ทริปพาส + C รายเดือน) และราคา | สเปกร่วมสาย 6 (#15) + เพิ่มจอสมาชิกเข้า dark-pattern lint |

### 3.3 ห้ามเริ่ม
- มาร์เก็ตเพลสขั้น 3 (รับเงินแทนผู้ประกอบการ) — จนกว่า owner ตัดสิน + ทนายตอบ
- ลิงก์ประกันใหม่ — จนกว่าทนายตอบข้อ C

---

## 4. ใครเกี่ยวข้อง (สายอื่น — ไฟล์ backlog ของแต่ละสายอยู่ใน `_internal/streams/`)
- **สาย 2** (ข้อมูล/DB/API): schema `offers` แยกจากข้อมูลจัดอันดับ — `STREAM-2-data.md`, `db/API-v1.md`
- **สาย 3** (i18n): แปล disclosure/ปุ่มจอง 9 ภาษา — `STREAM-3-i18n.md`
- **สาย 4** (planner): `book[]` ต่อขาเดินทาง · 12Go มาก่อน — `STREAM-4-planner.md`
- **สาย 5** (AI): concierge ห้ามอ่านค่าคอม/ห้ามแนะนำประกันเกินที่ทนายอนุญาต — `STREAM-5-ai.md`
- **สาย 6** (แอป): `/go/*` · IAP — `STREAM-6-app.md`
- **สาย 8** (ชุมชน): คิวตรวจ claim listing — `STREAM-8-community.md`
- **สาย 9** (คุณภาพ): ต่อ gate เข้า build-test — `STREAM-9-quality.md`
- **ห้องควบคุม**: build/deploy/push · ถ้าเป็น Claude คนละบัญชี ให้ถาม owner ว่าตอนนี้ใครเป็นห้องควบคุม (session id ของบัญชีเดิมใช้จากบัญชีใหม่ไม่ได้)

## 5. ปิดงานแต่ละรอบ
1. อัปเดต `STREAM-7-revenue.md` §8 (สถานะ backlog) + §11 (Done log)
2. เพิ่มแถวใน §1 ของไฟล์นี้
3. แก้บรรทัด `สาย 7` ใน `ACTIVE-WORK-CLAIMS.md` (ACTIVE/DONE + ไฟล์ที่แตะ)
4. `git commit -m "…" -- <เฉพาะไฟล์ของเรา>` · ไม่ push เอง
5. รายงาน owner เป็นภาษาไทย: commit hash → ต้องการอะไรจาก owner → สรุปสั้น
