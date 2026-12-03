# PLACE-SCHEMA v1 — ข้อมูลมีโครงสร้างของ "สถานที่" (สาย 2 ↔ สาย 1)

> ร่าง v1 · 2026-12-03 · เจ้าของ: สาย 2 (ข้อมูลและการตรวจสอบ) · ผู้ใช้หลัก: สาย 1 (เนื้อหา — นำร่องน่าน), สาย 4/5/6 (planner, AI, แอป)
> สถานะ: **v1 เสนอให้ s1-content แล้ว — รอยืนยัน** (ดู §9 บันทึกการตกลง)
> กฎแหล่งข้อมูล = `_internal/VERIFICATION-POLICY.md` · กฎพิกัด = `_internal/MAP-DATA-POLICY.md` · คำศัพท์ tag = `_internal/PLACE-TAGS-SPEC.md` (ใช้ต่อ ไม่ซ้ำ)

---

## 0. ทำไมต้องมี และหลักการ 6 ข้อ

หน้าเจาะลึก ~3,000 หน้าของสาย 1 ต้องเขียนข้อมูลลง**รูปที่ D1 รับได้ทันที** ไม่ใช่ร้อยแก้วล้วน — ไม่งั้นต้องกลับมาสกัดใหม่ทั้งหมด (`WORKSTREAMS-PLAN-2026-12.md` §5)

1. **เพิ่มอย่างเดียว ไม่แตะของเดิม** — บล็อก `place` เป็นฟิลด์ใหม่ระดับบนสุดใน JSON ที่มีอยู่แล้ว (`articles/*.json` หรือ `reviews/*.json`) · `astro/src/lib/schemas.mjs` ไม่ตัด key ที่ไม่รู้จัก (ตั้งแต่ 2026-09-09) → **เว็บ render เหมือนเดิมทุกไบต์** แม้ยังไม่ได้แก้ schema · ร้อยแก้วบนหน้ายังเขียนเหมือนเดิม
2. **ไม่รู้ = ไม่ใส่** — ฟิลด์ที่ไม่มีแหล่ง ให้เว้นไว้ (หรือ `"unknown"` สำหรับตัวกรอง 3 สถานะ) ห้ามเดา ห้ามเติมค่า "น่าจะใช่"
3. **ทุกค่ามีหลักฐาน** — ค่าทุกค่าชี้ไปที่ `sources[]` ด้วย `src: ["s1","s2"]`
4. **คนเขียนไม่ตัดสิน confidence** — ตัวตรวจแบบโค้ด (`db/scripts/check-place.mjs`, สาย 2 เขียน) คำนวณจากแหล่งตามกฎ VERIFICATION-POLICY §2 แล้วเขียนผลกลับ · ถ้าคนเขียนใส่เอง ตัวตรวจจะคำนวณใหม่และฟ้องถ้าไม่ตรง
5. **ข้อเท็จจริงไม่ขึ้นกับภาษา** — บล็อก `place` อยู่ใน**ไฟล์ภาษาไทย (ต้นฉบับ) ไฟล์เดียว** · ไฟล์แปลไม่ต้องก๊อปบล็อกนี้ (ingest อ่านจาก TH) · ข้อความที่ต้องแปลมีแค่ `name`/`address`/`hoursNote` ซึ่งเก็บเป็น `{th,en}` ในบล็อก
6. **Google ไม่ใช่แหล่งของค่า** — ห้ามคัดลอก/เก็บค่าจาก Google Maps / Street View (ToS §3.2.3) · เก็บได้แค่ `googlePlaceId` เพื่อให้แอปเปิด Google แบบสด

---

## 1. บล็อก `place` — สเปกเต็ม

วางที่ระดับบนสุดของ JSON หน้าเจาะลึก 1 หน้า = 1 place · **ค่าในตัวอย่างนี้สมมติทั้งหมด (รูปแบบเท่านั้น) ห้ามก๊อปไปใช้**

