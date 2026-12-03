# CLAUDE.md — thailandaddict.com

แบรนด์ **เที่ยวไทยเฉพาะทาง** (9 ภาษา ชั้น hub · 9 ภาษาบางส่วนชั้นเนื้อหา) บน Astro static → Cloudflare
Scaffold ยกสถาปัตยกรรมมาจาก wherebest (repo `tourlogy`) แล้ว rebrand

> อ่าน `thailandaddict-handoff.md` สำหรับบริบทและการตัดสินใจยุคแรกเริ่ม (เอกสารนี้เขียนตอน scaffold ยังว่างเปล่า — ดูสถานะปัจจุบันด้านล่างแทน)

---

## ⚠️ ทำงานหลายเครื่องพร้อมกัน — อ่านก่อนเริ่ม

repo นี้มีหลายเครื่อง/หลาย session push เข้า `origin/main` **ตลอดเวลา** เคยปล่อยให้แยกสายกัน 3 สัปดาห์ (2026-06-28 → 07-17) จนกลายเป็น 243 vs 37 commits, 643 conflicts และ**งานซ้ำที่ต้องทิ้ง 4 ก้อน** (แปล EN ชุดเดียวกัน 43 ไฟล์, ลบคำ AI ชุดเดียวกัน, i18n ชั้น hub คนละสถาปัตยกรรม, บั๊กอักษรไทยปนใน he/ar/hi ที่ต่างคนต่างเขียนสคริปต์แก้)
- **`git fetch origin && git merge origin/main` ทุกครั้งก่อนเริ่มงาน และ push ให้ไวที่สุดหลังงานเสร็จ**
- ก่อนจอง/เริ่มงานใหญ่ ดู `_internal/ACTIVE-WORK-CLAIMS.md`
- ⚠️ โฟลเดอร์นี้ถูก **OneDrive + Google Drive sync** ล็อกไฟล์ระหว่าง git operation ใหญ่ → `git merge/reset/checkout` อาจล้มกลางคันด้วย `Invalid argument`/`UNKNOWN` **ให้ย้ำคำสั่งเดิมซ้ำ 2-3 รอบ ผ่านเอง** (อย่าตกใจ ไม่ใช่ repo พัง — HEAD กับ git objects ปลอดภัยเสมอ)
- ⚠️ **อย่าสั่งงานที่อ่านทั้ง build ต่อท้าย build/deploy ทันที** — OneDrive ไล่ sync ไฟล์ใหม่ 19,000 ไฟล์ ทำให้อ่านเหลือ ~0.6 MB/s · sweep ชุดเดียวกันวัดได้ **27 นาที ตอนชนกัน เทียบกับ 13 วินาที ตอนดิสก์ว่าง = 125 เท่า** (กิน CPU แค่ 9.8 วิ = ติด I/O ล้วน ไม่ได้ค้าง) **รันเช็คเร็วก่อน แล้วค่อย sweep ทีหลัง**
- 🚨 **แก้ regex ต้องพิสูจน์ด้วยอินพุตจริง `node --check` ไม่ใช่การพิสูจน์** — เขียน `\b` ผ่านสาย `bash → node -e → string literal` ยุบเหลืออักขระ **backspace U+0008 ตัวจริง** ได้ `/<U+0008>koh<U+0008>/g` ที่ถูกไวยากรณ์แต่ไม่มีวันแมตช์อะไรเลย · syntax check ผ่านฉลุย จนเชื่อว่าแก้สำเร็จอยู่ 3 รอบ (2026-09-16) · ประกอบ backslash ด้วย `String.fromCharCode(92)` แล้วทดสอบค่าที่ได้จริงเสมอ
- 🚨 **Agoda throttle การยิงเป็นชุด — และ "เด้งไปหน้า /city/" ไม่ใช่หลักฐานว่า slug ตาย** · ยิง 2,265 slug เรียงกันได้ error 943 ครั้ง แล้วพอยิงซ้ำก็เริ่มตอบ **502** ส่วนเบราว์เซอร์ได้ body ว่าง 0 ไบต์ · ตอนโดนจำกัด Agoda อาจโยนไปหน้ารวมโรงแรมทั้งเมืองเหมือนกับตอน slug ตายจริง ทำให้แยกไม่ออก (2026-09-25) · **จะสรุปว่า slug ตายได้ ต้องเทียบเป็นคู่ในรอบเดียวกัน** — URL ฝั่งหนึ่งเข้าหน้าโรงแรมได้ อีกฝั่งไม่ได้ ภายใต้เงื่อนไขเดียวกัน (แบบที่ใช้จับ 14 คู่ลิงก์ผิดโรงแรม) · สแกนทั้งเว็บต้องหน่วงเวลาและแบ่งเป็นช่วง ๆ
- 💡 **ฟีด Agoda ของเจ้าของใช้ URL แบบ `partners/partnersearch.aspx?hid=<id>` = id ไม่ใช่ชื่อ** → โรงแรมเปลี่ยนชื่อ/เปลี่ยน slug แล้วลิงก์ไม่ตาย · ไฟล์ `_internal/audit/cache/agoda-th.jsonl` (65,417 แถวไทย) สกัดจาก zip 2.8 GB ใน ~21 วิ **กรองด้วย `countryisocode === "TH"` ไม่ใช่คำว่า Thailand** — ฟีดเป็นภาษาไทยทั้งโลก (`country` ของเดนมาร์กเขียนว่า "เดนมาร์ก")

## 🧭 แผนหลัก + การตัดสินใจของ owner (2026-10-27 · อ่านก่อนวางงานใหม่)

