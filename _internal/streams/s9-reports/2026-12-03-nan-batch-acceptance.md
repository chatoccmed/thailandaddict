# รับงาน "นำร่องน่าน" (สาย 1) ด้วย check-batch-quality — 2026-12-03

> สาย 9 · อ่านอย่างเดียว · เกณฑ์ยังเป็นข้อเสนอ (owner Q1) · ผลนี้ใช้ประกอบการตัดสินของห้องควบคุม ไม่ได้ตีกลับงานเอง

**ชุดที่ตรวจ:** ไฟล์ TH+EN (articles / reviews / roundups) ที่เพิ่มหรือแก้หลัง `ef8b747c` จนถึง HEAD `aeac70fb` = **84 ไฟล์** (ตัด `hat-yai-cafe-guide` กับ `michelin-krua-baan-platong` ออก เพราะไม่ใช่ชุดน่าน) · ลิงก์เข้านับจาก build จริง `~/tl-build-ta/astro/dist` (`dd557348` ซึ่งมีชุดน่านครบ)

```bash
git diff --name-only --diff-filter=AM ef8b747c HEAD -- astro/src/content/{articles,articles-en,reviews,reviews-en,roundups,roundups-en} | grep -v 'hat-yai-cafe-guide\|michelin-krua' > files.txt
xargs node _internal/qa/check-batch-quality.mjs --dist ~/tl-build-ta/astro/dist < files.txt
```

## ผล: ผ่าน 80 / 84 · ตก 4 (ข้อเดียวกันทั้งหมด = ลิงก์เข้าน้อย)

| ไฟล์ | ข้อที่ตก | แก้อย่างไร (สาย 1) |
|---|---|---|
| `roundups/top10-luxury-hotels-nan` + `-en` | มีหน้าเดียวลิงก์มา (`city-nan`) — ขั้นต่ำ 2 | ใส่ลิงก์ใน `related`/`rail` ของรีวิวโรงแรมน่าน หรือของ `top10-hotels-nan` / `top10-budget-hotels-nan` (รายการราคาประหยัดถูกลิงก์จากหน้าคาเฟ่ทั้ง 9 หน้าแล้ว — ใช้แบบเดียวกันได้) |
| `roundups/top10-romantic-hotels-nan` + `-en` | เหมือนกัน | เหมือนกัน |

**ข้ออื่นผ่านทั้งชุด:** หน้าเจาะลึก TH สั้นสุด 1,864 ตัวอักษร (เกณฑ์ 1,200) · EN สั้นสุด 465 คำ (เกณฑ์ 250) · ความเหมือนสูงสุด 0.155 (เกณฑ์ < 0.5) · ประโยคแม่แบบสูงสุด 11.9% (เกณฑ์ ≤ 15%) · ไม่มี title/meta ซ้ำ · ไม่มีสถานที่ซ้ำ 2 หน้า · ไม่มีลิงก์ตาย · หน้าจัดอันดับมี ≥ 5 รายการ (luxury/romantic มี 6)
**เตือน (ไม่นับตก):** 29 หน้า TH ยังไม่มีบล็อก `place` (PLACE-SCHEMA-v1) — รอสาย 2 ต่อ `check-place.mjs`

## ข้อสังเกต
- ถ้านับลิงก์เข้าจาก**ซอร์ส** (ไม่ใช้ `--dist`) หน้าเจาะลึก EN ทุกหน้าจะตก "มีหน้าเดียวลิงก์มา" เพราะหน้า hub ของ EN ถูกสร้างตอน build → **รับงานจริงต้องใช้ `--dist` เสมอ**
- หน้าเจาะลึกน่าน 26 หน้าไม่มีรูป hero (ใช้ `heroEmoji` แทน) — ตั้งใจ ไม่ใช่บั๊ก (`audit-articles.mjs` รายงานเป็น "no hero")
- ข้อ G (สุ่มอ่าน 5% + เปิดแหล่งที่อ้าง) **ยังไม่ได้ทำ** — ต้องเปิดเว็บแหล่งจริงทีละหน้า
- ระหว่างรอบนี้ตัวตรวจเจอ heap เต็ม (4 GB) ตั้งแต่ไฟล์แรก → แก้ใน `check-batch-quality.mjs` แล้ว (ประมวลทีละภาษา + corpus แบบเบา + รันตัวเองซ้ำด้วย heap 8 GB อัตโนมัติ) · `--selftest` ยังผ่าน
