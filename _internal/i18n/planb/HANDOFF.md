# Plan-B — สถานะ · บันทึกงาน · แผนต่อ (ส่งต่อให้คนทำต่อบนเครื่องนี้)

> อ่าน `README.md` (โฟลเดอร์เดียวกัน) ก่อน = วิธีทำ + กฎ · ไฟล์นี้ = ทำอะไรไปแล้ว / ค้างอะไร / ทำอะไรต่อ
> อัปเดตล่าสุด: 2026-12-03 ดึก (hi ครบ)

## สถานะรายภาษา (ชั้นเนื้อหา: บทความ / รีวิว)
| ภาษา | บทความ | รีวิว | สถานะ | commit |
|---|---|---|---|---|
| zh | 904 | 336 | ✅ ครบ Plan-B | `742249c4f` (ต้นแบบ) |
| ru | ครบ | ครบ | ✅ | `742249c4f` |
| ko | ครบ | ครบ | ✅ | `742249c4f` |
| ja | 904 | 336 | ✅ ครบ · deploy แล้ว | `20e42ec3` |
| hi | 904 | 336 | ✅ ครบ Plan-B · รอห้องควบคุม build/deploy | `dd557348` (part 1) + part 2 (ดูหัวข้อ hi) |
| he | 77 (เดิม) | — | ⏳ ยังไม่เริ่ม | — |
| ar | 77 (เดิม) | — | ⏳ ยังไม่เริ่ม | — |

ตรวจตัวเลขจริงได้ด้วย: `for l in zh ja hi he ar; do echo $l $(ls astro/src/content/articles-$l | wc -l) $(ls astro/src/content/reviews-$l | wc -l); done`

## บันทึกงาน
### ja (เสร็จ · `20e42ec3`)
- 867 บทความ + 4 รีวิว (`review-12-the-residence-hotel-apartment-bangkok` · `review-19a-bangkok-hostel-bangkok` · `review-3howw-hostel-sukhumvit-21-bangkok` · `review-48-metro-hotel-bangkok`)
- 295 batch · Opus agent ไม่เกิน 20 ตัวพร้อมกัน
- entry-rules ผ่าน · validator 378 hit ทั้งหมดเป็นกลุ่มที่รู้จัก (374 ป้ายเวลาแบบคำ + อีเมล/LINE 1 + URL Facebook 2 + เครดิตไทย 1)
- แก้ก่อน commit: เวลาเปิดปิด 17 จุดที่ agent แปลงเป็น 24 ชม. (`4pm`→`16時`) กลับเป็น `午後4時`
- รายงานเต็ม: `~/Library/Application Support/Claude/side-session-notes/local_c08795d6-b40e-40d6-a21f-3cdf2c476577/planb-ja.md`
- ตอนทำ ja เครื่องมืออยู่ใน /tmp (หายได้) — **ย้ายเข้า repo ที่โฟลเดอร์นี้แล้ว และทำให้รับ locale เป็นอาร์กิวเมนต์**

