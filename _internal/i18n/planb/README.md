# Plan-B — แปลเนื้อหาเชิงลึก (บทความ + รีวิว) เป็นภาษาอื่น

> คู่มือนี้เขียนให้ Claude/คนที่มาทำต่อ **ไม่ต้องรู้ประวัติบทสนทนาเดิม** — อ่านไฟล์นี้ + `HANDOFF.md` ก็เริ่มได้เลย
> สถานะล่าสุดและแผนงานถัดไป = `HANDOFF.md` (โฟลเดอร์เดียวกัน)

## Plan-B คืออะไร
ชั้นเนื้อหา (`astro/src/content/{articles,reviews}-<loc>/`) ของ 7 ภาษาเดิมมีแค่ ~37 บทความ ส่วน zh มี 904
Plan-B = แปล **ชุดบทความเดียวกับที่ zh มี** ให้ภาษาอื่นครบ (ภาษาละ 867 บทความ + รีวิวโรงแรม 4 ตัวที่ zh มีแต่ภาษานั้นไม่มี)
- ต้นฉบับที่ใช้แปล = **EN** (`articles-en/`) ไม่ใช่ TH และไม่ใช่ zh
- **ไม่แปล** ไฟล์ `getting-around-*` / `*-getting-around` (อีกสายงานดูแลอยู่ — `extract.mjs` ตัดทิ้งให้แล้ว)
- route `/<loc>/[slug]` มีครบอยู่แล้ว วางไฟล์ JSON ถูกที่ก็ขึ้นเว็บตอน build รอบถัดไป

## โครงไฟล์
```
_internal/i18n/planb/
  lib.mjs          helper กลาง: เลือก field ที่ต้องแปล · id ของ unit · ตัวตรวจ checkValue/checkUnit
  extract.mjs      <loc>                → work/<loc>/pending.txt + units/<slug>.src.json + batches.json
  reviews.mjs      <loc> extract|assemble  → รีวิวที่ zh มีแต่ <loc> ไม่มี (label ดึงคำแปลเดิมของภาษานั้นมาใช้ = .pre.json)
  next.mjs         <loc> [n] | status | redo <i>   → แจก batch ให้ agent / ดูความคืบหน้า
  check-unit.mjs   <loc> <slug...>      → agent รันตรวจงานตัวเอง
  assemble.mjs     <loc> [--force] <slug...|all>  → ประกอบไฟล์จริงลง astro/src/content/articles-<loc>/
  RULES-<loc>.md   คำสั่งแปลที่ agent อ่าน (มี ja, hi — ภาษาใหม่ให้ก๊อปของ hi แล้วแก้)
  glossary-<loc>.txt  ชื่อจังหวัด/เมือง/เกาะ ให้ตรงกับหน้า hub ภาษานั้น
  work/<loc>/      ⚠️ gitignored — units ที่แปลแล้ว (งานจริงระหว่างทาง) อยู่ตรงนี้ อยู่ถาวรบนเครื่อง ไม่หายตอนรีบูต
```
ทุกสคริปต์รับ **locale เป็นอาร์กิวเมนต์ตัวแรก** และหา path ของ repo เองจากตำแหน่งไฟล์ (ใช้ได้ทุกเครื่อง)

## ขั้นตอน (ต่อ 1 ภาษา)
1. **เตรียม:** เขียน `RULES-<loc>.md` + `glossary-<loc>.txt`
   - glossary: ดึงจาก `_internal/i18n/tm.<loc>.json` (คีย์ EN → คำแปล) ตามรายการชื่อใน `glossary-hi.txt` ที่ขาดให้เติมเอง
   - วีซ่า: อ่าน `astro/src/data/entry-rules.json` (`facts.visaExemptDays` + รายชื่อประเทศใน `text.en`) แล้วเขียนกฎให้ตรงกับคนสัญชาติผู้อ่านหลักของภาษานั้น
     (ja ญี่ปุ่น = 30 วัน · hi อินเดีย = 30 วัน · he อิสราเอล / ar ประเทศอ่าว = เช็คใน entry-rules ก่อน — **ห้ามเดา**)
2. `node extract.mjs <loc>` และ `node reviews.mjs <loc> extract`
3. **แปล:** `node next.mjs <loc> 20` แจก batch ทีละไม่เกิน **20 agent พร้อมกัน** (เกินนี้ระบบปฏิเสธ) · agent ตัวหนึ่งเสร็จ → `node next.mjs <loc> 1` แล้วปล่อยตัวใหม่
   prompt ที่ใช้ (แทน `<loc>` `<Language>` และรายชื่อ slug):
   ```
   Translate thailandaddict.com article units from English into <Language>.
   First read the rules: /Users/chat/Sites/thailandaddict/_internal/i18n/planb/RULES-<loc>.md, and the place-name glossary /Users/chat/Sites/thailandaddict/_internal/i18n/planb/glossary-<loc>.txt. Follow them exactly.
   Then do these slugs one after another: <slug>, <slug>, <slug>
   For each slug: read work/<loc>/units/<slug>.src.json, write work/<loc>/units/<slug>.<loc>.json, run `node /Users/chat/Sites/thailandaddict/_internal/i18n/planb/check-unit.mjs <loc> <slug>` and fix until it prints OK.
   Touch no other file, run no git commands, spawn no sub-agents. Final reply: one line per slug, "OK <slug>" or what still fails.
   ```
   รีวิว 4 ตัวใช้ prompt เดียวกัน (unit ของรีวิวอยู่ในโฟลเดอร์เดียวกัน)