> 📌 **เริ่มงานรอบใหม่ อ่าน `_internal/HANDOFF-2026-12-03.md` ก่อน** — สถานะล่าสุด · บันทึกงาน · แนวทาง · แผน · ข้อควรรู้ถ้าใช้ Claude คนละไอดีบนเครื่องนี้ (บทเรียนเก่าเรื่องย้ายบัญชี/deploy ยังอยู่ใน `_internal/HANDOFF-2026-10-29.md`)

แผนหลักปัจจุบัน = **`_internal/DEVELOPMENT-PLAN-v5-travel-app.md`** (เป้า: แอปเที่ยวไทยเฉพาะทางอันดับ 1 ของโลก) — แผน v1–v4 และ REDESIGN-BLUEPRINT ยังเป็นบริบท แต่ถ้าขัดกัน v5 ชนะ
- **ทำ Native App iOS + Android (React Native + Expo) + เว็บที่มีข้อมูลครบ** บนแพลตฟอร์มข้อมูลเดียว (D1 + Worker API + MCP) — PWA เป็นแค่สะพาน
- **เราไม่ได้ไปสถานที่จริง** → ทุกข้อเท็จจริงต้องมาจาก ≥2 แหล่งอิสระ + วันที่ + confidence (high/medium/low/unknown) · ห้ามเขียนว่า "ไปมาเอง"
- 🚨 **ห้าม scrape/เก็บ/วิเคราะห์ข้อมูล Google Maps หรือ Street View ด้วย AI แล้วเก็บผล** (Google Maps Platform Terms §3.2.3 แก้ไข 26 ส.ค. 2026 ห้ามชัด รวมถึงใช้ฝึก/ทดสอบ AI) · แสดง Google แบบสดในแอปพร้อมเครดิตได้ · ภาพถนนที่วิเคราะห์ด้วย AI ได้ = Mapillary/KartaView (เปิด, ใส่เครดิต)
- AI ทุกตัว (planner, concierge) เลือกได้เฉพาะสิ่งที่อยู่ใน DB และต้องผ่าน validator ที่เป็นโค้ด · ไม่รู้ = "ไม่ทราบ"
- รายได้หลายทาง (affiliate ทุกขั้นของทริป, สมาชิก, B2B API, สปอนเซอร์ติดป้าย) แต่ **อันดับไม่ขึ้นกับค่าคอม** และไม่มี dark pattern
- กฎเข้าประเทศมาจาก `astro/src/data/entry-rules.json` ที่เดียว · `_internal/qa/check-entry-rules.mjs` ทำ build แดงเมื่อข้อมูลเก่าเกิน 120 วันหรือหน้าไหนเขียนขัด

## 📊 สถานะปัจจุบัน (อัปเดต 2026-07-17 หลัง merge ใหญ่ — นับจากไฟล์จริง ไม่ใช่ประมาณ)

**เนื้อหา:** รีวิวโรงแรม 2,401 (TH+EN ครบ) · roundup 397 (TH+EN ครบ) · บทความ 4,407 (TH+EN ครบ) — ครบ 77 จังหวัด + 33 ย่าน กทม. + เกาะ/โซน (เกาะเต่า/ลันตา/พีพี/ไร่เลย์/เกาะยาว/เขาสก) รวมคลัสเตอร์ Klook (กิจกรรม/ทัวร์จองได้)
**หน้า hub:** `city-*` 89 · `area-bangkok-*` 33 · `region-*` 6 · `activities-*` 84 · + destinations/near-me/michelin-finder/trip/search
**ภาษา — 2 ชั้น คนละกลไก (สำคัญ):**
- **ชั้น hub:** th 228 · en 225 · zh/ru/ko/ja/hi/he/ar ภาษาละ 223 หน้า
  - 30 หน้าเมืองหลัก = `gen-hubs.mjs` สร้างตรงจาก `_internal/province-data-<loc>/` (คำแปลอยู่ใน**ข้อมูล** → regenerate กี่ครั้งก็ไม่หาย)
  - อีก 193 หน้า = `_internal/i18n/localize.mjs` + `tm.<loc>.json` (22k คีย์/ภาษา) แปลง DOM ของหน้า EN (คำแปลผูกกับ**สตริง EN** → **EN เปลี่ยนเมื่อไหร่ coverage ร่วงเงียบๆ**)
- **ชั้นเนื้อหา:** zh 393 ไฟล์ · ru/ko/ja/hi/he/ar ภาษาละ 384 (รีวิว ~342 + roundup 30 + บทความ ~12) — route `pages/<loc>/[slug].astro` ครบ 7 ภาษา
**รวมทั้งเว็บ:** build ได้ **17,107 หน้า** · deploy จาก account `chatmaliwan` (ดู [[cloudflare-deploy-account]])
**212 posts เดิม:** ย้าย/ตัดสินใจแล้ว 195/209 (อีก 14 ตั้งใจข้าม — cache อยู่ที่ `_internal/migration/oldposts/`)