```jsonc
"place": {
  // ── ตัวตน ─────────────────────────────────────────────
  "id": "nan-eat-example-kitchen",     // จำเป็น · คงที่ตลอดชีพ (ดู §2) · ไม่เปลี่ยนแม้ slug/ชื่อเปลี่ยน
  "category": "eat",                    // จำเป็น · eat | cafe | see | shop | stay | kids  (§3)
  "subcategory": "northern-thai",       // ไม่บังคับ · คำศัพท์ §3.1
  "province": "nan",                    // จำเป็น · slug จังหวัด/คลัสเตอร์ ตรงกับ `cluster` เดิม
  "district": { "th": "อำเภอเมืองน่าน", "en": "Mueang Nan" },   // ไม่บังคับ
  "name":    { "th": "<ชื่อไทย>", "en": "<English name>", "local": null },  // th+en จำเป็น · local = ชื่อบนป้ายถ้าต่าง
  "address": { "th": "…", "en": "…" },  // ไม่บังคับ · ตามที่แหล่งเขียน ห้ามแต่งเลขที่

  // ── สถานะ ─────────────────────────────────────────────
  "status": { "v": "open", "src": ["s1","s2"] },   // open | temp-closed | closed | unknown  (closed = เรื่องเสี่ยง ต้อง ≥2 แหล่ง)

  // ── พิกัด (ใส่เฉพาะเมื่อยืนยันแล้ว) ─────────────────────
  "geo": {
    "lat": 18.00000, "lng": 100.00000,               // ≥5 ตำแหน่งทศนิยม
    "precision": "poi",                              // poi เท่านั้นที่ขึ้นพินได้ · road/area ห้ามใส่ในเนื้อหา (MAP-DATA-POLICY)
    "via": "osm",                                    // osm | overpass | nominatim | mapillary | venue | field
    "osm": "node/123456789",                         // ถ้ามี
    "src": ["s3"]
  },
  // ไม่มีพิกัดที่ยืนยัน → ไม่ใส่ geo เลย (หน้าเว็บ/แอปลิงก์ที่อยู่ไปแผนที่แทน)

  // ── เวลาเปิด ───────────────────────────────────────────
  "hours": {
    "weekly": [                                      // ช่วงเวลาต่อวัน · วันละหลายช่วงได้ (ปิดบ่าย)
      { "d": ["mon","tue","wed","thu","fri","sat","sun"], "open": "09:00", "close": "21:00" }
    ],
    "closedDays": [],                                // ["wed"] = ปิดทุกพุธ (ซ้ำกับ weekly ได้ เพื่อความชัด)
    "note": { "th": "ปิดตามวันหยุดเทศกาลบางวัน", "en": "…" },   // ข้อความเสริม ไม่บังคับ
    "src": ["s1","s2"]
  },
  // close < open = ข้ามเที่ยงคืน ("18:00"→"02:00") · 24 ชม. = "00:00"→"24:00"
  // แหล่งบอกแค่ "เปิดทุกวัน" ไม่บอกเวลา → ไม่ใส่ hours, เขียนใน note ไม่ได้ (ไม่ใช่ข้อเท็จจริงเชิงโครงสร้าง)

  // ── ราคา ───────────────────────────────────────────────
  "price": {
    "level": 1,                                      // 1–4 (§4) · จำเป็นถ้ามี min/max
    "min": 100, "max": 300, "currency": "THB",
    "per": "person",                                 // person | night | entry | item | hour
    "entry": { "thai": 20, "foreigner": 100, "child": 0 },   // ค่าเข้า (ที่เที่ยว) · ใส่เท่าที่แหล่งบอก
    "src": ["s1"]
  },

  // ── ตัวกรองนักเดินทาง (3 สถานะ) ────────────────────────
  "filters": {
    "halal":       { "v": "unknown" },
    "vegetarian":  { "v": "yes", "src": ["s1"], "note": { "th": "มีเมนูผัก 4 อย่าง", "en": "…" } },
    "kidFriendly": { "v": "unknown" },
    "accessible":  { "v": "unknown" }
  },
  // v = "yes" (ยืนยันจากแหล่ง) | "no" (ยืนยันว่าไม่) | "unknown" (ค่าเริ่มต้น) · ไม่ใส่ตัวกรอง = unknown
  // นิยามแต่ละตัว §5 — halal และ accessible เป็น "เรื่องเสี่ยง" (VERIFICATION-POLICY §5)

  // ── ข้อมูลติดต่อ / id ภายนอก ───────────────────────────
  "contact": { "phone": "+66…", "website": "https://…", "facebook": "https://www.facebook.com/…", "instagram": null, "line": null },
  "externalIds": { "osm": "node/…", "agodaHid": null, "klook": null, "wongnai": null, "michelin": null, "googlePlaceId": null },

  // ── ข้อมูลเสริมตามหมวด (ไม่บังคับ · §6) ─────────────────
  "extra": {
    "mustOrder": ["…"],          // eat/cafe · ชื่อเมนูตามแหล่ง
    "reservation": "no",         // yes | no | recommended | unknown
    "parking": "yes",            // yes | no | unknown
    "payment": ["cash","promptpay"],   // cash | card | promptpay | alipay | wechat
    "englishMenu": "unknown",    // yes | no | unknown
    "visitMinutes": 60,          // see/kids · เวลาที่ใช้โดยประมาณตามแหล่ง
    "bestTime": { "th": "…", "en": "…" },
    "src": ["s2"]
  },

  // ── แหล่ง (หัวใจของทั้งหมด) ─────────────────────────────
  "sources": [
    { "id": "s1", "type": "facebook", "tier": "A", "publisher": "<venue>-fb",
      "url": "https://www.facebook.com/<page>/posts/<id>", "seenAt": "2026-12-05", "postedAt": "2026-11-20",
      "quote": "<ข้อความจากแหล่งตรง ๆ ≤25 คำ>", "supports": ["hours","status"] },
    { "id": "s2", "type": "review-site", "tier": "F", "publisher": "wongnai",
      "url": "https://www.wongnai.com/…", "seenAt": "2026-12-05",
      "quote": "…", "supports": ["hours","price","status"] },
    { "id": "s3", "type": "osm", "tier": "D", "publisher": "osm",
      "url": "https://www.openstreetmap.org/node/123456789", "seenAt": "2026-12-05",
      "quote": "amenity=restaurant name=<…>", "supports": ["geo"] }
  ],

  // ── ผลการตรวจ (ตัวตรวจเขียน · คนเขียนเว้นไว้ได้) ─────────
  "verifiedAt": "2026-12-05",       // วันที่คนเขียนตรวจแหล่งครบรอบ (ต้องเป็นวันจริง ห้ามใส่ล่วงหน้า/ย้อนหลังปลอม)
  "confidence": "medium",           // ← เขียนโดย check-place.mjs = ค่าต่ำสุดของ status/hours/geo ที่มี
  "fieldConfidence": { "status": "high", "hours": "medium", "geo": "medium", "price": "low" },  // ← ตัวตรวจเขียน
  "schema": "place/1"               // เวอร์ชันสเปก
}
```