### hi (เสร็จ · part 1 `dd557348` + part 2 commit ถัดจาก `6dda3309` · 2026-12-03 ดึก)
- **ครบ:** 867 บทความ + 4 รีวิว ผ่าน check-unit ทั้งหมด · `articles-hi` 904 · `reviews-hi` 336
- ทำต่อโดย session ใหม่ (บัญชีใหม่): redo batch 242–261 ที่ agent ตายไปกับ session เก่า + ปล่อย 262–294 + รีวิว · ลดเหลือ **agent พร้อมกันไม่เกิน 10** ตามที่ห้องควบคุมขอ (แรม/ดิสก์ตึง)
- **บทเรียนใหม่ — EN เปลี่ยนระหว่างแปล:** สายเนื้อหาแก้ EN 8 บทหลัง extract (hat-yai-cafe-guide ตัดร้าน 12→11 · michelin 5 ร้านที่เคยเป็น "placeholder" · doi-phu-kha · wat-phumin) — `assemble all` สร้างจาก EN ปัจจุบัน + unit เก่า = **คำแปลเก่าไปวางผิดการ์ด** · แก้ด้วย `stale.mjs` (ใหม่ ในโฟลเดอร์นี้) → refresh src + เก็บคำแปลที่ EN ไม่เปลี่ยน + agent แปลเฉพาะ id ที่เปลี่ยน · ผล hat-yai ตรงกับที่แก้มือ (`6dda3309`) ทุกไบต์
- **check-unit ไม่จับอักษรภาษาอื่น** (agent ตัวหนึ่งเจออักษรเบงกาลี/เปอร์เซียหลุดในร่างแรก แก้เองแล้ว) → สแกนเองทั้งชุดแล้ว: อักษรต่างระบบที่เหลือมาจาก EN ทั้งหมด (ชื่อร้านญี่ปุ่น/จีน + เครดิตไทย korat-zoo, mallika)
- ตรวจ: entry-rules ✓ · validator 379 hit = 374 ป้ายเวลาแบบคำ + เครดิตไทย 2 (mallika, korat-zoo — มาจาก EN) + URL Facebook 2 (rasik) + 1 false positive (huahin-international-food meta — ฮินดีมี 2:30 ครบ) · JSON valid · ลิงก์ `/hi/` ไม่มีปลายทาง 0 · ลิงก์ `/en/` ที่มีฉบับ hi แล้ว 0 · วีซ่า: มีแค่ประโยคเดียวที่พูด 90 วัน (thailand-3-week-itinerary ตาม EN "90 for a few countries") · เวลา: ไม่มีการแปลง 12↔24 ชม.
- `sync-from-en.mjs --locales hi` (dry run, ตามที่สาย 3 ขอ): safe 89 จุด ใน `reviews-hi` 87 + `roundups-hi` 2 (ส่วนใหญ่ `mapImg:add` 82) · ต้องให้คนดู 15 ไฟล์ · Plan-B ไม่ได้ apply เอง → **สาย 3 apply แล้วใน `4595e4ab`** (89 จุด 88 ไฟล์ · sync-from-en รวม hi เป็นค่าเริ่มต้นแล้ว · need-a-person 15 + structure 11 อยู่ในคิว B3 ของสาย 3)

#### (ประวัติ) สถานะ hi ก่อนย้ายบัญชี
- วีซ่า: อินเดียอยู่ในรายชื่อฟรีวีซ่า (`entry-rules.json` → `text.en` ระบุ India) = **30 วัน** ต่อได้ 30 วัน ฿1,900
- glossary-hi.txt: 93 ชื่อดึงจาก `tm.hi.json` + เติมเอง 11 ชื่อ (Korat, Koh Tao, ภูมิภาค ฯลฯ)
- 295 batch (เหมือน ja) · units อยู่ที่ `work/hi/units/`
- **สถานะ ณ 2026-12-03 ค่ำ:** แจกไปแล้ว batch 0–100 · ผ่านแล้ว ~300 บทความ · **commit ส่วนที่ผ่านแล้วไว้ก่อน** (293 ไฟล์ใน `articles-hi/`) · ที่เหลือ batch 101–294 + รีวิว 4 ตัว ยังไม่เริ่ม
- assemble แบบทีละส่วนปลอดภัย: ลิงก์ไปบทความ hi ที่ยังไม่เสร็จจะชี้ `/en/` ก่อน · **ตอนจบต้องรัน `assemble.mjs hi all` อีกรอบ** ไฟล์เก่าจะได้ลิงก์ `/hi/` ครบ