**งานถัดไปที่ยังไม่ทำ:**
- **✅ ลิงก์เสียทั้งเว็บ = 0 (จาก 84,907 · 2026-07-18, deploy a7a6bbf5)** — audit เต็มเว็บ (`node _internal/wf/audit-site.mjs`) ปิดครบทุกชั้น:
  1. **audit tool:** สอน `isValidInternal` ว่า `/go/b` `/api/*` = worker route ไม่ใช่ไฟล์ (−38,627 false pos) — เพิ่ม worker route ใหม่ต้องอัปเดตด้วย
  2. **hub layer** (`localize.mjs`): bare relative → `/<loc>/` ถ้ามี twin ไม่งั้น `/en/` (−45,000) · และ `/en/X`→`/<loc>/X` เช็ค avail ก่อน (avail รวม hub + content-<loc> แล้ว)
  3. **content layer** (3 layout): `link()` 3-way ผ่าน `localizedSlugSet()` ใน `lib/locales.ts` — in-locale twin→`/<loc>/` · EN page→`/en/` · **`ROOT_ONLY_SLUGS` (trip/my-list/font-compare)→root** · strip locale prefix รับทั้ง `/en/x` และ `en/x` (กัน `/en/en/`)
  4. **prose ใน content-<loc> JSON:** raw `<a href>` ที่ set:html เข้าไม่ถึง link() → rewrite เป็น absolute (1,015 จุด)
  5. **structured href:** card/CTA (`it.href`/`c.href`/`ctaHref`) wrap ผ่าน `link()` — เดิมบางตัวใช้ `goB()` ซึ่งผ่านเฉพาะ booking.com เลยปล่อย internal เป็น bare
  - ⚠️ **รักษาไว้:** เพิ่มหน้า root-only ใหม่ → ใส่ใน `ROOT_ONLY_SLUGS` · แก้ layout link() แล้วรัน audit ซ้ำเสมอ
  - ✅ **audit-site.mjs กรอง href ที่ JS ประกอบตอน runtime (`'<a href="' + it.href`, `${...}`) เองแล้ว** — ตัวเลข "dead internal links" อ่านตรงได้เลย ไม่ต้อง filter มืออีก (เดิมมี phantom 5,952)
- **✅ โรงแรมเดียวกันลง 2 slug — เจ้าของตัดสินแล้ว 2026-09-16: ทำ 301 รวมเป็นหน้าเดียว** (เดิมเป็นตาราง 8 คู่ที่รอตัดสินใน `_internal/SESSION-END-2026-07-18.md`) · สแกนด้วยชื่อ + เลขที่อยู่ที่ตรงกันเจอ **28 โรงแรม 57 หน้า** · กติกาที่เจ้าของเลือก: เก็บหน้าที่มีลิงก์เข้ามากกว่า เสมอกันดูเมืองท่องเที่ยวแล้วดู slug · rebrand เก็บชื่อปัจจุบัน (Emerald Cove → Dinso) · **2 โรงแรมสลับไปเก็บหน้าที่มีคำแปลครบ 9 ภาษา** (Anantara Hua Hin เก็บหน้าประจวบฯ · Crystal Hotel เก็บหน้าหาดใหญ่) เพราะหน้าที่เก็บตามกติกามีแค่ไทย-อังกฤษ · อีก 29 หน้า 301 ไปหน้าที่เก็บ ครบทุกภาษาที่หน้านั้นเคยมี
  - **Friday Hotel (อุตรดิตถ์) เอาหน้าออก** — OSM ตั้งชื่อ node ตรงพินของเราว่า "Friday Hotel (closed 2020)" · 301 ไป `/top10-hotels-uttaradit` และตัดออกจาก roundup (12 → 11 โรงแรม ทั้ง TH/EN พร้อมไล่อันดับใหม่) — ระวัง "ห้างฟรายเดย์ / Friday store" ในบทความคือห้างคนละแห่ง ห้ามลบ
  - บันทึกการตัดสิน = `_internal/duplicate-reviews.json` · เครื่องมือ = `_internal/merge-duplicate-reviews.mjs` (ชี้ลิงก์ใหม่ + ตัดรายการซ้ำ + ลบไฟล์ทุกภาษา + ลบแถวในสโตร์) และ `_internal/gen-duplicate-redirects.mjs` (เขียน `worker-redirects.js` ที่รากรีโป · `worker.js` ตอบ 301 ก่อนตกไปหา static asset · เก็บเฉพาะ path สะอาด แล้วตัด `.html` ตอน lookup = ครอบคลุมทั้งสองรูปแบบ URL ด้วย entry เดียว)
  - 🚨 **`astro/public/_redirects` จำกัด 100 กฎ และนับ *ทุก* กฎ ไม่ใช่เฉพาะกฎที่มี `*`** — ประโยคที่เคยเขียนไว้ตรงนี้ว่า "static rule ไม่กินโควตา dynamic 100 ข้อ (Cloudflare ให้ 2,000)" **ผิด** และเป็นเหตุให้ deploy ล้มจริง 2026-09-16: ใส่ไป 280 กฎ แล้วโดนปฏิเสธทั้งก้อนด้วย `Line 108: Maximum number of dynamic _redirects rules limit of 100 exceeded [code: 100324]` — บรรทัด 108 คือ**กฎที่ 101 พอดี** · asset อัปขึ้นครบแล้วแต่ Worker version ไม่ผ่าน → ของเดิมยังเสิร์ฟอยู่ (ไม่พัง แต่ของใหม่ก็ไม่ขึ้น) · **301 จำนวนมากให้ไปไว้ใน `worker-redirects.js` ซึ่งไม่มีโควตา** · `check-duplicate-redirects.mjs` มี gate กันไว้แล้วว่า `_redirects` ต้อง ≤100 กฎ
  - ⚠️ **`_internal/gen-redirects.mjs` รันไม่ได้แล้ว** — `_internal/migration/manifest.json` ถูกลบตอนเก็บกวาดเครื่องมือ WP (93208dc42) · ถ้ารัน `_internal/bulk-redirects.csv` ที่อัปโหลดเข้า Cloudflare Bulk Redirects ไว้จะถูกเขียนทับให้สั้นลง