**ฟิลด์ที่จำเป็นขั้นต่ำ** (ตัวตรวจแดงถ้าขาด): `id` · `category` · `province` · `name.th` · `name.en` · `status` · `sources` (≥1) · `verifiedAt` · `schema`
**ทุกอย่างที่เหลือไม่บังคับ** — ใส่เท่าที่มีแหล่ง

### 1.1 `sources[]` — ฟิลด์ทีละตัว
| ฟิลด์ | ความหมาย |
|---|---|
| `id` | `s1`, `s2`… ไม่ซ้ำภายในบล็อก |
| `type` | `official-site` · `facebook` · `instagram` · `line` · `gov` · `operator` · `michelin` · `cicot` · `jci` · `venue-reply` · `field-check` · `user-report` · `ota-feed` · `osm` · `mapillary` · `review-site` · `news` |
| `tier` | A–F ตาม VERIFICATION-POLICY §3 (A ต้นทาง · B ภาคสนาม · C partner · D แผนที่เปิด · E Google [ไม่นับเป็นแหล่งค่า] · F รีวิว/ข่าว) |
| `publisher` | **กุญแจความอิสระ** — แหล่งที่ publisher เดียวกันนับเป็น 1 (OTA หลายเจ้าที่ดึงฟีดโรงแรมเดียวกัน → publisher `"hotel-feed"` เหมือนกัน · ข่าวหลายเจ้าอ้างประกาศเดียว → publisher = หน่วยงานที่ประกาศ) |
| `url` | ลิงก์ตรงไปหน้าที่เห็นค่า (ไม่ใช่หน้าแรกของเว็บ) |
| `seenAt` | วันที่เปิดดูจริง `YYYY-MM-DD` |
| `postedAt` | วันที่โพสต์/อัปเดตของแหล่ง ถ้าเห็น (ใช้ตัดสิน "ข้อมูลเก่า") |
| `quote` | ≤25 คำ ภาษาต้นฉบับ ตัดมาจากแหล่งตรง ๆ (ไม่สรุป) |
| `supports` | ฟิลด์ที่แหล่งนี้ยืนยัน: `status` `geo` `hours` `price` `filters.halal` … |