4. `node next.mjs <loc> status` จน "failing 0 · not written 0" · ถ้า agent ตาย/ค้าง: `node next.mjs <loc> redo <i>` แล้วแจกใหม่
5. **ก่อน assemble:** `node stale.mjs <loc>` — EN ถูกสายอื่นแก้ระหว่างแปลได้ (hi เจอ 8 บท) ถ้ามี stale: `node stale.mjs <loc> --refresh` แล้วให้ agent "เติมเฉพาะ id ที่ขาด ห้ามแก้ที่มีอยู่" จน check-unit OK · รีวิว: เทียบ src กับ `reviews-en` เอง
   แล้ว `node assemble.mjs <loc> all` และ `node reviews.mjs <loc> assemble`
6. **ตรวจ (ทั้งหมดต้องดูเอง ไม่ใช่ดูแค่ exit code):**
   - `node _internal/qa/check-entry-rules.mjs` ต้องผ่าน (สำคัญที่สุด — build แดงถ้าไม่ผ่าน)
   - `node _internal/hub-i18n/validate-article-twin.mjs --locales <loc>` — exit 14 เป็นปกติของทุกภาษา ต้องอ่านว่า hit เป็นกลุ่มที่รู้จัก (ดูด้านล่าง)
   - **อักษรระบบอื่นหลุด** (check-unit ไม่จับ — hi เจออักษรเบงกาลี/เปอร์เซียในร่าง agent): สแกนทั้ง units หาอักษรที่ไม่ใช่ภาษาปลายทาง/ละติน แล้วเทียบว่ามีใน src ไหม (ชื่อร้านญี่ปุ่น/จีน + เครดิตไทยใน EN = ปกติ)
   - JSON valid ครบ · ไม่มีอักษรไทย · ลิงก์ `/<loc>/x` และ `/en/x` ในไฟล์ใหม่มีปลายทางจริง
   - grep หาคำวีซ่าผิด (60/90 วันในประโยค visa-free)
   - ⚠️ **เวลาเปิด-ปิด:** agent ชอบแปลง `4pm` → `16:00` ตัวเลขเลยไม่ตรงต้นฉบับ (ja เจอ 17 จุด) ให้แก้ใน unit แล้ว `assemble --force` ใหม่
7. **commit เฉพาะไฟล์ของตัวเอง:** `git add` ทีละ path (ห้าม `git add -A`) · ห้าม push/deploy/สลับ branch ถ้าห้องควบคุมไม่ได้สั่ง

## แนวทาง/กฎที่ต้องรักษา (บทเรียนจาก zh/ru/ko/ja)
- **field ที่แช่แข็ง** (href/src/slug/rank/score/lat/lng/วันที่/รูป ฯลฯ — รายการเต็มใน `SKIP` ของ `lib.mjs`) ไม่ถูกส่งไปแปลเลย และถูกก๊อปจาก EN ทุกไบต์ → แผนที่/ลิงก์ affiliate/รูปไม่มีทางพัง
- **ลิงก์ใน prose** (`<a href>` ใน HTML ที่ layout เข้าไม่ถึง) ถูกเขียนใหม่ตามกฎ link() 3 ทาง: มีหน้าภาษานั้น → `/<loc>/` · ไม่มี → `/en/` · trip/my-list/font-compare → root
- **ห้ามอักษรไทย** ยกเว้นต้นฉบับ EN มีเอง (เครดิตรูป 1 จุดใน mallika-city-1905-kanchanaburi — zh/ko/ja คงไว้)
- **ชื่อธุรกิจคงอักษรละติน** (ร้าน/โรงแรม/คาเฟ่/บาร์) · ชื่อเมืองตาม glossary · ตัวเลขทุกตัวต้องครบ (checkValue ตรวจให้)
- **ไม่เติมข้อเท็จจริง ไม่เขียนว่าไปมาเอง ไม่มีคำเร่งรีบ** (dark-pattern lint ของ build จะจับ)
- ป้ายเวลาแบบคำใน itinerary (`"Afternoon"`) **แปล** — validator จะฟ้องเพราะถือ `time` เป็น frozen แต่ zh/ko/ja ทำแบบเดียวกันหมด (ja = 374 hit จากกลุ่มนี้)
- hit อื่นที่รู้จัก: อีเมล/LINE ใน bangkok-michelin-fine-dining · URL Facebook ใน michelin-rasik-local-kitchen · เครดิตรูปอักษรไทยของ mallika

## ห้าม
- build ทั้งเว็บเอง (ห้องควบคุมทำ) · push · deploy · `git add -A` · สลับ branch · ปิด sparse checkout
- repo เป็น **PUBLIC** — ห้ามใส่ secret/ข้อมูลส่วนตัวในไฟล์ใดๆ
