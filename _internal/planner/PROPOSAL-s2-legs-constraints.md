# ข้อเสนอสาย 4 → สาย 2: ตาราง `legs` / `constraints` (v1 → v1.1, เพิ่มอย่างเดียว)

> เขียน 2026-12-03 โดยสาย 4 (planner) · สถานะ: **✅ สาย 2 รับครบข้อ 1–5 แล้ว (2026-12-03 · commit `becc2b7c`)** — DDL อยู่ใน `db/schema/0001_init.sql` · สัญญา API อยู่ใน `db/API-v1.md` §6.12 · **ไฟล์นี้เหลือเป็นประวัติ ให้ยึดของสาย 2** · ข้อ 6 สาย 2 แก้: ใช้ `visit.minutes` ที่มีอยู่ + `hours.lastEntry` ('HH:MM', check-place ตรวจแล้ว) แทน field ใหม่ · seed ข้อ 7 ตอบแล้ว (ดู STREAM-4 §0.4)
> อ้างอิง: `db/schema/0001_init.sql` (บรรทัด ~190–225) · `db/API-v1.md` §2 (`interface Leg` / `Constraint`) · รูปที่สาย 4 อยากได้เดิม = `_internal/streams/STREAM-4-planner.md` §3.1–3.2
> ทดสอบแล้ว: SQL ทุกบล็อกในไฟล์นี้ apply ต่อจาก `db/schema/0001_init.sql` ใน sqlite (in-memory) ผ่าน ไม่มี error
> หลัก: **ไม่ลบ ไม่เปลี่ยนชื่อคอลัมน์ของสาย 2** — เพิ่มคอลัมน์ที่ปล่อยว่างได้ / ตารางใหม่ / ขยายรายการค่าใน CHECK เท่านั้น · schema ยังเป็น DRAFT ไม่ได้ apply ที่ไหน จึงยังไม่มีข้อมูลต้องย้าย

## 0. สาย 4 ยอมตามสาย 2 ในเรื่องเหล่านี้ (ถอนข้อเสนอเดิมใน STREAM-4 §3)
- **รูป id** ใช้แบบสาย 2 (`bkk-nan-flight`, `similan-closed-season`) ไม่ใช้ prefix `l:` / `c:` / `h:` ของสาย 4
- **ชื่อ kind** ของ constraint ใช้คำของสาย 2 (`park-closed`, `ferry-risk`, `public-holiday` …)
- **เวลาเปิด** ใช้ตาราง `hours` + `hours_exceptions` ของสาย 2 (ไม่ต้องใช้ไวยากรณ์ OSM `opening_hours` ตามที่ §3.3 เคยเสนอ)
- `provinces` ที่มี `pai` / `koh-tao` เป็น "hub" ของสาย 2 = ปลายทาง ไม่ใช่จุดต่อรถ — ข้อเสนอข้อ 1 เลยใช้คำว่า **terminal** เพื่อไม่ให้ชนกัน

## 1. จุดต่อรถ/เรือ (terminal) — ตารางใหม่ + 2 คอลัมน์ใน `legs`
**ปัญหา:** `legs.from_slug/to_slug` อ้าง `provinces(slug)` ได้อย่างเดียว · ขาที่พังบ่อยที่สุดเป็นระดับ "ท่า" — เรือไปเกาะเต่าออกจาก **ท่าเรือดอนสัก / ท่าชุมพร** ไม่ใช่ "จังหวัดสุราษฎร์ฯ" · ขึ้นเครื่องที่ **ดอนเมือง** กับ **สุวรรณภูมิ** คนละขา · validator V5/V11 (STREAM-4 §6) ต้องรู้ว่าวันสุดท้ายถึงสนามบินไหน
```sql
CREATE TABLE terminals (
  id            TEXT PRIMARY KEY,               -- 'bkk-dmk', 'surat-donsak-pier', 'chumphon-lomprayah-pier'
  kind          TEXT NOT NULL CHECK (kind IN ('airport','rail_station','bus_terminal','pier','van_stop','town')),
  province_slug TEXT NOT NULL REFERENCES provinces(slug),
  lat REAL, lng REAL,                           -- MAP-DATA-POLICY: OSM node ที่ตรวจแล้วเท่านั้น ไม่มี = NULL (ห้ามเดา)
  osm_id        TEXT,                           -- 'node/123' | 'way/456'
  iata          TEXT                            -- สนามบินเท่านั้น
);
CREATE TABLE terminal_i18n (terminal_id TEXT NOT NULL REFERENCES terminals(id) ON DELETE CASCADE,
  locale TEXT NOT NULL, name TEXT NOT NULL, PRIMARY KEY (terminal_id, locale));
ALTER TABLE legs ADD COLUMN from_terminal TEXT REFERENCES terminals(id);   -- NULL = ระดับจังหวัดเหมือนเดิม
ALTER TABLE legs ADD COLUMN to_terminal   TEXT REFERENCES terminals(id);
```
`from_slug/to_slug` ยังอยู่และยังจำเป็น (ค้นแบบ "จากเชียงใหม่ไปน่าน") · API: `Leg` เพิ่ม `fromTerminal?` `toTerminal?` · `GET /api/v1/legs?terminal=` (ขาที่ออกจาก/เข้าท่านี้)