---

## 2. `place.id` — กติกา

- รูป: `<province>-<category>-<ชื่อ en แบบ kebab ≤40 ตัว>` เช่น `nan-eat-<ชื่อร้าน>`, `nan-see-wat-phumin`
- **ตั้งครั้งเดียวไม่เปลี่ยน** — เปลี่ยนชื่อร้าน/slug/หมวดทีหลัง id ยังเดิม (D1 ผูกทุกอย่างกับ id)
- ชนกัน → เติม `-2`, `-<อำเภอ>` · สาขา = คนละ id (`…-nimman`, `…-old-town`)
- **โรงแรมที่มีรีวิวอยู่แล้ว:** id = `stay-` + slug รีวิวเดิม ตัด `review-` (เช่น `stay-137-pillars-house-chiang-mai`) · ingest ทำให้อัตโนมัติ สาย 1 ไม่ต้องทำย้อนหลัง
- ตัวตรวจเช็คว่า id ไม่ซ้ำทั้ง repo

## 3. `category` (6 ค่า — เท่ากับปุ่มกรองหลักในแอป)

| ค่า | ใช้กับ | หมายเหตุ |
|---|---|---|
| `eat` | ร้านอาหาร · สตรีทฟู้ด · ตลาดอาหาร | |
| `cafe` | คาเฟ่ · ร้านขนม/เบเกอรี่ | ตลาดเป็น `shop` ถ้าคนไปเพื่อซื้อของ |
| `see` | ที่เที่ยว · วัด · พิพิธภัณฑ์ · ธรรมชาติ · จุดชมวิว | |
| `shop` | ตลาด · ถนนคนเดิน · ห้าง · ของฝาก · หัตถกรรม | หมวดใหม่ (ยังไม่มีเนื้อหา) |
| `stay` | ที่พักทุกแบบ | รีวิวโรงแรมเดิมเข้าหมวดนี้อัตโนมัติ |
| `kids` | ที่ที่ทำมาเพื่อเด็กโดยตรง (สวนน้ำ สวนสัตว์ พิพิธภัณฑ์เด็ก) | ที่เที่ยวทั่วไปที่เด็กไปได้ = `see` + `filters.kidFriendly` |

### 3.1 `subcategory` (คำศัพท์ v1 · เพิ่มได้โดยแจ้งสาย 2)
- eat: `northern-thai` `isan` `southern-thai` `central-thai` `seafood` `noodle` `streetfood` `vegetarian` `halal` `international` `fine-dining` `buffet` `night-market-food`
- cafe: `specialty-coffee` `bakery` `dessert` `view-cafe` `garden-cafe` `tea`
- see: `temple` `museum` `nature` `waterfall` `viewpoint` `park` `beach` `island` `cave` `historic` `market-sight` `activity`
- shop: `market` `walking-street` `mall` `souvenir` `handicraft` `local-product`
- stay: `hotel` `resort` `hostel` `homestay` `villa` `apartment`
- kids: `water-park` `zoo` `aquarium` `play-center` `farm` `science`