#### (เสร็จแล้ว — เก็บไว้เป็นขั้นตอนอ้างอิงสำหรับ he/ar) ทำต่อ hi
1. `cd /Users/chat/Sites/thailandaddict && git fetch origin && git status` (branch ปัจจุบัน `redesign/andaman-deck` — ห้ามสลับ)
2. `node _internal/i18n/planb/next.mjs hi status` → ดู "launched but unwritten batches" = batch ที่ agent ของ session เก่าตายกลางทาง → `node _internal/i18n/planb/next.mjs hi redo <i>` ทีละตัว
3. `node _internal/i18n/planb/next.mjs hi 20` แล้วปล่อย agent ด้วย prompt ใน README (แทน `<loc>`=hi, `<Language>`=Hindi) — agent ตัวไหนเสร็จ `next.mjs hi 1` ปล่อยตัวใหม่ จนครบ 295
4. รีวิว 4 ตัว: unit อยู่ในโฟลเดอร์เดียวกันแล้ว (`review-12-…` `review-19a-…` `review-3howw-…` `review-48-…`) ปล่อย agent แปลเหมือนบทความ แล้ว `node _internal/i18n/planb/reviews.mjs hi assemble`
5. `node _internal/i18n/planb/assemble.mjs hi all` → ตรวจตาม README ขั้น 6 → commit เฉพาะ path ของตัวเอง
6. ทุก agent จะรายงานปัญหาในต้นฉบับ EN (อ้างว่าไปมาเอง / ค่าขาดกลางคำ) → จดต่อในหัวข้อ "เจอระหว่างทาง" ด้านล่าง

## แผนต่อ
1. ~~hi ให้จบ~~ ✅ เสร็จ 2026-12-03 (ดูหัวข้อ hi) — เหลือห้องควบคุม build + deploy
2. **he** (ฮีบรู · RTL): เขียน `RULES-he.md` + `glossary-he.txt` จาก `tm.he.json` แล้วทำตาม README
   - ⚠️ **วีซ่า:** `entry-rules.json` ไม่ได้ระบุชื่อ Israel ในข้อความ (บอกแค่ "60 ประเทศ รวม US/UK/EU/…") → **ห้ามเดา** ให้ถามห้องควบคุม/owner ก่อนว่าจะเขียนให้คนอิสราเอลว่ากี่วัน หรือให้กฎสั่ง "แปลประโยควีซ่าตามต้นฉบับ EN โดยไม่ระบุสัญชาติ"
   - ทิศ RTL จัดการโดย layout แล้ว ไม่ต้องทำอะไรในข้อมูล · ชื่อธุรกิจละตินในข้อความ RTL เป็นเรื่องปกติ
3. **ar** (อารบิก · RTL): เหมือน he · วีซ่า: ข้อความใน entry-rules ระบุ "the Gulf states" = 30 วัน (ผู้อ่านอารบิกไม่ได้มาจากอ่าวทั้งหมด — ให้เขียนแบบ "ผู้ถือพาสปอร์ตประเทศอ่าว 30 วัน" ตามต้นฉบับ และถามห้องควบคุมถ้าไม่แน่ใจ)
4. หลังแต่ละภาษา: ห้องควบคุม build + เปิดดู `/<loc>/bangkok-food-guide` สัก 2 หน้า + deploy (คนแปลไม่ build/deploy เอง)

