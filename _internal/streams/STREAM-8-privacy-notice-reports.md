# STREAM 8 — ร่างประกาศความเป็นส่วนตัว: ส่วน "รายงานสถานะสถานที่" (TH/EN)

> ร่าง v1 · 2026-12-04 · เจ้าของไฟล์: สาย 8 (`STREAM-8-community.md` backlog ขั้น 0 ข้อ 4)
> **ยังไม่ใช่ข้อความที่ใช้จริง** — ต้องผ่าน (1) ทนายที่ owner จ้าง (`STREAM-8-lawyer-questions.md` ส่วนที่ 1) และ (2) owner อนุมัติ · **write endpoint `POST /api/v1/reports` ไม่ขึ้นจริงจนกว่า owner อนุมัติข้อความนี้** (`db/API-v1.md` §6.9 · `STREAM-6-app.md` §4.4)
> ข้อความนี้เป็น**ส่วนหนึ่ง**ของประกาศความเป็นส่วนตัวของแอป/เว็บทั้งตัว (ฉบับเต็มเป็นงานของ owner + ทนาย โดยสาย 6 ส่งรายการข้อมูลจาก `STREAM-6-app.md` §5.3) — ส่วนอื่น (บัญชี ทริป แชต AI ฯลฯ) ไม่อยู่ในไฟล์นี้
> `⟨…⟩` = ช่องที่ owner ต้องเติม/เลือกก่อนใช้ · `[ต้องยืนยันกับทนาย]` = ถ้อยคำทางกฎหมายที่ยังไม่ได้ตรวจ

## ข้อสมมติที่ข้อความนี้ใช้ (ถ้าข้อไหนเปลี่ยน ต้องแก้ข้อความด้วย)
| # | ข้อสมมติ | มาจาก | ถ้าเปลี่ยน |
|---|---|---|---|
| 1 | **ไม่ส่งพิกัดจริงขึ้นเซิร์ฟเวอร์** — แอป/เบราว์เซอร์คำนวณ "อยู่ในรัศมีไหม + ระยะเป็นช่วง" ในเครื่อง | ข้อเสนอ R4 ของสาย 6 (`STREAM-6-app.md` §4.5) · **สาย 8 รับแล้ว** (`STREAM-8-community.md` §6.5) · รอสาย 2 แก้ DDL | ถ้าสาย 2 ยังเก็บ `lat/lng` → ใช้ย่อหน้าสำรอง ⓐ ด้านล่าง |
| 2 | MVP ไม่มีรูป ไม่มีรีวิวข้อความ | owner 2026-12-04 · §6.5 | เพิ่มรูป/รีวิว = ต้องเขียนประกาศส่วนใหม่ |
| 3 | ไม่ต้อง login · login แล้วผูก user id | สาย 6 §4.4 · §6.5 | — |
| 4 | อายุการเก็บตามตาราง §6.5 + `db/schema/0100_user.sql` | สาย 2 §6.9 | ทนายอาจให้เก็บ log นานขึ้น (คำถามทนายข้อ 4) |
| 5 | MVP ไม่ใช้ AI คัดกรองรายงาน | §6.5 | ถ้า owner เลือกใช้บริการแปลหมายเหตุ → เปิดประโยค ⟨แปล⟩ |
| 6 | ข้อมูลอยู่ที่ Cloudflare (D1 · Workers) | สาย 2 | ถ้าย้ายผู้ให้บริการ → แก้ส่วน "เก็บที่ไหน" |
| 7 | หลังลบบัญชี เก็บบันทึกความยินยอม 3 ปีแบบไม่ผูกตัวตน (`consent_archive` · โยงได้แค่รหัสคำขอลบที่ผู้ใช้ถือ) | สาย 2 `3a75772a` · รหัสแสดงบนจอครั้งเดียว ไม่ส่งอีเมล = `8a9262d6` (API-v1 §6.14 `DeletionReceipt`) · owner บอกสาย 2 ว่าไม่มีทนาย ให้ AI ตั้งค่าเริ่มต้น · เหตุผล: PDPA ม.33 วรรค 2 · ม.78 · ม.39(4) (คำแปลอังกฤษ) — **ค่าเริ่มต้นที่มีเหตุผล ไม่ใช่คำแนะนำทางกฎหมาย** | ถ้าเปลี่ยนอายุใน `0100_user.sql` → แก้แถวในตารางอายุการเก็บ + ย่อหน้าสิทธิ์ (TH/EN) |