`tags` เดิม (PLACE-TAGS-SPEC) ใช้ต่อได้ตามปกติ — ใส่ที่ระดับบนสุดของ JSON เหมือนเดิม ไม่ต้องย้ายเข้า `place`

## 4. `price.level`
| level | eat/cafe (ต่อคน) | stay (ต่อคืน) | see/kids (ค่าเข้าต่างชาติ) |
|---|---|---|---|
| 1 | < ฿150 | < ฿1,000 | ฟรี – ฿100 |
| 2 | ฿150–400 | ฿1,000–2,500 | ฿101–300 |
| 3 | ฿401–1,000 | ฿2,501–6,000 | ฿301–1,000 |
| 4 | > ฿1,000 | > ฿6,000 | > ฿1,000 |
ราคาแสดงเป็น**ช่วง + วันที่**เสมอ (VERIFICATION-POLICY §4) · ไม่รู้ min/max แต่รู้ระดับจากแหล่ง → ใส่แค่ `level` + `src`

## 5. นิยามตัวกรอง 3 สถานะ (ต้องเหมือนกันทุกหน้า ไม่งั้นตัวกรองในแอปโกหก)

| ตัวกรอง | `yes` ต้องมีหลักฐานแบบนี้ | `no` | ข้อห้าม |
|---|---|---|---|
| `halal` | **รับรอง CICOT** (เจอชื่อในฐานข้อมูล CICOT) หรือป้ายรับรองจากสำนักงานคณะกรรมการอิสลามจังหวัดที่เห็นในแหล่ง A · ร้านแค่ "ไม่มีหมู" = `unknown` + note "มุสลิมเป็นเจ้าของ/ไม่มีหมู ตามแหล่ง" | แหล่งบอกว่ามีหมู/แอลกอฮอล์ | **เรื่องเสี่ยง** → ไม่ขึ้นเป็น yes ในแอปจนกว่าตัวตรวจได้ high + คนตรวจ |
| `vegetarian` | มีเมนูมังสวิรัติ/เจ ≥1 อย่างที่แหล่งระบุชื่อ (ร้านเจทั้งร้าน → subcategory `vegetarian` ด้วย) | แหล่งบอกว่าไม่มี | อย่าอนุมานจาก "มีผัก" |
| `kidFriendly` | แหล่งระบุ: เก้าอี้เด็ก / มุมเด็ก / เมนูเด็ก / ทางเดินรถเข็นเด็ก / กิจกรรมสำหรับเด็ก / ไม่จำกัดอายุและไม่อันตราย (ที่เที่ยว) | จำกัดอายุ / บาร์ / ทางเดินอันตราย | อย่าอนุมานจากรูปที่มีเด็ก |
| `accessible` | แหล่งระบุทางเข้าไม่มีขั้น/ทางลาด **และ** ห้องน้ำรถเข็นเข้าได้ (ถ้ามีแค่ทางเข้า → `unknown` + note "ทางลาดทางเข้า ไม่ทราบเรื่องห้องน้ำ") | มีบันไดเท่านั้น | **เรื่องเสี่ยง** เหมือน halal |

ค่าเริ่มต้นทุกตัว = `unknown` · `unknown` ในแอปแสดงว่า "ไม่ทราบ" ไม่ใช่ซ่อนร้าน

## 6. ฟิลด์ตามหมวด — ขั้นต่ำที่**ควร**หา (ตัวตรวจเตือน ไม่แดง)
| หมวด | ควรมี |
|---|---|
| eat / cafe | status · hours · price · filters ทั้ง 4 (unknown ได้) · extra.mustOrder · extra.reservation |
| see / kids | status · hours · price.entry · extra.visitMinutes · filters.kidFriendly · filters.accessible |
| shop | status · hours (ตลาดนัด: วันที่เปิด) · price.level |
| stay | status · externalIds.agodaHid (ถ้ามี) · geo · price.level — (รีวิวโรงแรมเดิมมีข้อมูลส่วนใหญ่แล้ว ingest ดึงให้) |

## 7. ความเชื่อมระหว่างหน้า "จัดอันดับ" กับหน้า "เจาะลึก"