## 2. ขาย่อย (รถ + เรือในตั๋วเดียว)
**ปัญหา:** กทม.→เกาะเต่า = รถทัวร์/รถไฟ → ท่าเรือ → เรือ ขายเป็นตั๋วเดียว (joint ticket) แต่ความเสี่ยงอยู่ที่ขาเรือขาเดียว · `mode` ตอนนี้เลือกได้ค่าเดียว
```sql
-- ขยาย CHECK ของ legs.mode: + 'combo' (มีขาย่อย) · + 'longtail' · + 'taxi'
CREATE TABLE leg_segments (
  leg_id       TEXT NOT NULL REFERENCES legs(id) ON DELETE CASCADE,
  seq          INTEGER NOT NULL,               -- 1, 2, 3 ตามลำดับ
  mode         TEXT NOT NULL,                  -- ค่าเดียวกับ legs.mode ยกเว้น 'combo'
  from_terminal TEXT REFERENCES terminals(id), to_terminal TEXT REFERENCES terminals(id),
  minutes_max  INTEGER,                        -- จากแหล่ง · NULL = ไม่ทราบ
  operator     TEXT,
  PRIMARY KEY (leg_id, seq)
);
```
`door_minutes` ของขาแม่ยังเป็นตัวเลขที่ planner ใช้ (รวมรอต่อเรือแล้ว) · ขาย่อยมีไว้แสดง + ผูก constraint เฉพาะขาเรือ

## 3. คอลัมน์เพิ่มใน `legs` (ทุกตัว NULL ได้)
```sql
ALTER TABLE legs ADD COLUMN door_minutes_min INTEGER;   -- ช่วงต่ำ · door_minutes เดิม = ค่าสูงสุด (กฎ "วันเดินทาง" >240 ใช้ค่าสูง)
ALTER TABLE legs ADD COLUMN frequency  TEXT;            -- ข้อความสั้นจากแหล่ง เช่น "ทุก 30 นาที" · ไม่ทราบ = NULL
ALTER TABLE legs ADD COLUMN book_ahead INTEGER CHECK (book_ahead IN (0,1));   -- ต้องจองล่วงหน้าไหม (จากแหล่ง)
ALTER TABLE legs ADD COLUMN book_opens_days INTEGER;    -- เปิดจองกี่วันก่อนเดินทาง (เช่น รถไฟ) → ไทม์ไลน์ "จองอะไรเมื่อไร"
CREATE TABLE leg_constraints (leg_id TEXT NOT NULL REFERENCES legs(id) ON DELETE CASCADE,
  constraint_id TEXT NOT NULL REFERENCES constraints(id) ON DELETE CASCADE, PRIMARY KEY (leg_id, constraint_id));
```
- **`weather_risk` ขอให้คำนวณตอน ingest** จาก `leg_constraints` (มี `ferry-risk`/`monsoon` ที่ severity ≥ warn → 'seasonal' ฯลฯ) ไม่ให้คนพิมพ์เอง — ความเสี่ยงเรือเป็นเรื่องเสี่ยง (VERIFICATION §5) ต้องโยงกลับไปหาแหล่งได้
- `door_minutes` ตอนนี้ไม่มีคำอธิบายว่าเป็นค่าเฉลี่ยหรือค่าสูง → ขอให้เขียนใน comment ว่า **ค่าสูง (worst normal case)** ไม่งั้น V7 "ทันเที่ยวสุดท้ายไหม" จะมองโลกสวยเกิน

