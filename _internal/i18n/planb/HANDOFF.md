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

## แผนต่อ
1. **hi ให้จบ** (ถ้ายังไม่จบ — ดูสถานะ hi ล่าสุด): `node _internal/i18n/planb/next.mjs hi status` → แจก batch ที่เหลือ → assemble → ตรวจ → commit (ขั้นตอน 3–7 ใน README)
2. **he** (ฮีบรู · RTL): เขียน `RULES-he.md` + `glossary-he.txt` จาก `tm.he.json` แล้วทำตาม README
   - ⚠️ **วีซ่า:** `entry-rules.json` ไม่ได้ระบุชื่อ Israel ในข้อความ (บอกแค่ "60 ประเทศ รวม US/UK/EU/…") → **ห้ามเดา** ให้ถามห้องควบคุม/owner ก่อนว่าจะเขียนให้คนอิสราเอลว่ากี่วัน หรือให้กฎสั่ง "แปลประโยควีซ่าตามต้นฉบับ EN โดยไม่ระบุสัญชาติ"
   - ทิศ RTL จัดการโดย layout แล้ว ไม่ต้องทำอะไรในข้อมูล · ชื่อธุรกิจละตินในข้อความ RTL เป็นเรื่องปกติ
3. **ar** (อารบิก · RTL): เหมือน he · วีซ่า: ข้อความใน entry-rules ระบุ "the Gulf states" = 30 วัน (ผู้อ่านอารบิกไม่ได้มาจากอ่าวทั้งหมด — ให้เขียนแบบ "ผู้ถือพาสปอร์ตประเทศอ่าว 30 วัน" ตามต้นฉบับ และถามห้องควบคุมถ้าไม่แน่ใจ)
4. หลังแต่ละภาษา: ห้องควบคุม build + เปิดดู `/<loc>/bangkok-food-guide` สัก 2 หน้า + deploy (คนแปลไม่ build/deploy เอง)

## ข้อควรรู้สำหรับ Claude คนละไอดีบนเครื่องนี้
- `work/<loc>/` เป็นของเครื่องนี้ (gitignored) — งานแปลระหว่างทางอยู่ที่นี่ เปิด session ใหม่ทำต่อได้ทันที `next.mjs status` บอกว่าเหลืออะไร
- `launched.json` จำว่า batch ไหน "แจกไปแล้ว" — ถ้าเปิด session ใหม่แล้ว batch ที่แจกไว้ไม่มีไฟล์ (agent ตายไปกับ session เก่า) `status` จะบอก "launched but unwritten batches" → `redo <i>` ทีละตัวแล้วแจกใหม่
- agent ทำงานเบื้องหลังผูกกับ session ที่ปล่อย — ปิด session = agent หยุด ไฟล์ที่เขียนเสร็จแล้วยังอยู่
- branch ทำงานปัจจุบัน = `redesign/andaman-deck` (โฟลเดอร์นี้มีหลาย session ใช้ร่วมกัน ห้ามสลับ branch)