---

## ภาษาไทย

### รายงานสถานะสถานที่ ("ข้อมูลไม่ตรง?")

เมื่อคุณกด **"ข้อมูลไม่ตรง?"** บนหน้าสถานที่ แล้วส่งรายงาน เราจะได้รับข้อมูลดังนี้

**สิ่งที่คุณส่งมา**
- สถานที่ที่คุณรายงาน และสิ่งที่คุณเลือก (เปิดอยู่ · ปิดชั่วคราว · ปิดถาวร · ย้ายที่ · เวลาเปิดเปลี่ยน · ราคาเปลี่ยน · อื่น ๆ)
- ค่าใหม่ที่คุณใส่ (ถ้ามี) เช่น เวลาเปิด-ปิด หรือระดับราคา
- หมายเหตุสั้น ๆ ไม่เกิน 200 ตัวอักษร (ถ้าคุณเขียน) — **กรุณาอย่าใส่ชื่อ เบอร์โทร หรือข้อมูลส่วนตัวของใครในหมายเหตุ**
- เวลาที่คุณเห็น (เวลาที่กดบนเครื่อง ไม่ใช่เวลาที่ส่งถึงเรา)
- ภาษาของแอป และช่องทางที่ส่ง (iOS · Android · เว็บ)

**ถ้าคุณเปิดสวิตช์ "แนบตำแหน่งครั้งนี้"** (ปิดไว้เป็นค่าเริ่มต้น และต้องเปิดใหม่ทุกครั้ง)
- เครื่องของคุณจะเทียบตำแหน่งของคุณกับตำแหน่งของสถานที่ **ในเครื่องเอง** แล้วส่งให้เราแค่ "อยู่ใกล้สถานที่หรือไม่" และระยะห่างแบบเป็นช่วง (เช่น ไม่เกิน 200 เมตร) พร้อมความแม่นยำของ GPS
- **พิกัดจริงของคุณไม่ถูกส่งมาที่เรา**
- เราใช้ข้อมูลนี้เพื่อให้น้ำหนักรายงานจากคนที่อยู่ที่สถานที่จริงมากกว่า

**ถ้าคุณเข้าสู่ระบบอยู่** รายงานจะผูกกับบัญชีของคุณ เพื่อกันการรายงานซ้ำ และเพื่อแจ้งผลให้คุณ

**ข้อมูลกันสแปม** เราสร้างรหัสที่ย้อนกลับไม่ได้ (hash) จากที่อยู่ IP ของคุณ เพื่อจำกัดจำนวนรายงานต่อวัน และเพื่อดูว่ารายงานหลายชิ้นมาจากคนละคนหรือไม่ · บนเว็บ เราใช้ Cloudflare Turnstile ตรวจว่าผู้ส่งเป็นคน ไม่ใช่บอท ⟨ลิงก์นโยบายความเป็นส่วนตัวของ Turnstile — ตรวจลิงก์ปัจจุบันก่อนใช้⟩

**สิ่งที่เราไม่เก็บจากการรายงาน:** ชื่อ อีเมล เบอร์โทร รูป รายชื่อผู้ติดต่อ รหัสอุปกรณ์ รหัสโฆษณา พิกัดจริง

**เราใช้ข้อมูลนี้ทำอะไร**
- ตรวจว่าข้อมูลสถานที่ของเราเก่าหรือผิดหรือไม่ · รายงานเป็น**สัญญาณให้เราไปตรวจ** เราจะแก้ข้อมูลก็ต่อเมื่อพบแหล่งอื่นที่ยืนยันได้
- แจ้งผลการตรวจให้คุณ (ในแอป เมื่อเปิดหน้าสถานที่นั้นอีกครั้ง)
- กันสแปมและการรายงานที่ไม่สุจริต

