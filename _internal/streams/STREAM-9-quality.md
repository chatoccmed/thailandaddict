# สาย 9 — คุณภาพ SEO และการเติบโต (Quality, SEO & Growth)

> ห้องหลัก: `s9-quality` · เริ่ม 2026-12-03 · ไฟล์นี้คือ backlog ที่มีชีวิตของสาย 9 (ห้องนี้แก้ไฟล์นี้เท่านั้น)
> อ่านคู่กับ: `_internal/WORKSTREAMS-PLAN-2026-12.md` · `_internal/VERIFICATION-POLICY.md` · `_internal/MAP-DATA-POLICY.md` · `CLAUDE.md`
> ตัวเลขทุกตัวในไฟล์นี้วัดเองเมื่อ 2026-12-03 (บอกไว้ว่ารันอะไร) ถ้าไม่ได้รันเองจะเขียนว่า **ไม่ได้รันซ้ำ**
> 🔁 **คนที่มาทำต่อ (Claude คนละบัญชี): อ่าน `_internal/streams/STREAM-9-HANDOFF.md` ก่อน** — วิธีเริ่ม · กติกา · บันทึกงาน · แผนต่อ

---

## 1. หน้าที่ (charter)

1. **กันงานจำนวนมากพังเงียบ ๆ** — สายอื่นจะส่งงานเข้ามาเยอะ (สาย 1 ~3,000 หน้าเจาะลึก × หลายภาษา) สาย 9 ถือ "ด่านตรวจ" และ "เช็คลิสต์รับงาน" (ข้อ 5) ที่ทุกชุดต้องผ่านก่อนห้องควบคุม deploy
2. **ดูแลด่านตรวจให้พูดความจริง** — ด่านที่แดงทั้งที่ไม่มีอะไรผิด (false red) หรือเขียวทั้งที่ตรวจน้อยลง (silent pass) เป็นงานของสายนี้ ด่านใหม่ต้องพิสูจน์ว่าจับของผิดได้ก่อนใช้ (VERIFICATION-POLICY §6.4)
3. **รายงานสุขภาพเว็บรายสัปดาห์** ให้ owner เป็นภาษาไทยง่าย ๆ (ข้อ 4)
4. **การมองเห็นบนการค้นหาและ AI** — Search Console, sitemap, schema, hreflang, llms.txt, ชุด 50 คำถามวัดการถูก AI อ้าง (ข้อ 6)
5. **ภายหลัง:** หน้าร้านแอป (ASO) 9 ภาษา + โซเชียล/วิดีโอ (ข้อ 7 — รอ owner ตัดสิน N.5)

**ไม่ใช่หน้าที่สาย 9:** แก้เนื้อหาของสายอื่นเอง (แจ้งเจ้าของสายแทน) · build/deploy/push (ห้องควบคุมทำ) · ตัดสินเรื่องที่ owner ยังไม่ตอบ

**วิธีทำงานที่ปลอดภัยในโฟลเดอร์ร่วม (บทเรียนวันแรก):** สคริปต์ QA บางตัว **เขียนรายงานทับไฟล์ใน repo** — `audit-articles.mjs` เขียน `_internal/qa/ARTICLE-AUDIT.txt` · `audit-site.mjs` เขียน `_internal/wf/site-audit-report.json` · รันในโฟลเดอร์ร่วมแล้วจะทิ้งไฟล์ที่ถูกแก้ไว้ให้ห้องอื่นเห็น (วันนี้เผลอรัน `audit-articles` 1 ครั้ง → คืนไฟล์ด้วย `git checkout` แล้ว ผลเก็บไว้ใน scratchpad) · **ต่อไปรันจากสำเนาใน scratchpad เสมอ** และ backlog ข้อ B7 จะเพิ่มตัวเลือก `--out`

---

## 2. รายการด่านตรวจ (gate inventory) — ผลวันนี้ 2026-12-03

ที่รัน: โฟลเดอร์ร่วม `~/Sites/thailandaddict` (ด่านที่อ่านซอร์ส) · build ของห้องควบคุม `~/tl-build-ta/astro/dist` แบบอ่านอย่างเดียว (ด่านที่อ่าน build — 22,314 หน้า HTML, commit `cde41344`)

### 2.1 ด่านใน `bash _internal/build-test.sh` (ก่อน push)

