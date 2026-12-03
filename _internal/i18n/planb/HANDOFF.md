# Plan-B — สถานะ · บันทึกงาน · แผนต่อ (ส่งต่อให้คนทำต่อบนเครื่องนี้)

> อ่าน `README.md` (โฟลเดอร์เดียวกัน) ก่อน = วิธีทำ + กฎ · ไฟล์นี้ = ทำอะไรไปแล้ว / ค้างอะไร / ทำอะไรต่อ
> อัปเดตล่าสุด: 2026-12-03

## สถานะรายภาษา (ชั้นเนื้อหา: บทความ / รีวิว)
| ภาษา | บทความ | รีวิว | สถานะ | commit |
|---|---|---|---|---|
| zh | 904 | 336 | ✅ ครบ Plan-B | `742249c4f` (ต้นแบบ) |
| ru | ครบ | ครบ | ✅ | `742249c4f` |
| ko | ครบ | ครบ | ✅ | `742249c4f` |
| ja | 904 | 336 | ✅ ครบ · deploy แล้ว | `20e42ec3` |
| hi | 37 → 904 | 332 → 336 | 🔄 กำลังทำ (ดูหัวข้อ hi ด้านล่าง) | — |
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

### hi (ดูหัวข้อสถานะ hi ล่าสุดด้านล่าง)
- วีซ่า: อินเดียอยู่ในรายชื่อฟรีวีซ่า (`entry-rules.json` → `text.en` ระบุ India) = **30 วัน** ต่อได้ 30 วัน ฿1,900
- glossary-hi.txt: 93 ชื่อดึงจาก `tm.hi.json` + เติมเอง 11 ชื่อ (Korat, Koh Tao, ภูมิภาค ฯลฯ)
- 295 batch (เหมือน ja) · units อยู่ที่ `work/hi/units/`
- **สถานะ ณ 2026-12-03 ค่ำ:** แจกไปแล้ว batch 0–100 · ผ่านแล้ว ~300 บทความ · **commit ส่วนที่ผ่านแล้วไว้ก่อน** (293 ไฟล์ใน `articles-hi/`) · ที่เหลือ batch 101–294 + รีวิว 4 ตัว ยังไม่เริ่ม
- assemble แบบทีละส่วนปลอดภัย: ลิงก์ไปบทความ hi ที่ยังไม่เสร็จจะชี้ `/en/` ก่อน · **ตอนจบต้องรัน `assemble.mjs hi all` อีกรอบ** ไฟล์เก่าจะได้ลิงก์ `/hi/` ครบ

#### ทำต่อ hi (คนใหม่เริ่มตรงนี้)
1. `cd /Users/chat/Sites/thailandaddict && git fetch origin && git status` (branch ปัจจุบัน `redesign/andaman-deck` — ห้ามสลับ)
2. `node _internal/i18n/planb/next.mjs hi status` → ดู "launched but unwritten batches" = batch ที่ agent ของ session เก่าตายกลางทาง → `node _internal/i18n/planb/next.mjs hi redo <i>` ทีละตัว
3. `node _internal/i18n/planb/next.mjs hi 20` แล้วปล่อย agent ด้วย prompt ใน README (แทน `<loc>`=hi, `<Language>`=Hindi) — agent ตัวไหนเสร็จ `next.mjs hi 1` ปล่อยตัวใหม่ จนครบ 295
4. รีวิว 4 ตัว: unit อยู่ในโฟลเดอร์เดียวกันแล้ว (`review-12-…` `review-19a-…` `review-3howw-…` `review-48-…`) ปล่อย agent แปลเหมือนบทความ แล้ว `node _internal/i18n/planb/reviews.mjs hi assemble`
5. `node _internal/i18n/planb/assemble.mjs hi all` → ตรวจตาม README ขั้น 6 → commit เฉพาะ path ของตัวเอง
6. ทุก agent จะรายงานปัญหาในต้นฉบับ EN (อ้างว่าไปมาเอง / ค่าขาดกลางคำ) → จดต่อในหัวข้อ "เจอระหว่างทาง" ด้านล่าง

## แผนต่อ
1. **hi ให้จบ** (ถ้ายังไม่จบ — ดูสถานะ hi ล่าสุด): `node _internal/i18n/planb/next.mjs hi status` → แจก batch ที่เหลือ → assemble → ตรวจ → commit (ขั้นตอน 3–7 ใน README)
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

## ข้อควรรู้สำหรับ Claude คนละไอดีบนเครื่องนี้
- `work/<loc>/` เป็นของเครื่องนี้ (gitignored) — งานแปลระหว่างทางอยู่ที่นี่ เปิด session ใหม่ทำต่อได้ทันที `next.mjs status` บอกว่าเหลืออะไร
- `launched.json` จำว่า batch ไหน "แจกไปแล้ว" — ถ้าเปิด session ใหม่แล้ว batch ที่แจกไว้ไม่มีไฟล์ (agent ตายไปกับ session เก่า) `status` จะบอก "launched but unwritten batches" → `redo <i>` ทีละตัวแล้วแจกใหม่
- agent ทำงานเบื้องหลังผูกกับ session ที่ปล่อย — ปิด session = agent หยุด ไฟล์ที่เขียนเสร็จแล้วยังอยู่
- branch ทำงานปัจจุบัน = `redesign/andaman-deck` (โฟลเดอร์นี้มีหลาย session ใช้ร่วมกัน ห้ามสลับ branch)