**เราไม่ใช้ข้อมูลนี้เพื่อ** โฆษณา ขาย ติดตามคุณข้ามแอปหรือเว็บไซต์ หรือฝึกระบบ AI

**ใครเห็นรายงานของคุณ**
- เฉพาะผู้ดูแลเนื้อหาของ ThailandAddict ⟨ระบุ: ตอนนี้คือเจ้าของเว็บไซต์คนเดียว⟩
- **รายงานของคุณไม่ถูกเผยแพร่เป็นรายชิ้น** และหมายเหตุของคุณไม่ถูกเผยแพร่เลย
- สิ่งที่ผู้อื่นเห็น: ตัวเลขรวมแบบไม่ระบุตัวตน เช่น "ผู้ใช้ 2 คนรายงานว่าปิดชั่วคราว · เรากำลังตรวจ"
- เมื่อเราแก้ข้อมูลสถานที่ตามรายงาน บันทึกแหล่งที่มาจะเขียนว่า "รายงานจากผู้ใช้ · จำนวน · ช่วงวันที่" โดยไม่มีข้อมูลที่ระบุตัวคุณ
- ⟨แปล — เลือกใช้ถ้า owner ตัดสินใจ⟩ ถ้าหมายเหตุเป็นภาษาที่ผู้ดูแลอ่านไม่ออก เราอาจส่งเฉพาะข้อความหมายเหตุไปยังบริการแปลภาษา ⟨ชื่อผู้ให้บริการ⟩ ภายใต้เงื่อนไขที่ไม่นำข้อมูลไปฝึกระบบ

**เราเก็บข้อมูลนานเท่าไร**
| ข้อมูล | ลบหรือตัดออกเมื่อ |
|---|---|
| หมายเหตุ | 90 วันหลังเราปิดเรื่องที่คุณรายงาน |
| การผูกรายงานกับบัญชีของคุณ | 90 วันหลังปิดเรื่อง หรือเมื่อคุณลบบัญชี (แล้วแต่อย่างไหนถึงก่อน) |
| รหัสกันสแปม (hash ของ IP) | ไม่เกิน 30 วัน |
| ผล "อยู่ใกล้หรือไม่" และระยะเป็นช่วง | เก็บไว้กับรายงาน แต่เมื่อตัดการผูกกับบัญชีแล้วจะไม่ระบุตัวคุณ |
| ตัวเลือก ค่าใหม่ เวลา ภาษา ช่องทาง | เก็บไว้เป็นประวัติแบบไม่ระบุตัวตน |
| บันทึกว่าคุณให้หรือถอนความยินยอมเรื่องใด เมื่อใด (หลังลบบัญชี · ไม่ผูกกับชื่อ อีเมล หรือบัญชี) | 3 ปีหลังลบบัญชี |

เราลบตามตารางนี้ด้วยระบบอัตโนมัติรายวัน และบันทึกว่าการลบแต่ละรอบทำงานแล้ว [ต้องยืนยันกับทนาย: ระยะเวลาเหล่านี้ไม่ขัดกับหน้าที่เก็บข้อมูลจราจรทางคอมพิวเตอร์]

**ฐานทางกฎหมาย** [ต้องยืนยันกับทนาย — ข้อความด้านล่างเป็นข้อเสนอ]
- เนื้อหารายงานและข้อมูลกันสแปม: ประโยชน์โดยชอบด้วยกฎหมายของเราและของผู้ใช้คนอื่น ในการรักษาข้อมูลท่องเที่ยวให้ถูกต้องและป้องกันการใช้งานที่ไม่สุจริต
- ผล "อยู่ใกล้หรือไม่": ความยินยอมของคุณ ซึ่งคุณให้ทุกครั้งที่เปิดสวิตช์ และไม่ให้ก็ยังส่งรายงานได้

**เก็บที่ไหน** ข้อมูลเก็บบนบริการของ Cloudflare, Inc. ซึ่งอาจประมวลผลบนเซิร์ฟเวอร์นอกประเทศไทย ⟨มาตรการคุ้มครองการส่งข้อมูลออกนอกประเทศ — ทนายเขียน⟩ [ต้องยืนยันกับทนาย]