## เจอระหว่างทาง (ยังไม่แก้ — เป็นงานของต้นฉบับ ไม่ใช่งานแปล)
- `articles-en/ayutthaya-floating-market-food.json` เขียนว่า "We've walked and eaten our way through it" / "the order we tried" = อ้างว่าไปมาเอง ผิดกฎเว็บ · ฉบับ hi ตัดคำอ้างออกแล้ว แต่ต้นฉบับ EN (และภาษาอื่นที่แปลตาม) ยังอยู่ → ส่งให้สายเนื้อหาแก้ที่ต้นฉบับ
- **หน้า michelin-* หลายหน้าใน EN มีค่าขาดกลางคำ** (เช่น `michelin-plu` hours + table, `michelin-potong` zone + hours) — แปลตามที่ขาด · ควรให้สายเนื้อหาสแกน EN ทั้งชุดหาค่าที่ลงท้ายกลางคำ
- ต้นฉบับ EN ที่อ้างว่าไปมาเอง (hi ตัดออก): `ayutthaya-floating-market-food` · `rattanakosin-old-town` ("We walked the whole thing") · `chiang-mai-sunday-walking-street` ("walked-it-ourselves") · `chiang-mai-viewpoints` ("spots we've actually visited") — ควร grep ทั้ง articles-en
- ค่าขาดกลางคำเพิ่ม: `michelin-chawee` hours ("dinner 17:00-2") · `michelin-urai-braised-goose` hours · `michelin-thai-tham` ("THB 30,") · `michelin-thai-niyom` + `michelin-thien-duong` table rows.2.1
- ค่าที่เป็น placeholder ใน EN: `michelin-krua-lawng-khao` descHtml = "placeholder" · `michelin-pranom-shredded-chicken-noodles` descHtml = "duplicate-guard" · `michelin-magnolia-cafe` table rows.4.1 = "phone", rows.5.1 ค้างหลัง "—" (ต้องเช็คว่า layout โชว์ค่าพวกนี้หรือไม่)
- `michelin-chawee`: quickAnswer บอก walk-in ได้ แต่ส่วนอื่นบอกต้องโทรจองเท่านั้น (ขัดกันเอง)
- `rattanakosin-old-town`: Banglamphu Museum เขียนทั้ง "THB 30 extra" และ "free entry" ขัดกันเอง
- `articles-en/michelin-keawloon.json` แถวตาราง `blocks[2].rows[2][1]` ขาดกลางคำ (ลงท้าย ", c") → hi ตัดเศษคำทิ้ง ต้นฉบับยังต้องแก้
- glossary-hi.txt เดิมมี 6 ชื่อค้างเป็นละติน (Amnat Charoen, Ang Thong, Trang, Trat, Udon Thani, Ubon ผิดครึ่งตัว) เพราะ `tm.hi.json` เก็บไว้แบบนั้น → แก้ใน glossary แล้ว · **ถ้า `tm.hi.json` ยังผิดอยู่ หน้า hub ภาษาฮินดีก็โชว์ชื่อละตินเหมือนกัน** (ไม่ได้แตะ tm — นอกขอบเขต)

### เพิ่มจาก hi part 2 (batch 241–294 + รีวิว · 2026-12-03 ดึก)
- **สรุปที่ควรทำก่อน:**
  1. วลี "low tens" อยู่ใน articles-en 97 ไฟล์ หลายจุดขัดกับราคาในบทเดียวกัน → `grep -l "low tens" astro/src/content/articles-en/*.json`
  2. EN ที่อ้างว่าไปมาเอง (hi ตัดออกแล้ว ต้นฉบับยังอยู่): phuket-old-town-cafe · rayong-street-food · rayong-noodles-local · rayong-local-breakfast · hua-hin-night-market · hua-hin-beach-guide · promthep-cape-guide · mae-ramphueng-beach-guide · sukhothai-new-city-guide · sukhothai-mookata-buffet · top10-popular-restaurants-sukhothai ("genuinely visited") · khao-sok-waterfalls-caves · surat-thani-local-breakfast · koh-mak-guide · koh-kood-guide · trat-cafe-guide — grep หา "we walked / we tried / we went / genuinely visited / actually been" ทั้ง articles-en
  3. ค่าเข้า/เวลาอุทยานประวัติศาสตร์สุโขทัย-ศรีสัชนาลัย ไม่ตรงกันข้าม 6 บท (รายละเอียดด้านล่าง) — ควรมีข้อเท็จจริงเดียว
  4. รูปประกอบไม่ตรงสถานที่: top10-attractions-rayong (3 จุด) · top10-attractions-trat (blocks 9–11 ใช้รูป street food)