- **✅ เปลี่ยน slug ของรีวิว (คนละเรื่องกับการรวมหน้า — หน้ายังอยู่ แค่ย้าย URL)** = `node _internal/rename-review-slug.mjs <old> <new> [--apply]`
  - ทำให้: ย้ายไฟล์ทุกภาษาที่มี + แก้ฟิลด์ `slug`/`canonicalSlug` + ชี้ทุกลิงก์ที่อ้างถึงไปที่ชื่อใหม่ + แก้คีย์ในสโตร์ที่**คีย์ด้วย slug** (`_internal/hotel-coords.json` · `_internal/pin-fixes.json`) — คีย์ค้างจะทำให้พินหลุดจากแผนที่เงียบๆ และทำให้ `live-verify-*` ฟ้องผิดกับหน้าที่ปกติดี
  - **ไม่แตะ 3 อย่างโดยตั้งใจ:** ชื่อไฟล์รูปที่มี slug เก่า (เป็น*ชื่อไฟล์* ไม่ใช่ลิงก์ — แก้แล้ว object บน R2 พัง) · ไฟล์ที่ generator สร้าง (near-me/search index · feeds · `review-coords.json` · `city-*.html` — prebuild สร้างใหม่จากเนื้อหาเอง แก้มือ = งานเสียเปล่า) · รายงาน QA ที่ลงวันที่ไว้ (`qa-ledger` · `verdicts-*` · `site-audit-report` — เขียนทับ = ปลอมประวัติ)
  - แล้วใส่รายการใน **`_internal/renamed-slugs.json`** → `node _internal/gen-duplicate-redirects.mjs --apply` → 301 เก่า→ใหม่ ไปอยู่ใน `worker-redirects.js` ชุดเดียวกับหน้าที่ถูกรวม (export ชื่อ **`MOVED_PAGES`** เพราะแมปนี้ถือทั้ง "รวมหน้า" และ "เปลี่ยนชื่อ") · แยกไฟล์จาก `duplicate-reviews.json` เพราะไฟล์นั้นคือ**บันทึกการตัดสินเรื่องหน้าซ้ำ** การเปลี่ยนชื่อไม่ใช่หน้าซ้ำ
  - 🚨 **ต้องเช็คว่า slug ใหม่ไม่ได้กลายเป็น key ในแมป** ไม่งั้นหน้า 301 วนหาตัวเองไม่รู้จบ — เป็นความเสี่ยงเฉพาะของการเปลี่ยนชื่อ (การรวมหน้าไม่มีทางเจอ เพราะหน้าเก่าถูกลบไปแล้ว) · `sweep-merged-links.mjs` อ่าน `renamed-slugs.json` ด้วยแล้ว: slug เก่าต้องไม่เหลือเป็นลิงก์ที่ไหนเลยทั้ง build
  - ตัวอย่างแรก 2026-09-16: Hotel Icon `…-sukhumvit-22` → `…-sukhumvit-2` (ชื่อเรื่อง · h1 · ที่อยู่ · เนื้อหา และพินใน OSM บอก Sukhumvit 2 หมดแล้ว ผิดแค่ URL · เจ้าของเลือกเปลี่ยน slug + 301)
- **คำ "ลงตัว" 1,436 ครั้ง (39% ของรีวิว)** — คำไทยถูกต้อง ไม่ใช่คำต้องห้าม แต่กลายเป็น template crutch · จะ de-cliché ไหม = judgment call ของเจ้าของ (คำ AI ต้องห้ามจริง = 0 แล้ว)
- **✅ รูปแผนที่ placeholder = 0 (จาก 717 ไฟล์ · 2026-07-18, deploy 3c816c7f)** — 60 รีวิวที่ไม่มีรูปแผนที่จริง เลิกโชว์รูปปลอม แล้วทำ **ที่อยู่ (`mapAddr`) เป็นลิงก์ไป lat/lng จริงบน Google Maps** แทน · `mapImg` เป็น optional ใน schema แล้ว · รีวิวที่มีรูปจริง 2,341 ตัว (6,490 หน้า) ไม่เปลี่ยน
  - ⚠️ **รักษาไว้:** รีวิวใหม่ที่ไม่มีรูปแผนที่รายโรงแรม → **อย่าใส่ `mapImg` เลย** (ปล่อยว่าง = ได้ลิงก์แผนที่จริงอัตโนมัติ) ห้ามยืมรูปแผนที่ของโรงแรมอื่นมาใส่
- **✅ GA4 ใช้งานจริง (2026-08-09)** — Measurement ID จริง `G-JDXCTEMMFB` ใส่ครบ 4 จุด (`Analytics.astro`, `gen-hubs.mjs`, หน้าแรก 9 ภาษา, `trip.html`/`trip-budget.html` × 9 ภาษา) ยืนยันแล้วผ่าน GA realtime report เห็น active users จริง
- **✅ Byline จริง (อัปเดต 2026-08-09)** — มี real named editor แล้ว: **"Doctor Chat"** (บรรณาธิการบริหารและผู้ก่อตั้ง) — ข้อมูลจริงอยู่ที่ `astro/src/data/editorial.json` (ชื่อ/role/bio/รูป, มี comment กำกับ "REAL owner-editor... NEVER put a fabricated person here") ดึงเข้า Person schema + byline ทุกหน้า Review/Article/Roundup อัตโนมัติผ่าน `ArticleLayout.astro`'s `hasEditor`/`_edName` — ถ้าไฟล์เนื้อหามี `data.author.name` เอง จะ override ชื่อนี้ ไม่งั้น fallback มาที่ Doctor Chat (ไม่ใช่ "ทีมบรรณาธิการ ThailandAddict" generic แบบเดิมอีกแล้ว)
- **✅ cornerstone/pillar content (2026-08-09)** — `first-time-thailand.json` (มีอยู่แล้วจากก่อนหน้า) + `where-to-go-thailand.json` (เทียบ 10 จุดหมายตาม 8 สไตล์ทริป, สร้างใหม่) ทั้งคู่ TH+EN โปรโมทจริงจากหน้าแรกทั้ง 9 ภาษา (section "เริ่มต้นตรงนี้") ไม่ใช่แค่ฝังลึกใน `plan-your-trip.html` เหมือนเดิม
- **✅ ย่าน กทม. ทั้ง 33 มีแท็บ "แผนเที่ยว" จริงแล้ว (2026-08-25)** — เดิมทุกย่านมีแต่ข้อความ "กำลังจัดทำ"; ตอนนี้ทุกย่านมี `<area>-half-day-plan.json` (TH+EN) สร้างจากสถานที่จริงในไฟล์ top10 เดิมของย่านนั้น ไม่ได้เขียนขึ้นใหม่ · แก้บั๊ก `hoodHub()` ที่ See/Eat/Plan tab ไม่เคยเรียก `artCards()` มาก่อนด้วย (บทความเก่าก็โดน orphan จากหน้า hub ตัวเอง)
- ⚠️ **audit-site.mjs รู้จัก `/go/b` `/api/*` เป็น worker route แล้ว** (ไม่นับเป็น dead) — ถ้าเพิ่ม worker route ใหม่ อัปเดต isValidInternal ด้วย