**สิทธิ์ของคุณ**
- ขอดู ขอสำเนา ขอลบ หรือคัดค้านการใช้ข้อมูลรายงานของคุณได้ · ถอนความยินยอมเรื่องตำแหน่งได้โดยไม่เปิดสวิตช์ในครั้งต่อไป
- ถ้าคุณไม่ได้เข้าสู่ระบบ เราระบุรายงานของคุณได้จาก **"รหัสรายงาน"** ที่แอปเก็บไว้ในเครื่องของคุณเท่านั้น — กรุณาแนบรหัสนี้เมื่อติดต่อเรา
- ลบบัญชี = รายงานที่ส่งแล้วจะไม่ผูกกับคุณอีก · รายงานที่ยังค้างในเครื่อง (ยังไม่ได้ส่ง) จะถูกลบพร้อมข้อมูลในเครื่อง
- หลังลบบัญชี เราเก็บไว้เพียงบันทึกว่าคุณให้หรือถอนความยินยอมเรื่องใด เมื่อใด โดยไม่ผูกกับชื่อ อีเมล หรือบัญชี เพื่อใช้เป็นหลักฐานหากมีข้อพิพาทเท่านั้น และลบทิ้งเมื่อครบ 3 ปี · บันทึกนี้โยงกลับถึงคุณได้ทางเดียวคือ **"รหัสคำขอลบ"** ซึ่งเราแสดงบนหน้าจอ**ครั้งเดียว**ตอนลบบัญชี และไม่ส่งทางอีเมล (อีเมลของคุณถูกลบไปพร้อมบัญชี) — กรุณาคัดลอกหรือบันทึกไว้ · เราใช้รหัสนี้ค้นหาตัวคุณไม่ได้ ใช้ได้แค่ดูว่าการลบเสร็จแล้วหรือยัง · ถ้าคุณมีข้อร้องเรียนให้แนบรหัสนี้มาด้วย
- ติดต่อเรื่องข้อมูลส่วนบุคคล: ⟨อีเมล/แบบฟอร์มที่ owner กำหนด⟩ · คุณมีสิทธิ์ร้องเรียนต่อสำนักงานคณะกรรมการคุ้มครองข้อมูลส่วนบุคคล [ต้องยืนยันกับทนาย: ชื่อหน่วยงานและช่องทางปัจจุบัน]

**ผู้ควบคุมข้อมูล** ⟨ชื่อบุคคลหรือบริษัท · ที่อยู่ — ทนาย/owner กำหนด⟩

ฉบับ ⟨เลขเวอร์ชัน⟩ · มีผล ⟨วันที่⟩

---

## English

### Place status reports ("Something wrong?")

When you tap **"Something wrong?"** on a place page and send a report, we receive the following.

**What you send us**
- The place you are reporting and the option you choose (open · temporarily closed · permanently closed · moved · hours changed · price changed · other)
- Any new value you enter, such as opening hours or a price level
- An optional short note of up to 200 characters — **please don't include names, phone numbers or anyone's personal details**
- When you saw it (the time you tapped on your device, not when the report reached us)
- Your app language and how you sent it (iOS · Android · web)

**If you turn on "Attach my location this time"** (off by default, and you must turn it on again each time)
- Your device compares your location with the place's location **on the device itself** and sends us only whether you were near the place, a distance band (for example, within 200 m) and the GPS accuracy
- **Your actual coordinates are not sent to us**
- We use this to give more weight to reports from people who were actually there

**If you are signed in**, the report is linked to your account so we can avoid duplicate reports and tell you the outcome.

**Anti-spam data.** We create a one-way code (hash) from your IP address to limit how many reports can be sent per day and to tell whether several reports came from different people. On the web, we use Cloudflare Turnstile to check that the sender is a person, not a bot. ⟨link to Turnstile's privacy notice — check the current link before use⟩

**What we don't collect when you report:** your name, email, phone number, photos, contacts, device ID, advertising ID, or your actual coordinates.

**What we use it for**
- To check whether our information about the place is out of date or wrong. A report is **a signal for us to check**; we only change the information after we find another source that confirms it
- To tell you the outcome (in the app, the next time you open that place)
- To prevent spam and bad-faith reports