| ด่าน (exit) | พิสูจน์อะไร | ผลวันนี้ | เจ้าของการแก้ |
|---|---|---|---|
| dark-pattern lint (3) | ไม่มีเร่งเร้า/ของใกล้หมด/นับถอยหลังปลอม | ✅ ผ่าน (0) | — |
| i18n keys (6) | คีย์ `tx()` ไม่เปลี่ยน (ไม่งั้นตกเป็นอังกฤษเงียบ ๆ) | ✅ ผ่าน | — |
| homecopy (13) | ตารางข้อความหน้าแรก 9 ภาษา คีย์/ตัวแทน `{p}` `%n` ตรงกัน | ✅ ผ่าน | — |
| **twins (14)** | ไฟล์แปลมีบล็อก/ตัวเลข/HTML เท่ากับฉบับอังกฤษ ไม่มีช่องที่ยังไม่แปล | ❌ **2,305 จุด** (zh 798 · ru 641 · ko 479 · ja 387 · hi/he/ar ผ่าน) + เตือน 240 · รอบบ่ายลดเป็น **2,268** (zh 788 · ru 623 · ko 479 · ja 378) | **สาย 3** (เนื้อหาแปล) · สาย 9 ทบทวนกติกา "ช่องห้ามแปล" (ดูข้อ 3 #2) |
| rtl (7) | CSS ใช้ทิศแบบ logical (he/ar) | ✅ ผ่าน | — |
| **snapshots (8)** | หน้าที่ generator สร้างไม่เก่ากว่า generator | ❌ ในโฟลเดอร์ร่วม (646 ไฟล์ "เก่ากว่า 0.0 ชม.") · ✅ **ผ่าน** ใน `~/tl-build-ta` | **สาย 9** — แดงหลอก (ข้อ 3 #4) |
| coords (11) | ไม่มีพินมั่ว/สลับ/ใช้จุดกลางจังหวัด | ❌ 6 พินตอนเช้า → ✅ **ผ่าน** หลัง `06fb0d40` | ปิด |
| mapattr (12) | มีเครดิต OSM "contributors" + ลิงก์ใบอนุญาตทุกหน้าที่มีแผนที่ | ✅ ผ่าน | — |
| Booking→CJ (4) | ลิงก์ Booking ทุกตัวผ่าน `/go/b` ไม่มีลิงก์ดิบ | ✅ ผ่าน (38,227 ลิงก์ wrap · ดิบ 0) — รันกับ `~/tl-build-ta` | — |
| ranking (16) | อันดับไม่ขึ้นกับค่าคอม (ด่านของสาย 7) | ✅ ผ่าน · ต่อเข้า build-test 2026-12-03 ค่ำ (ห้องควบคุมอนุมัติ) | สาย 7 |
| placeholders (17) | ไม่มีลิงก์ affiliate `__TOKEN__` ใหม่เกิน baseline (ด่านของสาย 7) | ✅ ผ่าน · ต่อเข้า build-test 2026-12-03 ค่ำ | สาย 7 |
| file-count (—) | ไม่เกินเพดานไฟล์ Cloudflare | ✅ 22,600 / เพดานกันชน 90,000 (จริง 100,000) | — |
| touch-targets (5) | ปุ่มกดใหญ่พอบนมือถือ | **ไม่ได้รันซ้ำ** (ต้องเปิด Chrome headless) | สาย 9 รันรอบหน้า |

### 2.2 ด่านใน `npm run deploy` / `npm run verify`

| ด่าน | พิสูจน์อะไร | ผลวันนี้ |
|---|---|---|
| entry-rules (13) | ข้อมูลวีซ่า/เข้าประเทศไม่เกิน 120 วัน + ไม่มีหน้าไหนเขียนขัด | ✅ ผ่าน — ตรวจเมื่อ 2026-10-27 (37 วัน) · 22,297 ไฟล์ · 0 ข้อความเก่า · **ต้องตรวจใหม่ก่อน 2027-02-24** |
| page-coverage | ไฟล์เนื้อหาทุกไฟล์ได้หน้าจริงใน dist และ > 2 KB | ✅ 20,260/20,260 |
| file-count | ดูบน | ✅ |

### 2.3 ชุดตรวจอื่น (ไม่ได้อยู่ใน gate อัตโนมัติ)

| เครื่องมือ | ผลวันนี้ |
|---|---|
| `node _internal/wf/audit-site.mjs` (รันสำเนาใน scratchpad ชี้ไปที่ dist ของห้องควบคุม, 13 วิ) | ลิงก์ภายในเสีย **0** · หน้ากำพร้า TH **1** = `font-compare` (หน้า dev, มี `noindex`) · affiliate Agoda/Trip/Klook ติด id ครบ (missing 0) · รูปในเครื่องหาย **7 หน้า — ทั้งหมดอยู่ใน `_proto/`** (prototype `noindex`, ไม่ลิงก์จากเว็บ) · รูปซ้ำในหน้าเดียว >2 ครั้ง 10,401 หน้า / รูปเดียวกันข้ามหน้า 8,855 URL (ยังไม่ได้แยกว่าตั้งใจหรือไม่) |
| `node _internal/qa/audit-articles.mjs` (ไม่ใช่ gate) | คำต้องห้าม 0 · **ไฟล์ EN มีอักษรไทยหลุด 48 ไฟล์** (ส่วนมาก `top10-activities-*`) · **จำนวนบล็อก EN≠TH 12 ไฟล์** — ⚠️ ตอนรันมีห้องอื่นแก้ไฟล์ร้านอาหาร 8 ไฟล์ค้างอยู่ ต้องยืนยันซ้ำบน tree ที่สะอาด |
| `_internal/audit/run-local-checks.sh` (15 ชุด) · `run-prod-checks.sh` (12 ชุด) | **ไม่ได้รันซ้ำ** — และ **`_internal/audit/cache/` ไม่มีอยู่ทั้งในโฟลเดอร์ร่วมและใน `~/tl-build-ta`** (gitignored, ไม่ตามมากับ clone) → ตามคำเตือนใน CLAUDE.md ชุดนี้จะ "ผ่าน" ทั้งที่ตรวจน้อยลง **ห้ามเชื่อผล "ผ่าน" ของชุดนี้บนเครื่องนี้จนกว่าจะแก้ (ข้อ 3 #5)** |
| ตรวจเว็บจริง (curl `Sec-Fetch-Mode: navigate`, 12 URL หน่วง 1 วิ) | `/` `/en/` `/city-nan` `/zh/city-nan` `/en/top10-hotels-nan` `/trip` `/robots.txt` `/llms.txt` = 200 · sitemap 200 (8.98 MB, 16,302 URL ในไฟล์เดียว) · slug เก่า Hotel Icon `…-22` → 301 ไป `…-2` ทั้ง TH/EN ✅ · JSON-LD บนหน้า roundup ครบ (Article, ItemList, FAQPage, BreadcrumbList, Person, Organization) |
| `check-shell-identity.mjs` · `live-verify-*` · `scan-dead-agoda-slugs` | **ไม่ได้รันซ้ำ** (Agoda ต้องหน่วง/แบ่งช่วง — ไม่ทำในรอบเตรียม) |

---

## 3. ปัญหาคุณภาพที่เปิดอยู่ — เรียงตามความเสี่ยง (ยืนยันแล้ว 2026-12-03)

| # | ปัญหา | ขนาดที่วัดได้ | ทำไมสำคัญ | เจ้าของ / ขั้นต่อไป |
|---|---|---|---|---|
| 1 | **แผนที่พึ่งเซิร์ฟเวอร์ไทล์ฟรีของ OSM** (`tile.openstreetmap.org`) | **2,245 หน้า** ใน dist (ไม่ใช่แค่ 86 ฮับ — รวมหน้าบทความ/roundup ที่มีแผนที่) · มาจาก 3 ไฟล์: `ArticleLayout.astro` · `RoundupLayout.astro` · `gen-hubs.mjs` | นโยบายของ OSMF ไม่ให้ใช้หนักระดับนี้ · ถ้าโดนตัด แผนที่ 2,245 หน้าว่างพร้อมกัน ไม่มี fallback | สาย 2+6 มีแผน PMTiles บน R2 อยู่แล้ว (WORKSTREAMS §4) · สาย 9: ขอให้ owner จัดลำดับ (คำถาม Q3) · ไฟล์ที่ต้องแก้เป็นไฟล์กลาง ต้องจองก่อน |
| 2 | **ด่าน twins แดง 2,305 จุด** | zh 798 · ru 641 · ko 479 · **ja 387 (ใหม่ — มาจากชุดญี่ปุ่น `20e42ec3`)** · ตัวเลขโตจาก 2,285 ที่ห้องควบคุมจดไว้ | build-test แดงตลอด = คนจะชินกับการข้ามด่าน → ของผิดจริงหลุดได้ | **สาย 3** แก้เนื้อหา · สาย 9 แยกว่าจุดไหนเป็น "ผิดจริง" (ยังไม่แปล) กับ "กติกาเข้มเกิน" (เช่นช่อง `time` ที่แปล "Afternoon"→"下午" ถูกนับว่าแก้ช่องห้ามแปล) แล้วเสนอสาย 3 |
| 3 | ~~**พินผิด 6 จุด** (zh/ru)~~ ✅ **แก้แล้ว** `06fb0d40` (ห้องอื่น) — ด่าน coords ผ่าน (ตรวจซ้ำ 2026-12-03) | — | — | ปิด |
| 3b | **โรงแรม 22 คู่ใช้ลิงก์ Agoda เดียวกัน** (ใหม่ — จาก B1, ข้อ 5.1) | 44 หน้า TH (+ EN/ภาษาอื่นที่มีคู่) | หน้าซ้ำแข่งกันเองใน Google **หรือ** ปุ่มจองพาไปผิดโรงแรม — ทั้งสองแบบผิด · การสแกน 2026-09-16 ใช้ชื่อ+เลขที่อยู่ จึงไม่เจอชุดนี้ | **owner ตัดสิน (Q8)** → เทียบเป็นคู่ทีละคู่ (หน่วงตาม Agoda throttle) → รวม 301 หรือแก้ลิงก์ |
| 4 | **ด่าน snapshots แดงหลอกในโฟลเดอร์ร่วม** | 646 ไฟล์ "เก่ากว่า 0.0 ชม." · ผ่านใน `~/tl-build-ta` | ด่านเทียบเวลา**ไฟล์**ของหน้า กับเวลา **commit** ของ generator → ถ้า commit ทั้งคู่พร้อมกัน หน้าถูกเขียนก่อน commit ~30 วิ จึงแดงทุกครั้ง | ✅ แก้แล้ว 2026-12-03 (B2) |
| 5 | **ชุดตรวจแผนที่/ลิงก์ไม่มี cache บนเครื่องนี้** | `_internal/audit/cache/` ไม่มี (ทั้ง 2 ที่) | "ผ่าน" ปลอม — CLAUDE.md บันทึกไว้ว่าเคยตรวจน้อยลง 10–15% แบบเงียบ ๆ | **สาย 9** (B3) — ทำให้ runner แดงเมื่อ cache หาย + หาวิธีสร้าง cache คืน (ไฟล์ snapshot บางตัวต้องสร้างจากเวอร์ชันเก่า — ถามห้องควบคุมก่อนดาวน์โหลดอะไร) |
| 6 | **ยังไม่มีด่านกันหน้าบาง/หน้าซ้ำ/หน้าไม่มีแหล่ง** | ไม่มีเครื่องมือเลย (ค้นแล้ว) · page-coverage ดูแค่ "> 2 KB" | สาย 1 จะเพิ่ม ~3,000 หน้า × ภาษา — ถ้าไม่มีด่าน Google อาจมองทั้งเว็บว่าเนื้อบาง | **สาย 9** (B1) — ต้องเสร็จ **ก่อน** สาย 1 ขยายเกินน่าน |
| 7 | **ไม่มีตัวเลขคนเข้าเว็บ/การ index** | Search Console · GA4 · Cloudflare Analytics ยังเข้าไม่ได้ (`owner-tasks.md`: Claude in Chrome ไม่เชื่อมต่อ) | วัดไม่ได้ว่างานไหนได้ผล · ไม่เห็นหน้าที่ Google ไม่ index | **owner** (Q2) |
| 8 | **อักษรไทยหลุดในไฟล์ EN 48 ไฟล์ + บล็อก EN≠TH 12 ไฟล์** | จาก `audit-articles.mjs` (ไม่ใช่ gate จึงไม่มีใครเห็น) | ผู้อ่านต่างชาติเห็นภาษาไทยกลางประโยค · บล็อกไม่เท่ากัน = เนื้อหาหายไปในฉบับหนึ่ง | 🔁 ตรวจแล้ว 2026-12-03: ไทย 48 ไฟล์ = เครดิตช่างภาพ (ถูกต้อง) หลุดจริง 2 จุด · บล็อกไม่เท่า 12 ไฟล์ → **ปิดแล้ว 9:** 8 หน้าด่าน/การเดินทาง (`ban-hat-lek-border` `betong-first-timer-guide` `hat-yai-getting-around` `khlong-luek-poipet-border` `getting-around-{koh-lipe,mukdahan,nakhon-phanom,nong-khai}`) TH มี tip ลิงก์ wherebest เพิ่ม 1 บล็อก **ตั้งใจ** (ห้องควบคุมตัดสิน 2026-12-03, `de3ff6d3`) → `audit-articles.mjs` ยกเว้นเฉพาะกรณี "TH มากกว่า 1 บล็อก + บล็อกนั้นลิงก์ wherebest + ลำดับ kind ที่เหลือตรงกับ EN" (`--selftest` 5 กรณี) · `where-to-go-thailand` สาย 1 แก้แล้ว (`2d56f0ea`) · **ค้าง 3** `chiang-mai-getting-around` `wat-mahathat-sukhothai` `wat-phra-that-lampang-luang` (EN ยาวกว่ามาก) อยู่ใน backlog สาย 1 (`873aa76f`) ไม่ด่วน |
| 9 | **`llms.txt` ล้าสมัย** | เขียนว่ามีแค่ "Thai และ English" (จริง 9 ภาษา) และอ้าง "รีวิวจาก Google…" เป็นที่มา | เป็นไฟล์ที่ AI อ่านเพื่อเข้าใจเว็บ — ข้อมูลผิดตรงนี้ส่งต่อไปที่คำตอบของ AI | ✅ แก้แล้ว 2026-12-03 (B6) · รอ deploy |
| 10 | **sitemap เป็นไฟล์เดียว 8.98 MB / 16,302 URL** | เพดาน Google 50,000 URL หรือ 50 MB ต่อไฟล์ | ยังไม่เกิน แต่ +3,000 หน้า × 9 ภาษา จะเข้าใกล้ 50,000 | **สาย 9** (B8) — แยกเป็น sitemap index ตามภาษา/ประเภท (`gen-sitemap.mjs` เป็นไฟล์กลาง ต้องจอง) |
| 11 | **ข้อมูลเข้าประเทศ/`factCheckedDate` ต้องตรวจใหม่ก่อน 2027-02-24** | gate ผ่านอยู่ (37 วัน) | หลัง 120 วัน build จะแดงเอง | สาย 2 (ข้อมูล) · สาย 9 เตือนล่วงหน้าในรายงานรายสัปดาห์ตั้งแต่ 2027-01-24 |
| 12 | หน้ากำพร้า `font-compare` + รูปหาย 7 หน้าใน `_proto/` | ทั้งคู่ `noindex` ไม่ลิงก์จากเว็บ | ไม่กระทบผู้ใช้/SEO แต่ทำให้รายงานไม่เป็นศูนย์ | owner/สาย 6 ตัดสินว่าจะลบ `_proto/` + `font-compare` ไหม (Q5) · หรือสาย 9 สอน audit ให้ข้าม |

---

## 4. รายงานสุขภาพเว็บรายสัปดาห์ (รูปแบบให้ owner)

ส่งทุกวันจันทร์ ผ่านห้องควบคุม · ภาษาไทยง่าย ๆ · ยาวไม่เกิน 1 หน้าจอ · ตัวเลขทุกตัวมาจากคำสั่งที่รันจริงในสัปดาห์นั้น (ถ้าไม่ได้รัน เขียนว่า "ไม่ได้ตรวจ")

```
รายงานสุขภาพเว็บ ThailandAddict — สัปดาห์ที่ <วันที่ถึงวันที่>

สรุปหนึ่งบรรทัด: 🟢 ปกติ / 🟡 มีเรื่องต้องดู / 🔴 มีของพังบนเว็บจริง

1) เว็บจริงตอนนี้
   - หน้าหลัก + หน้าสุ่ม 20 หน้า เปิดได้: <x>/20
   - ลิงก์ภายในเสีย: <n> (สัปดาห์ก่อน <n>)
   - deploy สัปดาห์นี้: <จำนวน> ครั้ง · ล่าสุด <Worker version>

2) ด่านตรวจก่อนขึ้นเว็บ: ผ่าน <x> / <ทั้งหมด>
   - ที่ยังแดง: <ชื่อด่าน> — <พังเพราะอะไร> — <สายไหนแก้> — <คาดว่าเสร็จ>

3) งานที่ขึ้นเว็บสัปดาห์นี้ (ผ่านเช็คลิสต์รับงานแล้ว)
   - <สาย> · <หน้าใหม่ n หน้า> · <ภาษา> · ผ่าน/ตีกลับ <n>

4) คนเข้าเว็บและ Google (เมื่อได้สิทธิ์อ่านแล้ว)
   - คลิกจาก Google: <n> (<+/-%>) · หน้าที่ถูก index: <n>/<n>
   - หน้าที่ Google ไม่ยอม index มากที่สุด: <ประเภท>
   - AI อ้างเรา: <x>/50 คำถาม (วัดเดือนละครั้ง)

5) เรื่องที่ใกล้ครบกำหนด
   - กฎเข้าประเทศ: ตรวจล่าสุด <วันที่> · ต้องตรวจใหม่ก่อน <วันที่>

6) ต้องการให้ owner ตัดสิน (ถ้ามี): <คำถามสั้น ๆ ข้อละบรรทัด>
```

---

## 5. เช็คลิสต์รับงาน — ทุกชุดของทุกสายต้องผ่านก่อนห้องควบคุม deploy

**ขั้นตอน:** สายส่ง commit (เฉพาะไฟล์ตัวเอง) + บอกขอบเขตชุด → สาย 9 รันเช็คลิสต์แบบอ่านอย่างเดียว → เขียนผล **ผ่าน / ตีกลับ (พร้อมรายการ)** ในโฟลเดอร์บันทึกร่วม → ห้องควบคุม build + gate + deploy → สาย 9 ตรวจเว็บจริงหลัง deploy
**หลักการ:** ตัวตรวจเป็นโค้ด ตัดสินแบบเดิมทุกครั้ง · AI ใช้แค่ช่วยอ่านสุ่ม ไม่ใช่ผู้ตัดสิน · ตัวเลขเกณฑ์ใน ⓘ เป็น **ข้อเสนอ** รอสาย 1 + owner ตกลง (Q1)

### A. ด่านโครงสร้าง (มีอยู่แล้ว — ต้องเขียวทั้งหมด)
- [ ] `build-test.sh` ทุกด่านเขียว (ยกเว้นด่านที่ห้องควบคุมประกาศว่า "แดงเพราะของเก่า" — ชุดใหม่ต้องไม่เพิ่มจำนวนจุดแดงของด่านนั้น)
- [ ] page-coverage: ทุกไฟล์ในชุดได้หน้าจริง · dead internal links ของทั้งเว็บ = 0 · หน้ากำพร้าใหม่ = 0
- [ ] coords + mapattr: พินใหม่ทุกจุดมีแหล่ง (`precision: poi`) ไม่มีพิกัดก็ไม่ใส่
- [ ] dark-pattern lint + คำต้องห้าม (`ตอบโจทย์/โดดเด่น/ครบครัน/ระดับโลก/สุดยอด/อันซีน`) = 0 · ไม่มีคำว่า "ไปมาเอง/พักเอง/ลองชิมแล้ว"
- [ ] Booking→CJ guard · affiliate id ติดครบ · ลิงก์จองมี `rel=sponsored`

### B. หน้าบาง (thin content) — ด่านใหม่ B1
- [ ] ⓘ หน้าเจาะลึก: เนื้อความหลัก (ไม่นับเมนู/ท้ายหน้า/กล่องจอง/FAQ ที่ก๊อปกัน) **TH ≥ 1,200 ตัวอักษรไทย · EN ≥ 250 คำ** และมีข้อเท็จจริงเฉพาะของสถานที่นั้น ≥ 3 ข้อ (จาก `place` block: ที่อยู่ เวลาเปิด ช่วงราคา ฯลฯ)
- [ ] ⓘ หน้าจัดอันดับ: ≥ 5 รายการจริง (ไม่เติมให้ครบ 10 — ทำ "top-6" อย่างซื่อตรงได้ ตามแนวทางเดิมของย่านบางซื่อ)
- [ ] สถานที่ที่หาแหล่งได้ไม่พอ → **ไม่สร้างหน้า** (รวมไว้ในหน้าจัดอันดับแทน) ดีกว่าหน้าบาง

### C. หน้าซ้ำ / เกือบซ้ำ — ด่านใหม่ B1
- [ ] `<title>` และ meta description ไม่ซ้ำกับหน้าอื่นในภาษาเดียวกัน
- [ ] ⓘ ความเหมือนของเนื้อความ (shingle 5 คำ/5 ตัวอักษรไทย, Jaccard) กับหน้าอื่นในภาษาเดียวกัน **< 0.5** · 0.5–0.7 = ตีกลับให้เขียนใหม่ · ≥ 0.7 = ซ้ำ
- [ ] ไม่ชนกับหน้าที่มีอยู่แล้ว (คำค้นเดียวกัน เช่น getting-around ซ้อน 82 คู่ที่เพิ่งรวม) · สถานที่เดียวกันไม่มี 2 slug (บทเรียน 28 โรงแรม 57 หน้า)
- [ ] ⓘ ประโยคแม่แบบ (ประโยคเดียวกันซ้ำในหน้าเกิน 20% ของชุด) ≤ 5% ของเนื้อความ — กันอาการ "ลงตัว 1,436 ครั้ง"

### D. ลิงก์ภายใน
- [ ] หน้าใหม่ทุกหน้ามี **ลิงก์เข้า ≥ 2** จากหน้าที่มีอยู่ (ฮับจังหวัด + หน้าจัดอันดับของมัน) และ **ลิงก์ออก ≥ 3** ไปหน้าที่เกี่ยวข้อง (ไม่นับเมนู)
- [ ] ลิงก์ข้ามภาษาไปเฉพาะคู่แปลที่มีอยู่จริง (`link()` / `localizedSlugSet()`)

### E. Schema / SEO ทางเทคนิค
- [ ] h1 เดียว · canonical ชี้ตัวเอง · hreflang เฉพาะภาษาที่มีจริง + x-default
- [ ] JSON-LD ถูกประเภท (Article / ItemList / Hotel / Restaurant / TouristAttraction) และผ่านตัวตรวจโครงสร้าง · `dateModified`/`factCheckedDate` มาจากวันที่จริงเท่านั้น · author = Doctor Chat (จาก `editorial.json`)
- [ ] หน้าใหม่อยู่ใน sitemap พร้อม lastmod จริง

### F. แหล่งข้อมูล (VERIFICATION-POLICY)
- [ ] หน้าเจาะลึกมีบล็อก `place` ตาม `PLACE-SCHEMA-v1.md` และ **ผ่าน `db/scripts/check-place.mjs` ของสาย 2** (เมื่อสาย 2 ส่งแล้ว)
- [ ] ทุกค่าใน `place` ชี้ `sources[]` ที่มีจริง (url + วันที่เห็น) · confidence คำนวณโดยโค้ด ไม่ใช่คนเขียน
- [ ] เรื่องเสี่ยง (วีซ่า สุขภาพ ปิดถาวร halal เรือมรสุม การเข้าถึง) = high + ลิงก์ทางการ
- [ ] ไม่มีค่าจาก Google Maps/Street View ถูกเก็บ · รูปมีเครดิตและใบอนุญาต

### G. สุ่มอ่านด้วยตา
- [ ] สาย 9 อ่าน **5% ของชุด (อย่างน้อย 5 หน้า)** แบบสุ่ม: อ่านรู้เรื่องไหม · ข้อเท็จจริงตรงกับแหล่งที่อ้างไหม (เปิดแหล่งดูจริง) · โทนเพื่อนเล่าให้เพื่อน
- [ ] ⓘ เจอข้อเท็จจริงผิด ≥ 1 จุดในหน้าที่สุ่ม → ตีกลับทั้งชุดให้ตรวจซ้ำ (ไม่ใช่แก้แค่หน้าที่เจอ)

### H. ชุดแปล (สาย 3)
- [ ] ด่าน twins ของไฟล์ในชุด = 0 · ไม่มีอักษรภาษาต้นทางหลุด (ไทยใน EN, ไทยใน he/ar/hi)
- [ ] ⓘ สุ่มให้ผู้อ่านภาษานั้นอ่าน 3 หน้า/ภาษา/ชุด เมื่อมีผู้ตรวจภาษา (ยังไม่มี — Q7)

### 5.1 เครื่องมือ = `_internal/qa/check-batch-quality.mjs` (B1 ✅ 2026-12-03) — ผลวัดกับเนื้อหาเดิม

ตรวจข้อ B–D + entity + บล็อก `place` (เตือน) โดยอัตโนมัติ · ข้อ A ใช้ด่านเดิม · ข้อ E–G ยังเป็นงานคน/งานของสาย 2
- `--selftest` ✅ จับได้ครบ 8 กรณีผิด (หน้าบาง · ก๊อปหน้าเดิม · title ซ้ำ · placeId ซ้ำ · ลิงก์ตาย · ไม่มีใครลิงก์มา · จัดอันดับ 3 รายการ · ประโยคแม่แบบ) และหน้าจริง 188/400 ผ่านทุกข้อ
- วิธีวัด: เนื้อความ = ข้อความในทุกช่องที่เป็นร้อยแก้ว (ไม่นับเมนู ลิงก์ รูป ราคา ปุ่มจอง `related`/`rail` และ quickAnswer) · เกือบซ้ำ = shingle (TH 20 ตัวอักษร · zh/ja 8 · ภาษาอื่น 5 คำ) สุ่ม 1/4 แล้วคิด Jaccard · ประโยคแม่แบบ = ท่อน ≥25 ตัวอักษรไทย/≥40 ตัวอักษรละติน ที่พบใน ≥10 หน้าอื่น · ลิงก์เข้าแบบซอร์ส = JSON + snapshot ใน `astro/public` · `--dist` = นับจาก build จริง

**วัดกับหน้าที่มีอยู่แล้ว 7,161 หน้า/ภาษา (`--all th|en`) — เพื่อดูว่าเกณฑ์ตึงแค่ไหน ไม่ได้ใช้ตีกลับของเก่า:**

| ข้อ | TH | EN | อ่านว่า |
|---|---|---|---|
| ผ่านทุกข้อ | 4,805 (ลิงก์เข้านับจากซอร์ส) | 4,872 (ลิงก์เข้านับจาก build) | ตัวเลขหลังแก้การนับรายการของ engine `ranked` |
| หน้าบาง | 16 (ชุด `bangkok-to-*` ~1,000–1,150 ตัวอักษร) | 4 | เกณฑ์ 1,200 / 250 ไม่ตึงเกิน — หน้า p10 = 4,173 ตัวอักษร / 1,144 คำ |
| จัดอันดับ < 5 รายการ | 14 | 14 | หน้า top-3/top-4 ที่มีอยู่ |
| เกือบซ้ำ ≥ 0.5 | 43 | 43 | เกือบทั้งหมดเป็นชุด `where-to-stay-<จังหวัด>` (0.53–0.57 ต่อกัน = เขียนจากแม่แบบเดียว) + คู่โรงแรมซ้ำ · หน้าปกติ p90 = 0.11 |
| ประโยคแม่แบบ > 15% | 146 | 81 | ชุด `bangkok-to-*` 20–27% · p50 = 2.7% |
| title/meta ซ้ำ | 4 | 4 | คู่ Sala Samui (เป็นคู่โรงแรมซ้ำด้วย) |
| **สถานที่เดียวกัน 2 หน้า** | **52 หน้า = 22 คู่** | เดียวกัน | ดูรายการด้านล่าง |
| ลิงก์ออก < 3 | 44 | 44 | หน้าที่เที่ยวครอบครัวบางหน้ามี 2 |
| ลิงก์เข้า < 2 | 2,185 (ซอร์ส) · 2,550 (build) | 2,150 (build) | **~1/3 ของเว็บมีหน้าลิงก์มาแค่ 0–1 หน้า** เช่นรีวิวโรงแรมที่ลิงก์จาก roundup เดียว · ⚠️ ตอนวัด build ห้องควบคุมกำลัง build ทับอยู่ ตัวเลขฝั่ง build คลาดได้ |

**22 คู่โรงแรมที่ใช้ลิงก์ Agoda เดียวกัน** (`[name]` = ชื่อ+เมืองตรงกันด้วย) — ยังไม่ได้แก้ รอ owner (Q8):
```
review-130-hotel-residence-bangkapi-bangkok = review-130-hotel-residence-bangkok [agoda][name]
review-art-mai-gallery-nimman-chiang-mai = review-art-mai-gallery-nimman-hotel-chiang-mai [agoda][name]
review-bangkok-patio-bangkok = review-patio-luxury-suites-bangkok [agoda]
review-bedgasm-poshtel-cafe-nimman-chiang-mai = review-bedgasm-poshtel-x-cafe-nimman-chiang-mai [agoda][name]
review-best-western-plus-wanda-grand-chaeng-watthana-bangkok = review-best-western-plus-wanda-grand-nonthaburi [agoda]
review-cape-nidhra-hotel-hua-hin-prachuap-khiri-khan = review-cape-nidhra-hotel-huahin [agoda]
review-chang-buri-resort-spa-koh-chang = review-chang-buri-resort-spa-trat [agoda]
review-devasom-hua-hin-resort-huahin = review-devasom-hua-hin-resort-phetchaburi [agoda]
review-hilton-pattaya = review-hilton-pattaya-chonburi [agoda]
review-idyllic-concept-resort-koh-lipe = review-idyllic-concept-resort-satun [agoda]
review-intercontinental-hua-hin-resort-prachuap-khiri-khan = review-intercontinental-huahin [agoda]
review-jamahkiri-dive-resort-spa-koh-tao-surat-thani = review-jamahkiri-resort-spa-surat-thani [agoda]
review-koo-hotel-bangkok = review-koo-hotel-chaeng-watthana-bangkok [agoda]
review-mayflower-grande-hotel-chiang-mai = review-mayflower-grande-hotel-chiang-mai-chiang-mai [agoda]
review-mira-montra-koh-mak = review-mira-montra-resort-koh-mak-trat [agoda]
review-putahracsa-hua-hin-resort-prachuap-khiri-khan = review-putahracsa-huahin [agoda]
review-sala-samui-chaweng-beach-resort-samui = review-sala-samui-chaweng-beach-surat-thani [agoda]
review-sand-sea-resort-krabi = review-sand-sea-resort-railay-krabi [agoda]
review-shantaa-koh-kood = review-shantaa-resort-kohkood-trat [agoda]
review-the-bedroom-railway-hat-yai = review-the-bedrooms-boutique-hotel-hatyai-songkhla [agoda]
review-the-core-chiang-mai-hotel-chiang-mai = review-the-core-gallery-hotel-chiang-mai [agoda]
review-veranda-high-resort-chiang-mai = review-veranda-high-resort-chiang-mai-mgallery-chiang-mai [agoda]
```
ข้อสังเกต: หลายคู่เป็นเมืองท่องเที่ยว vs จังหวัด (hua-hin ↔ prachuap/phetchaburi · koh-chang ↔ trat · koh-lipe ↔ satun) = แบบเดียวกับชุด 28 โรงแรมที่รวมไปเมื่อ 2026-09-16 · แต่บางคู่ชื่อต่างกันจริง (Bangkok Patio ↔ Patio Luxury Suites · The Bedroom Railway ↔ The Bedrooms Boutique) อาจเป็น**ลิงก์ผิดโรงแรม** ไม่ใช่หน้าซ้ำ → ต้องเทียบทีละคู่

### I. ปล่อยเป็นระลอก (กันหน้าบางทั้งเว็บ)
- ⓘ ปล่อยจังหวัดนำร่อง (น่าน) ก่อน → รอ 2–4 สัปดาห์ดูใน Search Console ว่า index ได้กี่ % → ถ้า < 60% ทบทวนเกณฑ์ก่อนขยาย · **ทำได้เมื่อมีสิทธิ์อ่าน Search Console แล้วเท่านั้น (Q2)**

---

## 6. แผน SEO + การถูก AI อ้าง

### 6.1 พื้นฐานที่ต้องแน่น (ทำได้เลยหลังรอบเตรียม)
- robots.txt เปิดให้บอท AI ทุกตัวแล้ว ✅ (OAI-SearchBot, GPTBot, PerplexityBot, ClaudeBot, Google-Extended ฯลฯ)
- แก้ `llms.txt` ให้ตรงความจริง (9 ภาษา · วิธีตรวจข้อมูล "ยืนยันจาก N แหล่ง" · หน้าหลักที่ควรอ้าง) — B6
- sitemap index แยกตามภาษา/ประเภท — B8
- badge "ยืนยันจาก N แหล่ง · วันที่" + `dateModified` ใน schema (VERIFICATION-POLICY §8, ทำร่วมสาย 2) — เป็นสิ่งที่ AI ชอบอ้าง เพราะระบุแหล่ง+วันที่ชัด
- หน้าคำตอบตรง ๆ สำหรับคำถามที่คนถามบ่อย (กฎเข้าประเทศ · ฤดูเรือ · ไปจาก A ไป B) มีย่อหน้าแรกตอบใน 2–3 ประโยค + ตาราง

### 6.2 ชุด 50 คำถามวัดการถูก AI อ้าง (แผน v5 ข้อ B + K)
v5 ตั้งเป้า "ถูกอ้าง ≥ 20% ของชุด 50 คำถามใน 12 เดือน" แต่**ยังไม่มีใครเขียนชุดคำถาม** (ค้นทั้ง repo แล้ว) → ร่างด้านล่าง (ภาษาอังกฤษ · ต้องให้ owner ตรวจ · เวอร์ชันไทย/จีน/รัสเซียทำทีหลัง)

**วิธีวัด (ร่าง):** เดือนละครั้ง ถาม 50 ข้อใน ChatGPT (search) · Perplexity · Gemini · Google AI Mode · Claude → นับว่าคำตอบ**ลิงก์**ไปที่ thailandaddict.com กี่ข้อ (แยกตามเครื่องมือ) · เก็บผลเป็นตารางพร้อมวันที่ใน `_internal/streams/s9-citations/` · ห้ามแก้คำถามระหว่างปี (ไม่งั้นเทียบกันไม่ได้) · **ถามด้วยมือหรือผ่าน API ที่อนุญาตเท่านั้น ห้าม scrape** · ค่าใช้จ่าย/วิธีวัด = owner ตัดสิน (Q4)

| หมวด | คำถาม |
|---|---|
| เข้าประเทศ (5) | 1 How many days can I stay in Thailand without a visa? · 2 What is the TDAC and how do I fill it in? · 3 Do I need proof of onward travel to enter Thailand? · 4 Can I extend a visa-exempt stay in Thailand? · 5 What can't I bring into Thailand (vapes, medicines)? |
| เดินทาง/เรือ (8) | 6 How do I get from Bangkok to Chiang Mai? · 7 Ferry from Krabi to Koh Phi Phi — times and season · 8 Are boats to Koh Tao running in the monsoon? · 9 How do I get from Phuket airport to Patong? · 10 Night train Bangkok to Chiang Mai worth it? · 11 How to get to Koh Lipe · 12 Grab vs Bolt in Bangkok · 13 How do I get from Bangkok to Ayutthaya for a day trip? |
| ที่พัก (8) | 14 Best area to stay in Bangkok for first-timers · 15 Where to stay in Chiang Mai old city or Nimman? · 16 Best beach to stay on Koh Samui for families · 17 Best hotels in Krabi Ao Nang · 18 Where to stay in Phuket away from crowds · 19 Best budget hotels in Pai · 20 Best hotels in Hua Hin · 21 Where to stay in Nan |
| อาหาร (8) | 22 What to eat in Chiang Mai (khao soi where?) · 23 Best street food in Bangkok Chinatown · 24 Michelin Bib Gourmand street food in Bangkok · 25 Halal food in Bangkok · 26 Vegetarian food in Thailand — what to ask for · 27 Best night markets in Chiang Mai · 28 Southern Thai food in Phuket — what to try · 29 Best restaurants in Nan |
| ฤดู/วางแผน (6) | 30 Best time to visit Thailand by region · 31 Is Koh Samui good in October–November? · 32 When are the Similan Islands open? · 33 Songkran — where and what to expect · 34 Loy Krathong / Yi Peng in Chiang Mai — dates and tips · 35 How many days do I need in Thailand for a first trip? |
| ปลายทาง (8) | 36 Is Pai worth visiting? · 37 Koh Lanta vs Koh Phi Phi · 38 Things to do in Kanchanaburi · 39 Is Maya Bay open? · 40 Things to do in Nan province · 41 Best islands in Thailand for snorkelling · 42 Khao Sok — how many days · 43 Hidden gem provinces in Thailand |
| สุขภาพ/ความปลอดภัย (4) | 44 Is it safe to drink tap water in Thailand? · 45 Best international hospitals in Bangkok · 46 Common tourist scams in Bangkok · 47 Tourist police number and emergency numbers in Thailand |
| เงิน (3) | 48 How much does a week in Thailand cost? · 49 ATM fees in Thailand and how to avoid them · 50 Should I exchange money before going to Thailand? |

**สิ่งที่ต้องมีบนเว็บก่อนจะคาดหวังให้ถูกอ้าง:** ทุกข้อในตารางต้องมีหน้าเราที่ตอบตรง + ข้อมูลตรวจแล้ว + วันที่ → B9 = จับคู่ 50 ข้อกับหน้าที่มีอยู่ แล้วส่งรายการ "ยังไม่มีหน้าตอบ" ให้สาย 1

---

## 7. Backlog การเติบโต (ภายหลัง)

| งาน | เมื่อไร | ต้องมีก่อน |
|---|---|---|
| หน้าร้านแอป 9 ภาษา: ชื่อ · คำโปรย · คีย์เวิร์ด · คำอธิบาย · ภาพหน้าจอ (ความยาวแต่ละช่องตามกฎ Apple/Google **[ต้องยืนยันกับเอกสารปัจจุบัน]**) | ขั้น C (เดือน 3–6) ก่อน TestFlight สาธารณะ | สาย 6 มีหน้าจอจริง · สาย 3 แปล · privacy label ตรงกับที่แอปเก็บจริง (สาย 6) |
| วิจัยคำค้นใน store: "Thailand travel/guide" 5 ตลาดหลัก (เป้า v5 ข้อ B) | ขั้น C | เครื่องมือวัดอันดับใน store (มีค่าใช้จ่าย — owner) |
| ขอรีวิวในแอปแบบไม่กดดัน (ใช้ระบบของ store เท่านั้น · ไม่มี dark pattern) | ขั้น D | แอปเปิดสาธารณะ |
| Universal links: เว็บ ↔ แอป (หน้าเว็บเปิดในแอปถ้าติดตั้ง) | ขั้น C | สาย 6 |
| วิดีโอสั้น Doctor Chat + บัญชีโซเชียลของเว็บ | **รอ owner ตัดสิน N.5** | owner ตอบ N.5 |
| newsletter (มีอยู่แล้ว) — วัดผลและเชื่อมกับแอป | ขั้น B | สิทธิ์อ่าน analytics |

---

## 8. Backlog ของสาย 9 (เรียงลำดับ)

| # | งาน | ขนาด | ต้องจองไฟล์กลาง? |
|---|---|---|---|
| B1 | ✅ **เสร็จ 2026-12-03** — `_internal/qa/check-batch-quality.mjs` + `--selftest` (ข้อ 5.1) · งานที่เหลือของ B1: ใช้รับชุดน่านจริง · ใส่ใน build-test แบบ `--since` (ต้องจอง) · ปรับเกณฑ์ตามคำตอบ Q1 | — | เข้า build-test ต้องจอง |
| B2 | ✅ **เสร็จ 2026-12-03 (บัญชีใหม่)** — `check-snapshots.mjs`: หน้าที่ดูเก่ากว่า generator แต่ clean ใน git และถูก commit ใน commit ของ generator หรือหลังกว่า = ไม่ stale (git รับรอง) · หน้าที่แก้ค้าง/commit ก่อน generator ยังแดง · `--selftest` 3 กรณีผ่าน | — | — |
| B3 | ✅ **เสร็จ 2026-12-03 (ห้องควบคุมเลือกทาง B)** — เลิกพึ่ง `cache/` · รายการ `_internal/audit/hub-maps-required.json` (commit ใน git · 2,251 หน้าที่มีแผนที่ ทั้ง hub `__CMAP__` และแผนที่ในหน้า roundup/บทความ · `sourceCommit` = `dd557348`) + ตัวตรวจ `hub-maps-required.mjs` (build / `--live` สุ่ม 120 หน้า ห่าง 300 ms · `--selftest` 7 กรณี) ต่อเข้า `run-local-checks.sh` และ `run-prod-checks.sh` แล้ว · cache หาย = แค่ note · **ต้องสร้างรายการใหม่เมื่อมีหน้าได้แผนที่เพิ่ม** (`--gen --dist <dist> --commit <sha>`) | — | — |
| B4 | 🔁 **ตรวจแล้วส่วนใหญ่ไม่ใช่บั๊ก** (2026-12-03): "ไทยหลุดใน EN 48 ไฟล์" = ชื่อช่างภาพในเครดิต CC (ต้องคงตามต้นฉบับ) 117 จุด · หลุดจริงเหลือ **2 จุด** (`sukhumvit-half-day-plan` ชื่อร้านในวงเล็บ = ตั้งใจ · `top10-activities-nakhon-sawan` bookHref Klook `/th/` + คำค้นภาษาไทย → ผู้อ่าน EN ไปหน้า Klook ไทย) · แก้ `audit-articles.mjs` ให้ข้ามช่อง `*credit*` แล้ว · บล็อก EN≠TH **12 ไฟล์** ยังจริง (รายชื่อข้อ 3 #8) → สาย 1 ตัดสินว่าฉบับไหนถูก · ไม่ทำเป็น gate (2 จุด ไม่คุ้ม) | — | — |
| B5 | ✅ **เสร็จ 2026-12-03** → `_internal/streams/s9-reports/2026-12-03-twins-breakdown.md` · 1,797 จุด: `time` 1,405 = กติกาเข้มเกิน · ของจริงที่ต้องแก้ก่อน = 4 บทความ Michelin ที่คำแปลยังให้เครดิตคะแนน "Google" ทั้งที่ EN เปลี่ยนเป็น Wongnai แล้ว · ส่งสาย 3 | — | — |
| B6 | ✅ **เสร็จ 2026-12-03 (รอ deploy)** — 9 ภาษา + ลิงก์หน้าแรกทุกภาษา · ตัด "Google" ออกจากที่มาของคำแนะนำ · บอกตรงว่าเราไม่ได้ไปสถานที่ · คะแนนผู้เข้าพักให้เครดิตแพลตฟอร์ม · อันดับไม่ขึ้นกับค่าคอม (ตรงกับหน้า editorial-policy) · ลิงก์ทุกตัวในไฟล์ชี้หน้าที่มีจริง | — | — |
| B7 | ✅ **เสร็จ 2026-12-03** — `audit-site.mjs --dist <dir> --out <dir>` (ไม่ต้อง symlink อีก) · `audit-articles.mjs --out <file>` · ไม่ใส่ = พฤติกรรมเดิม | — | — |
| B8 | sitemap index แยกตามภาษา/ประเภท | กลาง | **ใช่** (`gen-sitemap.mjs`) |
| B9 | ✅ **เสร็จ 2026-12-03** → `_internal/streams/s9-reports/2026-12-03-ai-question-map.md` · ตอบตรง 31 · บางส่วน 15 · **ไม่มีหน้าเลย 4** (Q3 ตั๋วออกนอกประเทศ · Q5 ของห้ามนำเข้า/บุหรี่ไฟฟ้า/ยา · Q37 ลันตา vs พีพี · Q43 จังหวัดลับ) · หน้า hub วางแผนหลายหน้ามีวันที่ 2026-06-20 (เก่า 5 เดือน) · `songkran-guide`/`yi-peng` ยังเป็นปี 2026 | — | — |
| B10 | ✅ **ฉบับแรกเสร็จ 2026-12-03** → `_internal/streams/s9-reports/2026-12-03-health-report.md` · 🟡 เว็บจริง 28/28 · ลิงก์ภายในเสีย 0 · ด่าน 15/16 (แดง: twins 2,016) · รอ deploy 91 commit · คนเข้าเว็บ/Google ไม่ได้ตรวจ (ติด Q2) · **ฉบับถัดไปทุกวันจันทร์** (ชื่อไฟล์ `<วันที่>-health-report.md` · เทียบกับฉบับก่อน) | เล็ก | ไม่ |
| B11 | รัน touch-targets + live-verify ชุดเต็ม (หน่วงตาม CLAUDE.md) | กลาง | ไม่ |
| B12 | ช่วยสาย 2/6 เรื่องไทล์ (ข้อ 3 #1): ทำรายการ 2,245 หน้า + ข้อเสนอ fallback ระหว่างรอ PMTiles | เล็ก | แก้ layout ต้องจอง |

**การพึ่งพาสายอื่น:** สาย 1 (เกณฑ์หน้าบางตกลงร่วม · แก้ 48+12 ไฟล์) · สาย 2 (`check-place.mjs` · badge · กฎเข้าประเทศ · ไทล์) · สาย 3 (twins 2,305 · ชุดแปล store) · สาย 6 (ไทล์ในแอป · หน้าจอสำหรับ store · `_proto/`) · ห้องควบคุม (build ทุกครั้งที่ต้องตรวจ · cache ของ audit)

---

## 9. คำถามถึง owner

1. **Q1 เกณฑ์หน้าบาง/หน้าซ้ำ** — ตัวเลขในข้อ 5 (หน้าเจาะลึก TH ≥ 1,200 ตัวอักษร / EN ≥ 250 คำ · หาแหล่งไม่พอ = ไม่สร้างหน้า · ความเหมือน < 0.5) ใช้ได้ไหม หรือจะเข้มกว่านี้
2. **Q2 สิทธิ์อ่าน Search Console + GA4 + Cloudflare Analytics** — ยังติดอยู่ (Claude in Chrome ไม่เชื่อมต่อ · ดู `owner-tasks.md`) · ถ้าเชื่อมต่อแล้ว สาย 9 จะอ่านอย่างเดียว ไม่แก้ค่า
3. **Q3 ไทล์แผนที่** — แผนที่ 2,245 หน้าพึ่งเซิร์ฟเวอร์ฟรีของ OSM · จะให้ย้ายไปไทล์ของเราเอง (PMTiles บน R2) **ก่อน** สาย 1 ขยายเนื้อหาไหม หรือรอทำพร้อมแอป
4. **Q4 การวัด 50 คำถาม** — ถามด้วยมือเดือนละครั้ง (ฟรี แต่ใช้เวลา) หรือใช้ API ที่มีค่าใช้จ่าย · และช่วยดูรายการคำถามในข้อ 6.2 ว่าตรงกับนักท่องเที่ยวที่อยากได้ไหม
5. **Q5** ลบหน้า dev `font-compare` และ prototype `_proto/` ออกจากเว็บได้ไหม (ทั้งคู่ `noindex` ไม่มีใครเห็น)
6. **Q6 (N.5)** Doctor Chat ถ่ายวิดีโอสั้น + เปิดบัญชีโซเชียลของเว็บไหม — สาย 9 จะยังไม่เริ่มงานโซเชียลจนกว่าจะตอบ
7. **Q7** มีงบจ้างผู้อ่านภาษาจีน/รัสเซีย/เกาหลี/ญี่ปุ่น สุ่มตรวจคำแปลไหม (ตอนนี้ตรวจได้แค่ด้วยโค้ด)
8. **Q8 โรงแรม 22 คู่ใช้ลิงก์ Agoda เดียวกัน** (รายการในข้อ 5.1) — ให้ทำตามกติกาเดิมของ 2026-09-16 ไหม: เทียบทีละคู่ → ถ้าเป็นโรงแรมเดียวกัน รวมเป็นหน้าเดียว + 301 (เก็บหน้าที่มีลิงก์เข้ามากกว่า/มีคำแปลครบ) · ถ้าเป็นคนละโรงแรม แก้ลิงก์จองให้ถูก
- ~~พิน 6 จุดใน zh/ru~~ — แก้แล้ว `06fb0d40`

---

## 10. บันทึกงานที่เสร็จ

- **2026-12-03 (ดึก)** — B10 รายงานสุขภาพฉบับแรก (`s9-reports/2026-12-03-health-report.md`) · 🟡 · เว็บจริง 28/28 · build `47a05595`: 23,241 หน้า ลิงก์ภายในเสีย 0 · ด่าน 15/16 (twins 2,016 — ฮินดีขึ้นจาก 44 เพราะชุด Plan-B ฮินดีเข้ามา · 86% คือช่อง `time`) · touch-targets ไม่ได้ตรวจ
- **2026-12-03 (ค่ำ · บัญชี Claude ใหม่)** — รับช่วงสาย 9 · B2 snapshots ไม่แดงหลอกแล้ว (+selftest) · B3 runner แดงเมื่อไม่มี cache · B6 llms.txt · B7 `--out`/`--dist` · B4 พบว่าเป็นเครดิตช่างภาพ (แก้ audit) · B5 twins 1,797 จุด แยกแล้ว · B9 50 คำถาม · รับงานน่าน 80/84 ผ่าน (`s9-reports/2026-12-03-nan-batch-acceptance.md`) · แก้ `check-batch-quality.mjs` heap เต็ม (ทีละภาษา + corpus เบา + heap 8 GB อัตโนมัติ)

- **2026-12-03** — เปิดห้อง · รันด่านทุกตัวที่ไม่ต้อง build (8 ตัว) + twins + booking-cj/file-count/page-coverage/audit-site บน build ของห้องควบคุม (อ่านอย่างเดียว) + ตรวจเว็บจริง 12 URL · พบเพิ่มจากที่ห้องควบคุมรู้: ด่าน snapshots แดงหลอก · `audit/cache` หาย · twins โตเป็น 2,305 (มี ja 387) · ไทล์ OSM อยู่ใน 2,245 หน้า · EN มีไทยหลุด 48 ไฟล์ · `llms.txt` ล้าสมัย · ไม่มีด่านหน้าบาง/ซ้ำ · เขียนไฟล์นี้ (`765fa2eb`)
- **2026-12-03 (บ่าย)** — owner สั่ง "เริ่ม B1" → เขียน `check-batch-quality.mjs` + selftest ผ่าน · วัดกับเนื้อหาเดิม TH/EN (ข้อ 5.1) · เจอโรงแรมซ้ำ/ลิงก์ผิด 22 คู่ (Q8) · ชุด `where-to-stay-*` เกือบซ้ำกันเอง · ~1/3 ของหน้ามีลิงก์เข้า 0–1 · owner สั่งเขียนบันทึกส่งต่อ → `STREAM-9-HANDOFF.md`