---

## สถาปัตยกรรม
- **Astro static build** · `build: { format: 'file' }` · `trailingSlash: 'never'` → flat `.html`, clean URL
- **Content collections** (`astro/src/content.config.ts`):
  - `reviews` / `articles` / `roundups` (TH, source of truth)
  - `reviews-en` / `articles-en` / `roundups-en` (ใต้ `/en/`) ครบ 100% · และ `-zh/-ru/-ko/-ja/-hi/-he/-ar` (ใต้ `/<loc>/`) บางส่วน — ดูสถานะด้านบน
  - แต่ละ entry = ไฟล์ JSON 1 ไฟล์ ตาม schema → render ผ่าน `src/pages/[slug].astro` (TH) / `src/pages/en/[slug].astro` (EN) + Layout
- **Layouts**: `ReviewLayout.astro` (รีวิวโรงแรมเดี่ยว) · `RoundupLayout.astro` (Top N) · `ArticleLayout.astro` (บทความทุกประเภท รวม Klook activity cluster — reuse eat-ranking render engine เมื่อมี `restaurant` block)
- **public/** = static HTML hub pages (city/area/region/country/activities/index + ภาษาอื่นใน `public/<lang>/`) + assets (images, css, js) เสิร์ฟตรง ไม่ผ่าน Astro content collection
- **i18n hub layer**: `_internal/i18n/localize.mjs` เดิน DOM ของหน้า EN แล้วแทนที่ข้อความผ่าน translation-memory (`_internal/i18n/tm.<lang>.json`) — เขียนหน้าใหม่ที่ `astro/public/<lang>/`. `_internal/i18n/tm-tool.mjs` = chunk/merge tool สำหรับแปลทีละก้อน
- **Deploy**: Cloudflare อ่าน `astro/dist` (ดู `wrangler.jsonc`) · build = `cd astro && npm install && npm run build` (รัน `prebuild.mjs` ก่อนเสมอ = gen-hubs → gen-home → gen-sitemap → gen-search-index → gen-home-index → gen-feeds → gen-near-me · **`gen-hubs.mjs` อยู่ใน prebuild แล้ว** (รันเป็นตัวแรก) ไม่ต้องรันเองอีก)

## โครงไฟล์
```
astro/
  src/content.config.ts        schema (reviews/roundups/articles × TH+EN) · default addressCountry 'TH'
  src/content/{reviews,roundups,articles}/           *.json (TH, source)
  src/content/{reviews,roundups,articles}-en/         *.json (EN, ครบ 100%)
  src/content/{reviews,roundups,articles}-{zh,ru,ko,ja,hi,he,ar}/  *.json (บางส่วน — ชั้นเนื้อหา)
  src/layouts/{ReviewLayout,RoundupLayout,ArticleLayout}.astro
  src/styles/{review,roundup}.css
  src/pages/[slug].astro · src/pages/en/[slug].astro · src/pages/{zh,ru,ko,ja,hi,he,ar}/[slug].astro
  public/                      index.html, city-*.html, area-bangkok-*.html, region-*.html,
                                activities-*.html, sitemap.xml, robots.txt, images/
  public/<lang>/               zh, ru, ar, he, hi, ja, ko — hub-layer mirror (223 หน้า/ภาษา)
_internal/
  gen-hubs.mjs                 auto-gen hub pages (city/area/region/activities) — locale-aware
  gen-sitemap.mjs              sitemap.xml (ครบ 9 ภาษา + hreflang)
  i18n/                        localize.mjs, tm-tool.mjs, tm.<lang>.json, locales.mjs
  I18N-FULL-SITE-PLAN.md       แผน Phase 2 (แปลเนื้อหาเต็ม 7 ภาษาที่เหลือ)
  build-test.sh                validation build (temp dir นอก repo)
  wf/                          audit/validation scripts ต่างๆ
.claude/skills · .claude/agents
```

## Build / test (เครื่องนี้ C:\Users\Imac)
- 🚀 **Deploy (ตั้งแต่ 2026-10-28 production อยู่บัญชี chatoccmed):** `env -u CLOUDFLARE_API_TOKEN npm run deploy` — env token เดิมเป็นของบัญชีเก่า · ใช้ `wrangler login` (OAuth) · `wrangler.jsonc` ปักบัญชี B, ทางถอย `wrangler.A.jsonc` · **ตรวจ route ของ Worker ด้วย `-H "Sec-Fetch-Mode: navigate"` เสมอ** (คลิกจริงที่ไม่ใช่ไฟล์จะได้ 404 ถ้าไม่มี `run_worker_first: true`)
- **Node v24** อยู่ที่ `~/nodejs` — bash: `export PATH="$HOME/nodejs:$PATH"` ก่อน (PowerShell ไม่โหลด PATH นี้)
- **Python ใช้ไม่ได้** → ใช้ Node / PowerShell แทน
- clean build (กัน stale cache): `rm -rf astro/.astro astro/node_modules/.astro` ก่อนเสมอเวลา build ใหญ่
- production build script ตั้ง `--max-old-space-size=8192` ไว้แล้ว (`astro/package.json`) — ที่สเกลปัจจุบัน (~17,100 หน้า) ยังไม่ OOM แต่เคยเจอตอน ~13k+ หน้าถ้า Windows commit-memory ตึง (ดู memory `attraction-rollout-pipeline`)
- **อัปรูปขึ้น R2 (ตั้งแต่ 2026-12-03 = bucket `thailandaddict-images` บน chatoccmed → `img.thailandaddict.com`):** `node _internal/upload-r2-api.mjs --dry-run` ดูก่อน แล้วรันจริงโดยไม่มี `--dry-run` (ใส่ path เฉพาะไฟล์/โฟลเดอร์ได้) · ใช้ token จาก `wrangler login` ได้เลย ไม่ต้องมี `~/.r2-creds` · สคริปต์เช็คกับ Cloudflare ว่า bucket เสิร์ฟ `img.thailandaddict.com` ก่อนเขียน และไม่ยอมเขียนลงบัญชี chatmaliwan · อัปเฉพาะโฟลเดอร์ที่อยู่ใน `astro/public/.assetsignore` (`images/_cards/` ไปกับ deploy ไม่ต้องอัป) · bucket เก่าใน chatmaliwan = สำรอง ห้ามลบ (เจ้าของตัดสินแล้ว)
- pre-push check: `bash _internal/build-test.sh` — รัน **dark-pattern lint** (ห้ามสร้างความเร่งรีบ/ของใกล้หมดปลอม) + **Booking→CJ revenue guard** (`_internal/qa/check-booking-cj.mjs` — พิสูจน์ว่า wrapper ทำงานจริง: ต้องเจอลิงก์ที่ wrap แล้ว ≥4,000 และลิงก์ booking.com ดิบ = 0) ทั้งคู่ต้องผ่านก่อน push
- **ชุดตรวจแผนที่/ลิงก์ = `_internal/audit/`** (ย้ายเข้า repo 2026-09-16 · เดิมอยู่ใน scratchpad ของเซสชันและหายทุกครั้งที่ปิด)
  - `bash _internal/audit/run-local-checks.sh` — 15 ชุดกับ `astro/dist` **ก่อน** deploy · `bash _internal/audit/run-prod-checks.sh` — 12 ชุดกับเว็บจริง **หลัง** deploy
  - ข้างในมี `live-verify-*` 11 ตัว · `check-duplicate-redirects` · `sweep-merged-links` (ไล่ลิงก์ค้างทั้ง build ไม่ใช่แค่ไฟล์ที่ diff) · และตัวหาหลักฐานพิน 4 ตัว (`street-audit-nostore` · `street-evidence-hotels` · `recheck-hotel-drops` · `audit-hotel-pins`)
  - path เป็น relative จากตัวสคริปต์เอง (`import.meta.dirname`) ใช้ได้ทุกเครื่อง ไม่ผูกกับ session id
  - 🚨 **`_internal/audit/cache/` อยู่ใน .gitignore** — เก็บ snapshot + แคช reverse-geocode (~3 MB) · **clone ใหม่จะไม่มีไฟล์พวกนี้ และชุดตรวจจะ "ผ่าน" ทั้งที่ตรวจน้อยลงเงียบๆ** (2026-09-16: ขาด `hub-maps-before-eat.json`/`hub-maps-before.json` → eat 292→260 · areas 252→216) · ถ้าตัวเลขต่ำกว่าที่เคย ให้ดู `cache/` ก่อนเป็นอย่างแรก
  - 🚨 **เพิ่ม batch ใหม่ใน `pin-fixes.json` เมื่อไหร่ ต้องใส่ `--batch <ชื่อ>` ใน runner ทั้งสองตัวด้วย** ไม่งั้นพินชุดนั้นไม่ถูกตรวจเลย และ suite ยังขึ้นว่า "ผ่านหมด" (2026-09-16: moves 692 แทนที่จะเป็น 708)
  - **`_internal/pin-keeps.json`** = พินที่ตรวจแล้วและ**ตั้งใจคงไว้/ตั้งใจไม่ปัก** พร้อมหลักฐาน · `pin-fixes.json` เก็บแค่ move/drop การ "ไม่ทำอะไร" จึงไม่เหลือร่องรอยและถูกทักซ้ำทุกรอบ · `street-audit-nostore.mjs` อ่านไฟล์นี้แล้วข้ามให้

## 🗺️ ข้อมูลแผนที่ (LOCKED · สเปกเต็ม = `_internal/MAP-DATA-POLICY.md`)
- **ไม่เดาพิกัด** — พินที่ผิดแย่กว่าไม่มีพิน · ไม่มีพิกัด = โชว์ที่อยู่เป็นลิงก์ Google Maps · พิกัดน้อยกว่า 60% = แผนที่ไม่ขึ้น
- **ห้ามใช้จุดกลางจังหวัด/อำเภอ/ถนนแทนตำแหน่งสถานที่** — `precision:'road'` เก็บไว้ในสโตร์ได้ แต่ห้ามเขียนลงเนื้อหา
- **ODbL: attribution ต้องมีคำว่า "contributors" + ลิงก์ใบอนุญาต** ไม่ใช่ของประดับ — เคยหลุดไป 1,311 หน้า
- 2 gate บังคับ: `check-coords.mjs` (exit 11, 8 ข้อ) · `check-map-attribution.mjs` (exit 12) — อยู่ใน `build-test.sh` แล้ว
- **Leaflet self-host แต่ tile ไม่ได้ self-host** — ประโยคเดิมตรงนี้เขียนว่า self-host ทั้งหมด ซึ่ง**ผิด** (ตรวจ 2026-09-24): `ArticleLayout.astro` · `RoundupLayout.astro` · `gen-hubs.mjs` ดึงจาก `https://{s}.tile.openstreetmap.org` ตรงๆ = เซิร์ฟเวอร์ชุมชนฟรีของ OSMF ซึ่งนโยบายเขาไม่ให้ใช้ระดับนี้ · **86 ฮับจะจอขาวพร้อมกันถ้าโดนตัด และไม่มี fallback** · ไม่มี Google Maps Platform / ไม่มี API key ในสาย build (ส่วนนี้ยังจริง)

## มาตรฐานเนื้อหา (ยกจาก wherebest — LOCKED)
- **โทน v2-clean**: เพื่อนเล่าให้เพื่อน · ห้าม slang `อ่ะ/ปะ/แหละ/ล่ะ` · ห้ามคำ AI `ตอบโจทย์/โดดเด่น/ครบครัน/ระดับโลก/สุดยอด/อันซีน`
- **Honesty / EEAT**: "เสียงจากรีวิวจริง" · ห้ามอ้างไปพักเอง · verify โรงแรมว่ามีจริงก่อนเขียน · ห้ามใส่วันที่ "ตรวจสอบแล้ว" ปลอม (ต้องมาจาก `modifiedDate`/`factCheckedDate` จริงเท่านั้น — ดูบทเรียนใน memory `site-quality-audit-2026-07`)
- **1 h1 ต่อหน้า** · canonical/og/hreflang · JSON-LD (มีใน layout แล้ว) · self-host รูป (R2 bucket, ดู `IMG_BASE` ใน layout)

## 🏷️ แบรนด์ / สโลแกน / ฟอนต์ (LOCKED — ใช้ทุกหน้า)
- **สโลแกน TH:** `Thailandaddict ชีวิตติดเที่ยว — ที่สุดของที่พัก ที่กิน ที่เที่ยว ทั่วไทย`
  - tagline = "ชีวิตติดเที่ยว" · descriptor = "ที่สุดของที่พัก ที่กิน ที่เที่ยว ทั่วไทย"
- **สโลแกน EN:** `Thailandaddict — Explore Thailand Like a Local`
- ใช้ใน: `<title>`/meta/og · hero (h1 = "ชีวิตติดเที่ยว") · footer (ft-tag = EN slogan, ft-desc = TH) ของทุกหน้า
- **ฟอนต์ไทย (LOCKED):** body = `-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Noto Sans Thai', 'Sarabun', sans-serif` · หัวข้อ Latin = Fraunces serif (Thai fallback → iOS/Noto sans) · UI/ตัวเลข = Outfit

## Affiliate IDs
- Agoda `cid=1965862` · Trip.com `Allianceid=6861268&SID=312919111` · Klook `aid=121442`
- **LOCKED: id อยู่ที่ `astro/src/lib/affiliate.ts` ที่เดียว** — `stampAffiliate()` ติด param ให้ URL ของ Agoda/Trip/Klook **ตอน render** ผ่าน `goB()` ในทั้ง 3 layout → URL เปล่าในข้อมูลถูกติดตราอัตโนมัติ (เดิม id ฝังอยู่ในข้อมูลอย่างเดียว ทำให้ `heroSub2Href` รั่วออกแบบไม่มี id: Agoda 4 + Trip 78 · แก้แล้ว 2026-07-18)
  - URL ที่มี param อยู่แล้วจะไม่ถูกทับ (แคมเปญเฉพาะกิจชนะ default)
- **Booking.com** ผ่าน CJ (Commission Junction) — PID `101809619` + deep-link ad `17293139` — เส้นทาง `/go/b?u=<encoded booking url>&sid=<slug>` → worker.js 302 ไปยัง CJ tracking link (ดูรายละเอียดเต็มใน memory `booking-cj-affiliate`, ⚠️ อย่าใช้ PID `101763824` — เป็นของเว็บอื่น)
  - **LOCKED: id อยู่ใน `worker.js` ที่เดียวเท่านั้น** — ห้ามฝัง CJ link ตรงใน HTML/layout อีก (เคยมีแบบ `cjB()` + ad `17289009` ฝังใน 13k ไฟล์ · merge 2026-07-17 ถอดออกหมดแล้ว) เปลี่ยน CJ = แก้ worker 10 บรรทัด + deploy 30 วิ ไม่ต้อง rebuild 17k หน้า
  - ⚠️ ad `17289009` ที่เครื่องอื่นเคยใช้ ยังไม่ยืนยันว่าอันไหน track ถูก — **เช็ค CJ dashboard ว่า ad ไหนมี click จริง** ถ้าผิดแก้ที่ `CJ_BOOKING.adid` ใน worker.js จุดเดียว
  - ✅ 2026-07-18: หน้าแรกทั้ง 9 ภาษายังมี CJ link ฝังตรงใน HTML (ad `17289009` ตกค้างจาก merge) — เปลี่ยนเป็น `/go/b?u=…&sid=home|<loc>-home` แล้ว · `17289009` เหลือ 0 ใน public/
- **GetYourGuide** — โค้ดมี placeholder `__GYG_PARTNER_ID__` ค้างอยู่ใน 6,538 ไฟล์ (owner ตัดสินใจแล้วว่ายังไม่รีบแก้ ณ 2026-07-11 — ไม่ต้องถามซ้ำ)

## Skills / Agents (`.claude/`)
- skills: `thailandaddict-activity-ranking` · `thailandaddict-klook-province` · `thailandaddict-restaurant-ranking` · `tourlogy-city-content` · `tourlogy-city-roundup-checklist`
- agents: roundup-builder · hotel-reviewer · food-writer · attraction-writer · quality-auditor (งานเขียน = Opus)

## 🎨 Design system — "Andaman Deck" (owner เลือก 2026-09-08 · กำลังโรลเอาต์)
> **⚠️ อ่านก่อน:** ชุดสี "Vibrant Island Pop" ด้านล่าง **ถูกแทนที่แล้ว** owner เลือกทิศทาง **A · Andaman Deck** + ใช้ค่า **Night Market เป็นโหมดมืด** (2026-09-08)
> - **แหล่งความจริงเดียว** = `_internal/shell/tokens.css` → `_internal/gen-shell.mjs` → `astro/public/css/shell.<contenthash>.css` (ต้อง content-hash เพราะ `_headers` ตั้ง `/*.css` immutable 1 ปี)
> - สเปกเต็ม = `_internal/REDESIGN-BLUEPRINT-2026-09.md` §2 (ทางเลือก) · §3 (design system) · §4 (app shell) · §5 (รายหน้า) · §6 (planner)
> - **กฎที่สำคัญที่สุด:** `teal-700 #075E65` เป็นพื้นทึบ = "อยู่ในทริปแล้ว" **เท่านั้น** · **coral = งานบรรณาธิการ ห้ามเป็นปุ่ม** · mango = ของหายาก (Michelin/รางวัล) ~1% ของพิกเซล
> - โหมดมืดใช้สีเน้น**ขั้น 300** (`#80C5C9`) ไม่ใช่ teal-700 · ความสูงของชั้นวัดด้วยความสว่าง ไม่ใช่เงา
> - typography: **คง Sarabun** + Outfit · ทิ้ง Fraunces/Noto Sans Thai · self-host woff2 บน R2 · `฿ U+20BF` ต้องอยู่ใน **Latin** subset · **ห้าม letter-spacing ภาษาไทย** · Thai line-height ≥ 1.75 · ทุก line-clamp ต้องมี `padding-block`
> - prototype (Phase 1) อยู่ที่ `astro/public/_proto/` — noindex, ไม่ลิงก์จากเว็บ, ลบได้ใน commit เดียว
>
> ↓ ด้านล่างนี้เก็บไว้เป็นประวัติของชุดสีเดิม (ยังเป็นสิ่งที่ production เสิร์ฟอยู่จนกว่าจะโรลเอาต์เสร็จ) ↓

### (ประวัติ) "Vibrant Island Pop" — ชุดสีเดิม
เอกลักษณ์เฉพาะ thailandaddict (ฉีกจาก wherebest blue/orange · owner เลือก C) — ใช้**ทุกหน้า** ทั้ง hub + layout รีวิว/roundup/บทความ
- **Palette:** teal `#06B6D4` (+dk `#0891b2`) · coral `#FB7185` (+dk `#f43f5e`) · mango `#FBBF24` · ink `#0F172A` · sub `#64748b` · bg ขาว `#ffffff` · soft section `#f1fbfd` · border `#e6eef2`
- **Fonts:** Outfit 800/900 (display/หัวข้อ/ชื่อโรงแรม/rank/คะแนน — sans หนา ไม่ใช่ serif) · Sarabun (body ไทย) · Outfit (UI/ปุ่ม/label)
- **สไตล์:** สดใส มนโค้งใหญ่ (การ์ด 20–26px · ปุ่ม 12px · pill 999px) · เงาสีสด · gradient (hero teal→coral, ปุ่ม, score)
- **Booking buttons:** Agoda=coral gradient · Booking=teal · Trip=ink · rank tile=teal gradient · score=mango→amber gradient pill · rating bars=teal→coral
- **ต้นแบบ/design-system reference = `astro/public/index.html`** (`<style>` block + nav/footer chrome) — หน้า hub อื่นก๊อป block นี้ · layout รีวิว/roundup/บทความ ฝัง palette เดียวกันใน CSS + inline `<style>`
- favicon = teal `T` (`%2306B6D4`) · chrome ร่วม nav/footer เหมือนกันทุกหน้า
- (เคยลอง A "Modern Tropical Editorial" cream/teal/Fraunces — owner เลือก C แทน · ห้ามใช้ token A เดิม `#0E7C6B`/`#FF6B4A`/cream/Fraunces)

## 🌐 ภาษา (i18n) + เมืองท่องเที่ยว (LOCKED policy · แผนเต็ม = `_internal/I18N-AND-TOURISM-CITY-PLAN.md` + `_internal/I18N-FULL-SITE-PLAN.md`)
- **9 ภาษา:** th·en·zh·ru·ko·ja·he·ar·hi · ⚠️ he+ar = RTL (`dir="rtl"` — ทำถูกต้องแล้วในทุกหน้าที่ deploy)
- **ชั้น hub (226 หน้า: home + country + tourist-cities + 6 region + city-* 89 + area-bangkok-* 33 + activities-* 84 + misc):** ✅ ครบ 9 ภาษา 100% แล้ว (deploy แล้ว)
- **ชั้นบทความ/รีวิว/roundup (6,563 ไฟล์):** ยังมีแค่ TH+EN — Phase 2 ที่ยังไม่เริ่ม ต้องมี language-shard worker infra ก่อน (ทะลุ 20,000 ไฟล์/worker ถ้าทำเต็ม 1 ภาษาเพิ่ม)
- **กติกาทอง:** โครงสร้าง/เลย์เอาต์/ดีไซน์เหมือนกันทุกภาษา เปลี่ยนเฉพาะ "ข้อความที่แสดง" + ทิศอ่าน
- **เครื่องมือ:** `_internal/i18n/localize.mjs <lang...> <slugs...>` (build ต้อง regenerate ทุกภาษาที่ live พร้อมกันในคำสั่งเดียว เพื่อให้ hreflang อ้างอิงกันครบ) · `tm-tool.mjs split|merge|status <lang>` (chunk/merge translation memory) · **⚠️ ก่อนประกาศภาษาไหน "ครบ 100%" ต้อง `--collect` string สดใหม่เสมอ — coverage แอบร่วงเงียบๆ เมื่อเว็บโตขึ้น** (ดูบทเรียนเต็มใน memory `i18n-rollout-progress`)