**We don't use it** for advertising, for sale, to track you across other apps or websites, or to train AI systems.

**Who sees your report**
- Only ThailandAddict's content staff ⟨state: currently the site owner alone⟩
- **Your report is never published on its own**, and your note is never published at all
- What others may see: an anonymous count, such as "2 users reported this place temporarily closed · we're checking"
- When we update a place based on reports, the source record says "user reports · count · date range", with nothing that identifies you
- ⟨translation — use only if the owner decides⟩ If a note is in a language our staff can't read, we may send only the note text to a translation service ⟨provider name⟩ under terms that don't allow it to be used for training

**How long we keep it**
| Data | Deleted or unlinked |
|---|---|
| Your note | 90 days after we close the matter you reported |
| The link between the report and your account | 90 days after we close the matter, or when you delete your account, whichever comes first |
| Anti-spam code (IP hash) | Within 30 days |
| "Near the place or not" and the distance band | Kept with the report, but no longer identifies you once the account link is removed |
| The option, new value, time, language and channel | Kept as anonymous history |
| A record of which consents you gave or withdrew, and when (after account deletion · not linked to your name, email or account) | 3 years after you delete your account |

An automatic daily job deletes data on this schedule and records that each run happened. [to confirm with counsel: these periods don't conflict with any duty to keep computer traffic data]

**Legal basis** [to confirm with counsel — proposal only]
- Report contents and anti-spam data: our legitimate interest, and that of other users, in keeping travel information accurate and preventing abuse
- "Near the place or not": your consent, which you give each time you turn the switch on; you can still send a report without it

**Where it is stored.** Data is stored with Cloudflare, Inc. and may be processed on servers outside Thailand. ⟨safeguards for transfers abroad — to be written by counsel⟩ [to confirm with counsel]

**Your rights**
- You can ask to see, copy or delete your report data, or object to its use. You withdraw consent for location simply by not turning the switch on next time
- If you weren't signed in, we can only find your report by the **report code** that the app keeps on your device — please include it when you contact us
- Deleting your account means reports you already sent are no longer linked to you. Reports still waiting on your device (not yet sent) are deleted with your device data
- After you delete your account, we keep only a record of which consents you gave or withdrew, and when, not linked to your name, email or account. We use it only as evidence if there is a dispute, and delete it after 3 years. The only way to connect it back to you is the **deletion reference** we show on screen **once** when you delete your account. We don't email it, because your email is deleted with your account, so please copy or save it. We can't use it to look you up; it only lets you check whether the deletion is finished. Include it if you ever contact us with a complaint
- Privacy contact: ⟨email/form set by the owner⟩ · You have the right to complain to Thailand's Personal Data Protection Committee office [to confirm with counsel: current name and channel]

**Data controller** ⟨person or company name · address — set by counsel/owner⟩

Version ⟨number⟩ · effective ⟨date⟩

---

## ย่อหน้าสำรอง ⓐ — ใช้เฉพาะเมื่อยังเก็บพิกัดจริง (ไม่รับ R4)
แทนย่อหน้า "ถ้าคุณเปิดสวิตช์…" ด้วย:
- TH: เราจะได้รับตำแหน่งของคุณ (ละติจูด ลองจิจูด และความแม่นยำ) ณ ตอนที่กดส่ง เพื่อคำนวณว่าคุณอยู่ใกล้สถานที่หรือไม่ · **เราลบพิกัดภายใน 90 วัน** เหลือไว้แค่ผล "อยู่ใกล้หรือไม่" และระยะเป็นช่วง
- EN: We receive your location (latitude, longitude and accuracy) at the moment you send, to work out whether you were near the place. **We delete the coordinates within 90 days** and keep only "near or not" and a distance band.
และเพิ่มแถว "พิกัด · ไม่เกิน 90 วัน" ในตารางอายุการเก็บ · แก้ป้าย privacy ใน `STREAM-6-app.md` §5.3 ให้เป็น "ตำแหน่งละเอียด"

---

## ข้อความสั้นในหน้าจอ (just-in-time) — ให้สาย 6 ใช้ · ต้องตรงกับประกาศด้านบน

**ก่อน dialog ขอสิทธิ์ตำแหน่งของระบบ (หน้าอธิบาย)**
- TH: **แนบตำแหน่งครั้งนี้?** เครื่องของคุณจะเช็คว่าคุณอยู่ใกล้ ⟨ชื่อสถานที่⟩ ไหม แล้วส่งให้เราแค่ "ใกล้/ไม่ใกล้" — ไม่ส่งพิกัดจริง · ช่วยให้รายงานของคุณมีน้ำหนักมากขึ้น · ไม่แนบก็ส่งรายงานได้
- EN: **Attach your location this time?** Your device checks whether you're near ⟨place⟩ and sends us only "near / not near" — never your actual coordinates. It gives your report more weight. You can still send it without.

**ใต้ปุ่มส่ง**
- TH: รายงานของคุณไม่ถูกเผยแพร่ หมายเหตุมีแต่ทีมงานที่เห็น · [กติกาชุมชน] · [ความเป็นส่วนตัว]
- EN: Your report isn't published, and only our team sees your note. · [Community rules] · [Privacy]

**หลังส่ง**
- TH: ได้รับแล้ว ขอบคุณ — เราจะตรวจกับแหล่งอื่นก่อนแก้ข้อมูล จึงอาจยังไม่เปลี่ยนทันที · รหัสรายงานของคุณเก็บไว้ในเครื่องนี้
- EN: Got it, thank you. We'll check it against other sources before changing anything, so it may not update right away. Your report code is saved on this device.

**แบบฟอร์มบนเว็บ (ไม่มีแอป)** ใช้ข้อความเดียวกัน + ประโยค Turnstile · เว็บแสดงรหัสรายงานให้ผู้ใช้จดไว้ (ไม่มีที่เก็บในเครื่องแบบแอป — หรือเก็บใน localStorage ถ้าผู้ใช้ยอม ⟨สาย 6/9 ตัดสิน⟩)

---

## เช็คลิสต์ก่อน owner อนุมัติ
- [ ] ทนายตอบคำถามส่วนที่ 1 (`STREAM-8-lawyer-questions.md` ข้อ 1–16) แล้ว และแก้ป้าย [ต้องยืนยันกับทนาย] ทุกจุดในไฟล์นี้
- [ ] สาย 2 ยืนยัน R4 (ไม่เก็บ `lat/lng`) หรือใช้ย่อหน้าสำรอง ⓐ
- [ ] owner เติมทุกช่อง ⟨…⟩: ผู้ควบคุมข้อมูล · ช่องทางติดต่อ · ใช้บริการแปลหรือไม่ · เลขเวอร์ชัน/วันที่
- [ ] ป้าย privacy ของ store (`STREAM-6-app.md` §5.3) ตรงกับข้อความนี้ · ผลตรวจรอบ 1 (`STREAM-8-rules-check.md` A/B): ผล "อยู่ใกล้หรือไม่" ที่เก็บบนเซิร์ฟเวอร์ = **collected** ทั้ง Apple และ Play แม้คำนวณในเครื่อง · ช่วงระยะจากจุดที่รู้ตำแหน่ง → ประกาศเป็น **ตำแหน่งละเอียด (Precise)** ผูกตัวตนเมื่อ login · ช่องหมายเหตุ = **Other User Content** (Apple)
- [ ] ถ้อยคำ "พิกัดจริงของคุณไม่ถูกส่งมาที่เรา" ยังจริง แต่**ห้ามเขียนว่า "เราไม่เก็บตำแหน่ง"** — ผลเทียบตำแหน่งก็เป็นข้อมูลตำแหน่ง
- [ ] สาย 3 แปลเป็นภาษาอื่นหลังฉบับ TH/EN ผ่านทนายแล้ว (ฉบับไหนมีผลทางกฎหมาย = คำถามทนายข้อ 6)
- [ ] owner พิมพ์อนุมัติในห้องที่ทำงานนี้ → สาย 2 เปิด endpoint ได้ (ห้องควบคุม deploy)