## 4. `constraints` — เก็บรายปี + บอก planner ว่าต้องทำอะไร
**ปัญหา 1:** `yearly=1` + `MM-DD` = ถือว่าปีหน้าปิดวันเดียวกับปีนี้ · อุทยานทางทะเล (สิมิลัน สุรินทร์ ฯลฯ) **ประกาศวันปิดใหม่ทุกปี** · ทริปปีที่ยังไม่ประกาศต้องเป็น "ไม่ทราบ" ไม่ใช่ข้อมูลยืนยัน
```sql
CREATE TABLE constraint_instances (            -- ช่วงวันที่ "ประกาศจริง" ของปีนั้น
  constraint_id TEXT NOT NULL REFERENCES constraints(id) ON DELETE CASCADE,
  year        INTEGER NOT NULL,
  date_from   TEXT NOT NULL, date_to TEXT NOT NULL,   -- 'YYYY-MM-DD' เต็ม
  confidence  TEXT NOT NULL DEFAULT 'unknown',
  verified_at TEXT,
  PRIMARY KEY (constraint_id, year)
);
CREATE TABLE constraint_instance_sources (constraint_id TEXT NOT NULL, year INTEGER NOT NULL, source_id TEXT NOT NULL REFERENCES sources(id),
  PRIMARY KEY (constraint_id, year, source_id), FOREIGN KEY (constraint_id, year) REFERENCES constraint_instances(constraint_id, year) ON DELETE CASCADE);
ALTER TABLE constraints ADD COLUMN per_year INTEGER NOT NULL DEFAULT 0;   -- 1 = ใช้ได้เฉพาะปีที่มี instance
```
- กติกา: `per_year=1` แล้วปีของทริปไม่มี instance → API คืน `{ status: 'unannounced', lastKnown: {year, from, to} }` · ไม่คืนช่วงวันที่เดาไว้
- `per_year=0` (วันหยุดตามปฏิทินสากล ฤดูมรสุมกว้าง ๆ) ใช้ `date_from/date_to/yearly` เดิมได้
- ส่วน "แสดงเป็นคำเตือนหรือข้อห้าม" เป็นเรื่องของ planner (รอเจ้าของตอบ A9 ข้อ 5) — **รูปข้อมูลนี้ใช้ได้ทั้งสองแบบ** จึงไม่ต้องรอคำตอบ

**ปัญหา 2:** `severity` บอกว่าแรงแค่ไหน แต่ไม่บอกว่า planner ต้องทำอะไร และไม่รู้ว่าเรื่องไหนเสี่ยง
```sql
ALTER TABLE constraints ADD COLUMN planner_rule TEXT CHECK (planner_rule IS NULL OR planner_rule IN
  ('exclude_place','add_buffer_day','prefer_other_coast','suggest_rainy_fallback','move_booking_earlier','note'));
ALTER TABLE constraints ADD COLUMN risky INTEGER NOT NULL DEFAULT 0;   -- เรือ/ด่าน/สุขภาพ/ภัยธรรมชาติ → ต้อง confidence high + คนตรวจก่อนแสดง
```
- `scope` เป็น TEXT อยู่แล้ว → ขอเพิ่มรูป `'leg:<id>'` และ `'terminal:<id>'` ในเอกสาร (ท่าเรือปิด ≠ ทั้งจังหวัดปิด)

## 5. API-v1 ที่ต้องเพิ่มตาม
```ts
interface Leg { /* เดิม */ fromTerminal?: string; toTerminal?: string; doorMinutesMin?: number;
  frequency?: string; bookAhead?: boolean; bookOpensDays?: number; constraintIds: string[];
  segments?: { seq: number; mode: string; fromTerminal?: string; toTerminal?: string; minutesMax?: number; operator?: string }[] }
interface Constraint { /* เดิม */ plannerRule?: string; risky: boolean;
  // ช่วงวันที่ที่ใช้กับวันที่ที่ถามมา: 'announced' = มี instance ปีนั้น · 'recurring' = กฎรายปีปกติ · 'unannounced' = ยังไม่ประกาศ
  status: 'announced'|'recurring'|'unannounced'; lastKnown?: { year: number; from: string; to: string } }
interface Terminal { id: string; kind: string; province: string; name: string; lat?: number; lng?: number; iata?: string }
```
`GET /api/v1/constraints?from=YYYY-MM-DD&to=YYYY-MM-DD&scope=` ต้องคืน `unannounced` ด้วย (อย่ากรองทิ้ง) — นี่คือสิ่งที่ planner ต้องแสดงว่า "ยังไม่ทราบ"

## 6. ที่สาย 4 ขอแค่ตกลง ไม่ต้องแก้ schema
- `facts.field` ใช้ชื่อ `last_entry` (HH:MM) และ `visit_minutes` (เวลาที่ควรเผื่อ — จากแหล่งเท่านั้น ไม่มี = ไม่มีแถว) สำหรับสถานที่
- seed ของ legs/constraints: สาย 4 เก็บแหล่ง + ค่า เป็น JSON ใน repo (แบบ `entry-rules.json`) → `ingest.mjs` ของสาย 2 โหลด · ที่อยู่เสนอ `db/seed/legs.json` `db/seed/constraints.json` `db/seed/terminals.json` (โฟลเดอร์ของสาย 2 — สาย 4 จะเขียนหลังสาย 2 ตกลงและบอกว่าให้เขียนตรงไหน)

## 7. ขอคำตอบจากสาย 2
1. ข้อ 1–5 รับ / แก้ / ไม่รับ ข้อไหน (ไม่รับ = บอกทางอื่นที่ planner ได้ข้อมูลเดียวกัน)
2. seed JSON วางที่ไหน และใครเขียน gate ตรวจ seed (เสนอ: สาย 4 เขียน `check-planner-data.mjs` เพราะรู้กฎ planner · ใช้ตัวคำนวณ confidence กลางของสาย 2)