- การ์ดในหน้า top-10 (`restaurant` block ใน `articles/top10-*.json`) **เพิ่ม `placeId`** ชี้ไปที่ `place.id` ของหน้าเจาะลึก — ฟิลด์เดียว ไม่ต้องย้ายข้อมูล
- ข้อมูลข้อเท็จจริงอยู่ที่**หน้าเจาะลึกที่เดียว** · การ์ดในลิสต์ที่ยังเขียน `hours`/`halal`/`veg` เดิมไว้ ไม่ต้องลบ แต่**ถ้าขัดกัน หน้าเจาะลึกชนะ** (ตัวตรวจจะฟ้องให้แก้การ์ด)
- อันดับ (rank) เป็นของลิสต์ ไม่ใช่ของ place → D1 เก็บใน `list_items` (ดู `db/schema/0001_init.sql`)

## 8. ข้อมูลเดิม (legacy) ingest อย่างไร — สาย 1 ไม่ต้องทำย้อนหลัง
| ของเดิม | เข้า D1 เป็น |
|---|---|
| `restaurant` block: `hours` (string) · `halal`/`veg` (boolean) · `priceRange` (string) · `lat/lng` | fact ที่ `confidence = "unknown"` + `method = "legacy-unsourced"` → **เก็บไว้แต่ไม่แสดง badge และไม่ใช้เป็นตัวกรอง** จนกว่าจะมีแหล่ง · `halal:true` เดิม **ไม่**กลายเป็น `yes` |
| รีวิวโรงแรม `lat/lng` + `_internal/hotel-coords.json` (`precision`,`via`,`osm`) | geo fact · `poi` เท่านั้นที่เป็นพิน |
| `pin-fixes.json` / `pin-keeps.json` | ประวัติการตรวจพิกัด (`fact_events`) — ไม่หาย |
| ฟีด Agoda `hid` | `externalIds.agodaHid` + แหล่ง tier C "จองได้ = ยังเปิด" |
| `entry-rules.json` | ตาราง `country_rules` (ไฟล์เดิมยังเป็นต้นฉบับ + gate เดิมยังทำงาน) |

## 9. บันทึกการตกลง
| วันที่ | ใคร | เรื่อง |
|---|---|---|
| 2026-12-03 | s2-data | ร่าง v1 ส่ง s1-content พร้อมคำถาม 4 ข้อ (collection ไหน · ฟิลด์ที่ขาด · การ์ด→placeId · ฟิลด์ที่หาได้จริงในน่าน) |

**การเปลี่ยนสเปกหลังตกลง:** เพิ่มฟิลด์ใหม่แบบ optional = แจ้งในตารางนี้แล้วเพิ่มได้เลย (`schema` ยังเป็น `place/1`) · เปลี่ยนความหมาย/ลบ/บังคับฟิลด์ = `place/2` + สคริปต์แปลงของเดิม

## 10. สิ่งที่สาย 2 จะส่งให้ (เพื่อให้สเปกนี้บังคับได้จริง)
1. `db/scripts/check-place.mjs` — ตรวจบล็อก `place` ทุกไฟล์: ฟิลด์จำเป็น · ค่าในคำศัพท์ · `src` ชี้แหล่งที่มีจริง · quote ≤25 คำ · วันที่ไม่อยู่ในอนาคต · geo `poi` เท่านั้น + ผ่านกฎ check-coords · คำนวณ `confidence` ตามกฎ (deterministic) · พิสูจน์ว่าแดงจริงด้วยตัวอย่างผิดก่อนใช้ (VERIFICATION-POLICY §6.4)
2. zod schema ของบล็อก `place` เพื่อเพิ่มใน `astro/src/lib/schemas.mjs` (แบบ `.optional()` — ต้อง claim + แจ้งห้องควบคุมก่อน เพราะเป็นไฟล์ที่ build gate ใช้)
3. ตัวอย่างไฟล์จริง 1 หน้า (น่าน) หลังสาย 1 ส่งหน้าแรก — ใช้เป็น fixture ของตัวตรวจ