- `michelin-krua-lawng-khao` "placeholder" (รายการเดิมด้านบน) สายเนื้อหาแก้แล้วใน a9754c3a · hi แปลตามใหม่แล้ว
- รายการเต็มรายบท:
  - phuket-old-town-cafe: intro อ้างว่าไปมาเอง ("We walked the area, tasted our way through") — hi ตัดออก (รายงานจาก batch 241 ของ session เก่า)
  - rayong-street-food: intro อ้างว่าไปมาเอง ("We've walked the streets and picked...") — hi ตัดออก
  - prachuap-attractions: ระยะทางหัวหิน→ตัวเมืองประจวบฯ ขัดกันเอง ("another hour or so" vs ~90 km = ชม.ครึ่ง) — hi แปลตามต้นฉบับ
  - hua-hin-night-market: intro อ้างว่าไปมาเอง ("We walk it from the top of the lane...") — hi ตัดออก
  - hua-hin-local-breakfast: ข้าวหมูกรอบ/เป็ดย่าง Hia Chai "around 12–15 THB" ต่ำผิดปกติ น่าจะพิมพ์ผิด — hi คงตามต้นฉบับ
  - hua-hin-beach-guide: metaDesc/quickAnswer เรียกตัวเองว่า "a real-trip guide" (ชวนเข้าใจว่าไปมาเอง) — hi แปลเป็นไกด์ใช้งานจริง
  - koh-samet-guide vs koh-samet-beaches: "closest" vs "one of the closest" · เรือ 30 นาที ฿70 vs 40 นาที ฿50–70 · หน้าแล้ง พ.ย.–เม.ย. vs พ.ย.–พ.ค. ขัดกัน — hi แปลตามต้นฉบับ
  - ban-phe-guide vs ban-phe-dried-seafood: ตลาดบ้านเพ = ตลาด 100 เสา (guide) แต่อีกบทแยกเป็น 2 ตลาด · ชื่อร้าน "Je Taen" vs "Je Tan" — hi แปลตามต้นฉบับแต่ละบท
  - mae-ramphueng-beach-eats: Je Ueng Seafood ซ้ำ 2 อันดับ (ข้อ 2 และ 7 "beach section") = top10 จริงมี 9 ร้าน · เวลา Je Ueng ขัดกับ guide (9am–9pm vs 07:00–21:00) · "Pa Ya" vs "Paya Seafood"
  - mae-ramphueng-beach-guide: intro "the places we'd actually eat" เอียงไปทางอ้างว่าไปเอง — hi ตัดออก
  - rayong-food-guide: ร้านก๋วยเตี๋ยว "เปิดเช้าถึงบ่าย" vs faq.4 "ส่วนใหญ่หมดก่อนบ่าย" (เล็กน้อย)
  - promthep-cape-guide: "A real visitor's guide" (ชวนเข้าใจว่าไปเอง) — hi แปลเป็นไกด์ใช้งาน · เวลาอาทิตย์ตก 6:50 vs faq "about 6:45" ขัดเล็กน้อย
  - rayong-cafe-guide: หัวเรื่อง/intro บอก 10 ร้าน แต่ลิสต์จริง 12 ร้าน
  - rayong-attractions: บอกพิพิธภัณฑ์สัตว์น้ำ "in town" แต่ rayong-aquarium บอกอยู่บ้านเพ ห่างตัวเมือง ~20 กม.
  - ramkhamhaeng-national-park / sangkhalok-kilns-museum: ตัวเลขเวลา/ระยะทางขัดกันเล็กน้อยภายในบท (รุ้งน้ำตกทรายรุ้ง · ระยะเตาทุเรียง 50–55 vs ~50 กม.)
  - sukhothai-local-breakfast: metaDesc/quickAnswer สัญญา "price ranges" แต่ไม่มีราคาในร้านเลย · sukhothai-loy-krathong-festival: การ์ดสระวัดบอกโคมลอย (sky lanterns) เต็มผิวน้ำ — น่าจะหมายถึงกระทง/โคมน้ำ
  - sukhothai-best-temples: intro แบ่งโซน กลาง/เหนือ/ตะวันตก แต่วัดเชตุพนอยู่ "southern zone" · วัดสะพานหิน "สูง ~200 ม." แต่เดินขึ้น 10–15 นาที
  - sukhothai-attractions: "Around the Koh and old-city area" — "Koh" น่าจะเป็นชื่อสถานที่ที่เพี้ยน (บ้านเกาะน้อย?)
  - ศรีสัชนาลัย/สุโขทัย: เวลาเปิด 08:30–16:30 vs 08:00–17:00 และค่าเข้าต่างชาติ 200/120 "no combined pass" vs "100–200 THB/โซน" ขัดกันระหว่างบท
  - top10-popular-restaurants-rayong: Jae Ueng ที่อยู่ "Ratchaburi Road RY.1001" น่าจะผิด (ร้านอื่นถนนเดียวกันเป็น "RY.1001 Mae Ramphung Beach Road")
  - top10-attractions-rayong: ค่ารถ Skywalk 30 vs ~70 THB · เครดิตรูปไม่ตรงสถานที่ 3 จุด (blocks.7 ทุ่งโปรงทอง = "noodles", blocks.8 สวนศรีเมือง และ blocks.10 อนุสาวรีย์สุนทรภู่ = "street food") · อ้างถึงพิพิธภัณฑ์สัตว์น้ำว่าอยู่ในลิสต์แต่ไม่มีอันดับ
  - sukhothai-cafe-guide: 379 Drip meta "Closed Thu–Sun" vs ที่อื่น "ปิดพฤหัสและอาทิตย์" · sukhothai-food-guide: Phrom Jan Cafe "town centre" vs old city
  - rayong-noodles-local: intro อ้างว่าไปมาเอง ("We walked the old market quarter...") — hi ตัดออก · rayong-local-breakfast: "We haven't eaten at every shop ourselves" (สื่อว่ากินบางร้าน) — hi ตัดออก
  - rayong-mookata-buffet: บอกเริ่ม "just over 100 THB" แต่ถูกสุดในลิสต์ ฿199 · มีร้านอยู่ "Taling Chan Floating Market" (ชื่อตลาดใน กทม.) · FAQ อ้าง Hankook Sikdang ที่ไม่อยู่ในลิสต์
  - rayong-seafood: กทม.→ระยอง "just over two hours" vs "about 2.5 hours" · สะกด Yomjinda/Yom Chinda ไม่ตรงกัน
  - อุทยานฯ สุโขทัย ค่าเข้า/เวลาขัดกัน 3 บท: wat-mahathat-sukhothai (200 THB, 06:00–21:00 ทุกวัน, ไม่มีตั๋วรวม) · wat-sa-si-guide (100/โซน, 06:30–19:30, ถึง 21:00 เฉพาะเสาร์) · wat-si-chum-guide (แนะนำตั๋วรวม 3 โซน) — ควรให้สายเนื้อหายืนยันข้อเท็จจริงเดียว
  - sukhothai-new-city-guide: intro อ้างว่าไปมาเอง ("We walked the whole neighbourhood") — hi ตัดออก · Pai Sukhothai Resort ป้าย "Mid-range" แต่ราคา 460/คืน "on a budget" · อธิบายข้าวเปิ๊บว่า "rice wrapped around vegetables" ขัดกับบทตลาดเช้า
  - sukhothai-mookata-buffet: "we haven't eaten at every spot ourselves" — hi ตัดออก
  - sukhothai-morning-market-food: ข้าวเปิ๊บ ฿35–50 vs faq ฿45–60
  - khao-sok-waterfalls-caves: "from people who've actually been" — hi ตัดออก · น้ำตกสิบเอ็ดชั้น "easy" vs "climbing steeply" · ขัดกับ khao-sok-national-park: ค่าเข้าคนไทย 100 vs 40 THB, เดินบางหัวแรด 4.5 vs 3 กม., ถ้ำน้ำทะลุ อยู่เส้นทางจากที่ทำการ vs โซนเขื่อนเชี่ยวหลาน (เรือ)
  - top10-attractions-sukhothai: วัดสระศรี 10/40 THB "รวมในตั๋วโซนกลาง" แต่ที่อื่นตั๋วโซนกลาง 20/100 · เวลาโซนกลาง 06:30–18:00 vs 06:30–19:30
  - sukhothai-northern-food: day plan "ถ้าวันจันทร์ Saitham ปิดให้ไป Jongcharoen" แต่ Jongcharoen เองปิดวันจันทร์ · sukhothai-old-city-cycling: เวลาโซนกลาง 3 ค่าไม่ตรงกัน · sukhothai-souvenir-sangkhalok: Baan Ton Ngoen อยู่เมืองเก่า vs ในเมืองใหม่
  - top10-popular-restaurants-sukhothai: blocks.0 บอกทุกร้าน "genuinely visited" — hi ตัดออก · Jae Hae "low tens of baht" vs priceRange 30–80
  - koh-tao-guide: Hin Wong Bay ลึก 3–12 ม. แต่ "favourite for deep diving" — hi ตัด deep · michelin-dear-phangan: bestFor/ogDesc "without worrying about advance booking" ขัดกับที่อื่น (ต้องจองล่วงหน้า ไม่รับ walk-in) — hi เขียนตามความจริงในบท ควรแก้ EN
  - michelin-yok-kheng: blocks.1 restaurant.hours ขาดกลางคำ ("...but Wong") — hi เติมเป็น "but Wongnai has different hours" ไม่เติมเวลา
  - สวนโมกข์: suan-mokkh-guide ก่อตั้ง 1932 vs surat-thani-attractions 1959 (ที่ไชยาย้ายมาปี 1943 — ควรเช็ค) · suan-mokkh-guide metaDesc/FAQ บอกมีเวลาเปิดแต่เนื้อหาไม่มี
  - surat-thani-local-breakfast: intro "the shops and dishes we tried" — hi ตัดออก · รวม Pa Oi (ตลาดศาลเจ้า) กับ Na Reuan Jam (หน้าเรือนจำ) เป็นร้านเดียว ขัดกับ surat-thani-khanom-jeen
  - ตลาดศาลเจ้า สุราษฎร์ฯ: food-guide 6am–1pm vs local-breakfast ตลาดเย็น 3pm–9pm
  - surat-thani-food-guide: "oyster omelette (or sun)" น่าจะหมายถึง "or suan"
  - koh-chang-beaches: metaDesc/quickAnswer มี Bang Bao แต่ไม่มีหัวข้อของหาดนี้
  - surat-thani-oyster: meta/intro "a few baht each" vs เนื้อหา/FAQ เริ่ม 10–15 THB
  - top10-attractions-surat-thani: FAQ พิพิธภัณฑ์ไชยา ~20 THB (ราคาคนไทย) vs เนื้อหา ต่างชาติ 120 · Echo Coffee เครื่องดื่ม 95–195 ปนราคาอาหาร
  - koh-mak-guide: metaDesc/ogDesc/quickAnswer "the spots we actually liked / genuinely enjoyed" — hi ตัดออก
  - top10-popular-restaurants-surat-thani: บอก Bib Gourmand "two" แต่ลิสต์มี 3 (Phunisa, Lao O-u, Sum Kradangnga) — hi ตัดจำนวนออก · Sum Kradangnga อยู่ใต้ "seafood-by-the-sea" · blocks.10 "crab fat" อยู่ในผักเคียง
  - Sun Hiang/Soon Hieng เวลา 08–14 vs 10–22 · Pa Thing ตลาดดอนสัก vs อ.เมือง (surat-thani-seafood vs southern-food)
  - korat-zoo-nakhon-ratchasima: EN มีอักษรไทย (กสิณธร / ราชโอรส) — hi คงตามต้นฉบับ เหมือน mallika
  - koh-chang-naval-memorial: chip "Free entry" vs เนื้อหาบอกฟรีแค่ลาน/สวน · "government hours, roughly midday" แปลก · koh-chang-restaurants: Friend Seafood "roadside" vs หาดไก่แบ้ · Jae Eaw roadside ใต้หัวข้อ beachfront
  - koh-kood-guide: intro "written from a trip that made it all click" — hi ตัดออก · น้ำตกคลองเจ้า ค่าเข้า 40 THB/ช่วงน้ำดี พ.ย.–ก.พ. vs ฟรี/ต.ค.–พ.ย. (waterfalls-beaches) · "Vor Por Ror" ปกติ = ร.5 แต่บอก ร.6 · koh-kood-restaurants: หัวเรื่อง 10 แต่มี 12 ที่
  - michelin-guay-jub-chang-moi-tat-mai: table caption "updated Jul 2026" vs sources "checked 3 Dec 2026"
  - trat-food-guide: metaDesc/quickAnswer "Tawaen-style coastal spots" (ตาแหวน = เกาะล้าน พัทยา ไม่เกี่ยว) · salak กับ snake fruit แยกเป็นคนละผล (จริงคือผลเดียวกัน — น่าจะหมายถึงระกำ) · trat-fruit-orchards: ฤดู เม.ย.–มิ.ย. vs เม.ย.–ก.ค.
  - top10-attractions-trat: blocks 9–11 (พิพิธภัณฑ์เมืองตราด/ศาลหลักเมือง/อนุสรณ์ยุทธนาวี) ใช้รูปประกอบ "street food · Charles Haynes" ไม่ตรงสถานที่
  - top10-popular-restaurants-trat: Kiaw Nong Bua "starts in the low tens" ขัดกับ 108 THB / เฉลี่ย 101–250 (ลายเดียวกับ Jae Hae สุโขทัย — น่าจะเป็น template ผิดทั้งชุด)
  - ⚠️ วลี "low tens" (ราคาเริ่ม "หลักสิบต้นๆ") อยู่ใน articles-en 97 ไฟล์ — หลายจุดขัดกับราคาจริงในบทเดียวกัน (Jae Hae 30–80, Kiaw Nong Bua 108) → ควรให้สายเนื้อหาไล่ทั้งชุด: `grep -l "low tens" astro/src/content/articles-en/*.json`
  - review-3howw-hostel-sukhumvit-21-bangkok: "Khao San Road prices" vs body แพงกว่าเล็กน้อย · review-48-metro-hotel-bangkok: intro ฿600–1,100 vs faq สูงสุด ~฿1,000
  - review-12-the-residence-hotel-apartment-bangkok: badge/h1 "Breakfast included" vs info/faq "included in select packages" มีราคาห้องเปล่า
  - trat-cafe-guide: ogDesc "10 Trat cafes we went to and liked" — hi ตัดออก · trat-beach-bbq-seafood: หัวเรื่อง 10 แต่ลิสต์ 12
  - trat-old-town-bang-phra: faq.0 "half a day" vs "2–3 hours" ถ้าแวะกิน (กลับด้าน) · ตลาดไร่รั้ง ก่อนรุ่ง–10 โมง vs เช้าถึงเย็น · สะกด Rat Anusorn / Ratsadon Anuson ไม่ตรงกัน · trat-seafood: Krua Lung Ti "late morning" vs 09:00–21:00
  - michelin (5 singles ที่เพิ่งเขียนใหม่): table caption "updated July 2026" vs sources "checked 3 Dec 2026" · สะกด Khao Hua Kwai/Khwai, Thepkrasattri/Thep Kasattri ไม่ตรงกัน · krua-baan-platong quickAnswer "budget around budget tier"

## ข้อควรรู้สำหรับ Claude คนละไอดีบนเครื่องนี้
- `work/<loc>/` เป็นของเครื่องนี้ (gitignored) — งานแปลระหว่างทางอยู่ที่นี่ เปิด session ใหม่ทำต่อได้ทันที `next.mjs status` บอกว่าเหลืออะไร
- `launched.json` จำว่า batch ไหน "แจกไปแล้ว" — ถ้าเปิด session ใหม่แล้ว batch ที่แจกไว้ไม่มีไฟล์ (agent ตายไปกับ session เก่า) `status` จะบอก "launched but unwritten batches" → `redo <i>` ทีละตัวแล้วแจกใหม่
- agent ทำงานเบื้องหลังผูกกับ session ที่ปล่อย — ปิด session = agent หยุด ไฟล์ที่เขียนเสร็จแล้วยังอยู่
- branch ทำงานปัจจุบัน = `redesign/andaman-deck` (โฟลเดอร์นี้มีหลาย session ใช้ร่วมกัน ห้ามสลับ branch)
