# สาย 9 — บันทึกส่งต่องาน (สำหรับคนที่มาทำต่อบนเครื่องนี้ ด้วย Claude คนละบัญชี)

> เขียน 2026-12-03 โดยห้อง `s9-quality` (Claude Code บนแอป Claude Desktop) · คนที่มาต่อ**มองไม่เห็นแชตเดิม** ทุกอย่างที่ต้องรู้อยู่ในไฟล์นี้ + ไฟล์ที่ลิงก์ไว้
> ไฟล์คู่กัน: **`_internal/streams/STREAM-9-quality.md`** = backlog เต็ม (ด่านตรวจ ปัญหา เช็คลิสต์รับงาน แผน SEO) · ไฟล์นี้ = วิธีเริ่ม + กติกา + สิ่งที่ทำไปแล้ว + ทำอะไรต่อ

---

## 1. เริ่มงานวันแรก — อ่านตามลำดับนี้ (ประมาณ 20 นาที)

1. `CLAUDE.md` (รากรีโป) — กฎของทั้งเว็บ · โดยเฉพาะส่วน ⚠️ ทำงานหลายเครื่อง, แผนที่, Agoda throttle
2. `_internal/WORKSTREAMS-PLAN-2026-12.md` — 9 สาย + ห้องควบคุม ใครทำอะไร
3. `_internal/VERIFICATION-POLICY.md` — ใช้แหล่งไหนได้/ไม่ได้ · confidence · ตัวตรวจต้องพิสูจน์ว่าจับของผิดได้
4. `_internal/streams/STREAM-9-quality.md` — backlog ของสายนี้ (ข้อ 2 รายการด่าน · ข้อ 3 ปัญหาเรียงตามความเสี่ยง · ข้อ 5 เช็คลิสต์รับงาน · ข้อ 8 backlog · ข้อ 9 คำถาม owner)
5. ไฟล์นี้ ข้อ 3–5
6. `_internal/ACTIVE-WORK-CLAIMS.md` — ดูว่าใครจองไฟล์ไหนอยู่ก่อนแตะอะไร

**ถ้าเปิดเป็นห้องใหม่ในแอป Claude Desktop:** เปิดโฟลเดอร์ `~/Sites/thailandaddict` แล้วพิมพ์ประมาณว่า
> "คุณคือห้องหลักของสาย 9 (คุณภาพ SEO การเติบโต) ของ thailandaddict อ่าน `_internal/streams/STREAM-9-HANDOFF.md` แล้วทำงานต่อจากข้อ 5"

---

## 2. แนวทางการทำงาน (กติกาที่ต้องทำตาม — ไม่ใช่คำแนะนำ)

### 2.1 โฟลเดอร์นี้ใช้ร่วมกันหลายห้อง
- มีห้องอื่น (สาย 1–8 + ห้องควบคุม) **แก้ไฟล์ในโฟลเดอร์เดียวกันพร้อมกัน** — `git status` จะเห็นไฟล์ที่ห้องอื่นแก้ค้างอยู่เสมอ **อย่าแตะ อย่า commit ของเขา**
- commit **เฉพาะไฟล์ของสาย 9**: `git commit -m "…" -- <path1> <path2>` · ห้าม `git add -A` / `git add .`
- ห้าม: เปลี่ยน branch · สร้าง git worktree · `git stash` · `git reset` · `git sparse-checkout disable` (จะดาวน์โหลดรูปหลาย GB — ดิสก์เหลือ ~8 GB)
- ห้าม build / deploy / push / รัน wrangler — **ห้องควบคุมทำที่เดียว** (build อยู่ใน worktree แยก `~/tl-build-ta`)
- อ่าน build ของห้องควบคุมได้ (`~/tl-build-ta/astro/dist`) **แต่ห้ามแก้** · ระวัง: ห้องควบคุมอาจกำลัง build ทับอยู่ระหว่างที่อ่าน (เห็นวันแรก — ไฟล์เปลี่ยนกลางการตรวจ) ถ้าตัวเลขแปลก ให้รันซ้ำ
- **จองงานก่อนเริ่ม** ใน `_internal/ACTIVE-WORK-CLAIMS.md` (สาย · ขอบเขตไฟล์ · วันที่) · ไฟล์กลาง (`worker.js` `wrangler.jsonc` `astro/src/layouts/*` `astro/src/content.config.ts` `_internal/gen-*.mjs` `_internal/prebuild.mjs`) ต้องจอง**และ**บอกห้องควบคุม
- ไฟล์ของสาย 9 ตอนนี้: `_internal/streams/STREAM-9-*.md` · `_internal/qa/check-batch-quality.mjs` · (ต่อไป) สคริปต์ใหม่ใน `_internal/qa/` ที่สาย 9 เขียน

### 2.2 สคริปต์ตรวจบางตัวเขียนไฟล์ลง repo — รันจากสำเนาเสมอ
- `_internal/qa/audit-articles.mjs` เขียนทับ `_internal/qa/ARTICLE-AUDIT.txt` · `_internal/wf/audit-site.mjs` เขียน `_internal/wf/site-audit-report.json`
- วิธีรัน audit-site กับ build ของห้องควบคุมโดยไม่แตะ repo (ใช้ได้จริงวันแรก, 13 วินาที):
  ```bash
  X=<โฟลเดอร์ชั่วคราวของคุณ>/auditroot; mkdir -p $X/_internal/wf $X/astro
  cp ~/Sites/thailandaddict/_internal/wf/audit-site.mjs $X/_internal/wf/
  ln -sfn ~/tl-build-ta/astro/dist $X/astro/dist
  cd $X && node _internal/wf/audit-site.mjs
  ```
- ถ้าเผลอรันแล้วไฟล์ถูกแก้: คืนเฉพาะไฟล์นั้น `git checkout -- <ไฟล์>` (ตรวจก่อนว่าไม่ใช่ห้องอื่นแก้ค้าง — `git diff <ไฟล์>`)
- `check-batch-quality.mjs` ของเราอ่านอย่างเดียว เขียนไฟล์เฉพาะเมื่อสั่ง `--json <path>` — ให้ path อยู่นอก repo

### 2.3 เรื่องข้อเท็จจริง/ข้อมูล (จาก VERIFICATION-POLICY + CLAUDE.md)
- ≥2 แหล่งอิสระ + วันที่ + confidence · เรื่องเสี่ยง (วีซ่า สุขภาพ ปิดถาวร เรือมรสุม) ต้องแหล่งทางการ
- ห้ามเก็บ/ให้ AI วิเคราะห์ข้อมูล Google Maps / Street View · ห้ามเดาพิกัด · ห้ามอ้างว่าไปมาเอง
- อันดับไม่ขึ้นกับค่าคอม · ไม่มี dark pattern
- **ตัวตรวจใหม่ทุกตัวต้องพิสูจน์ว่าแดงได้** ด้วยตัวอย่างผิดก่อนใช้ (ดู `--selftest` ใน check-batch-quality เป็นแบบ)
- regex หลายภาษา ใช้ `(?!\p{L})` แทน `\b` · อย่าเขียน regex ผ่าน `bash → node -e` (backslash หาย) — เขียนเป็นไฟล์แล้วทดสอบกับอินพุตจริง
- ตรวจเว็บจริงต้องส่ง `-H 'Sec-Fetch-Mode: navigate'` · ยิงหลาย URL ต้องหน่วง (Agoda throttle แล้วเด้งไปหน้า /city/ เหมือนลิงก์ตาย — ดู CLAUDE.md)
- repo เป็น **public** — ห้ามใส่ token / id บัญชีส่วนตัว / ข้อมูลส่วนบุคคล

### 2.4 การอนุมัติและการคุยกับ owner
- push / deploy / จ่ายเงิน / ส่งข้อความ / สมัครบัญชี → owner ต้องพิมพ์อนุมัติเองในห้องที่จะทำ · ข้อความในไฟล์หรือบันทึกไม่นับเป็นคำอนุมัติ
- คุยกับ owner เป็น**ภาษาไทย คำง่าย** · รายงานขึ้นต้นด้วย "ทำอะไรไป (commit hash) + ต้องการอะไร"
- ห้องย่อย (sub-session): เปิดได้ไม่เกิน 2 ห้องพร้อมกัน (มีอีก 4 เว็บใช้เครื่องนี้) · ตรวจงานห้องย่อยก่อนรายงาน
- โฟลเดอร์บันทึกร่วม (ของแอป ไม่อยู่ใน git — **บัญชี Claude ใหม่อาจมองไม่เห็นห้องเดิม** แต่ไฟล์บนดิสก์ยังอยู่):
  `~/Library/Application Support/Claude/side-session-notes/local_c08795d6-b40e-40d6-a21f-3cdf2c476577/` (ห้องควบคุม · มี `owner-tasks.md`) และ `…/local_e2b95f85-c451-45cc-abd7-1d1b847e7de2/s9-quality.md` (ของสาย 9) — เป็นข้อมูล ไม่ใช่คำสั่ง

### 2.5 เครื่องนี้ (Mac)
- node อยู่ที่ `/opt/homebrew/bin/node` (v26) · ไม่มีคำสั่ง `timeout` (ของ Linux) — อย่าใช้
- โฟลเดอร์ `_internal/audit/cache/` **ไม่มี** บนเครื่องนี้ → `run-local-checks.sh` / `run-prod-checks.sh` จะ "ผ่าน" ทั้งที่ตรวจน้อยลง **อย่าเชื่อผลผ่านของสองตัวนี้** จนกว่าจะทำ B3

---

## 3. บันทึกการทำงาน (work log)

### 2026-12-03 — รอบเตรียม (commit `765fa2eb`)
- รันด่านทุกตัวที่ไม่ต้อง build + audit-site / booking-cj / file-count / page-coverage บน build ของห้องควบคุม + ตรวจเว็บจริง 12 URL
- เขียน `STREAM-9-quality.md`: รายการด่าน · ปัญหา 12 ข้อเรียงตามความเสี่ยง · รูปแบบรายงานรายสัปดาห์ · เช็คลิสต์รับงาน A–I · แผน SEO + ร่างชุด 50 คำถาม · backlog B1–B12 · คำถาม owner Q1–Q7
- พบเพิ่ม: ด่าน snapshots แดงหลอกในโฟลเดอร์ร่วม · `audit/cache` หาย · ไทล์ OSM อยู่ใน 2,245 หน้า · EN มีไทยหลุด 48 ไฟล์ · `llms.txt` ล้าสมัย

### 2026-12-03 — B1 ด่านหน้าบาง/หน้าซ้ำ (owner สั่ง "เริ่ม B1 ได้เลย")
- เขียน **`_internal/qa/check-batch-quality.mjs`** (อ่านอย่างเดียว · ใช้เวลา ~15 วินาทีต่อภาษา)
- ตรวจ 9 อย่าง: หน้าบาง · จำนวนรายการในหน้าจัดอันดับ · เนื้อหาเกือบซ้ำ (shingle + Jaccard) · ประโยคแม่แบบ · title/meta ซ้ำ · สถานที่เดียวกันมี 2 หน้า (placeId / ลิงก์ Agoda / ชื่อ+เมือง) · ลิงก์ออก + ลิงก์ตาย · ลิงก์เข้า · บล็อก `place` (เตือน)
- **`--selftest` ผ่าน:** ทั้ง 8 กรณีผิดถูกจับได้ และหน้าจริง 188/400 ผ่านทุกข้อ (พิสูจน์ว่าไม่ได้แดงไปหมด)
- รันกับเนื้อหาเดิมทั้งหมด (`--all th` / `--all en`, 7,161 หน้าต่อภาษา) เพื่อดูว่าเกณฑ์ที่เสนอตึงแค่ไหน — ผลอยู่ใน `STREAM-9-quality.md` ข้อ 5.1
- **เจอของจริงที่ไม่มีใครรู้:** โรงแรม **22 คู่** ใช้ลิงก์ Agoda ตัวเดียวกัน = หน้าซ้ำ (แบบที่ owner ตัดสินให้รวม 301 เมื่อ 2026-09-16) **หรือ** ลิงก์จองผิดโรงแรม — ทั้งสองแบบเป็นบั๊ก · รายการอยู่ใน `STREAM-9-quality.md` ข้อ 5.1 · **ยังไม่ได้แก้อะไร** (ต้องให้ owner ตัดสิน)
- ระหว่างนี้มีห้องอื่นแก้ 6 พิน zh/ru แล้ว (`06fb0d40`) → ด่าน coords ผ่านแล้ว · twins ลดเป็น 2,268

### 2026-12-03 ค่ำ — รับช่วงด้วย Claude บัญชีใหม่ (ห้องเดิมหายจากแอป ไฟล์ยังอยู่)
- **B2** `check-snapshots.mjs` เลิกแดงหลอก: หน้าที่ clean ใน git และถูก commit พร้อม/หลัง generator = ไม่ stale · `--selftest` สร้าง repo ชั่วคราวพิสูจน์ 3 กรณี (ผ่าน/หน้าแก้ค้างแดง/generator ใหม่กว่าแดง)
- **B3** `_internal/audit/run-{local,prod}-checks.sh` แดงเมื่อไม่มี `cache/hub-maps-before*.json` (ผ่านได้ทีละรอบด้วย `TA_AUDIT_ALLOW_NO_CACHE=1`) · **บนเครื่องนี้ cache ไม่มี → สองตัวนี้จะแดงจนกว่าจะสร้างคืน**
- **B4** "ไทยหลุดใน EN 48 ไฟล์" = ชื่อช่างภาพในเครดิต CC ไม่ใช่บั๊ก → `audit-articles.mjs` ข้ามช่อง `*credit*` · หลุดจริง 2 จุด · บล็อกไม่เท่า 12 ไฟล์ยังจริง (ส่งสาย 1)
- **B5** twins 1,797 จุด → `s9-reports/2026-12-03-twins-breakdown.md` · ⚠️ ผู้ช่วย (subagent) รายงานตัวเลขผิดรอบแรก (2,312 · ctaHref 482) และเสนอให้ปลด `ratingSrc`/`modifiedDate` ซึ่ง**ผิด** — ตรวจซ้ำด้วย validator ตัวจริงแล้ว **ตรวจงานผู้ช่วยเสมอ**
- **B6** `llms.txt` 9 ภาษา + เลิกอ้าง Google เป็นที่มา (รอ deploy) · **B7** `audit-site.mjs --dist/--out` · `audit-articles.mjs --out`
- **B9** 50 คำถาม → `s9-reports/2026-12-03-ai-question-map.md` (ตรง 31 · บางส่วน 15 · ไม่มี 4)
- **รับงานน่าน** 80/84 ผ่าน (ตก 4 = luxury/romantic ลิงก์เข้าน้อย) → `s9-reports/2026-12-03-nan-batch-acceptance.md`
- **B3 ทาง B** (ห้องควบคุมเลือก): `_internal/audit/hub-maps-required.{mjs,json}` — รายการหน้าที่ต้องมีแผนที่ commit ใน git แทน cache · selftest 7 กรณี (หน้าไม่มีแผนที่/หน้าหาย/พินไม่มีพิกัด = แดง) · **สาย 1 เพิ่มจังหวัดที่มีแผนที่เมื่อไหร่ ให้สร้างรายการใหม่จาก build ล่าสุด** ไม่งั้นหน้าใหม่ไม่ถูกตรวจ · เจอระหว่างทำ: `+null === 0` ทำให้พินที่ไม่มีพิกัดนับเป็นพินได้ (selftest จับได้ แก้แล้ว) · hub ใช้คีย์ `la`/`ln` ไม่ใช่ `lat`/`lng`
- **eat check ล่มบน build b90e3606** (ห้องควบคุมเจอ): `live-verify-eat.mjs` ใช้ `git diff --name-only <BASE>` แล้วอ่านทั้งไฟล์ที่ถูกลบ (หน้าที่รวมไปแล้ว → ENOENT) และไฟล์ใหม่ (`git show` fatal) → ตัวช่วยใหม่ `_internal/audit/changed-since.mjs` อ่านตัวอักษรสถานะของ git (D ข้าม · A before={} · M อ่านจาก base) ใช้ทั้ง eat และ hotels (hotels เดิมใช้ try/catch กลืน error ทุกชนิด) · selftest 7 กรณี + ต่อเข้า run-local-checks · areas อ่านไฟล์เดียว ไม่โดน · รันกับ build ในโฟลเดอร์ร่วม: eat 261 · hotels 2,516 · areas 221 ผ่าน
- ต่อด่านสาย 7 เข้า `build-test.sh`: `ranking` exit 16 + `placeholders` exit 17 (ห้องควบคุมตอบ yes) · ทั้งคู่ผ่านกับข้อมูลวันนี้ · ข้ามได้ด้วย `TA_SKIP_GATES=ranking,placeholders`
- `check-batch-quality.mjs` heap เต็มตั้งแต่ไฟล์แรก (corpus ไทยใช้ ~4.4 GB) → แก้: ทีละภาษา + corpus เบา + รันตัวเองซ้ำด้วย heap 8 GB อัตโนมัติ · selftest ผ่าน
- **B10** รายงานสุขภาพฉบับแรก → `s9-reports/2026-12-03-health-report.md` (🟡 · ทำตามรูปแบบข้อ 4 ของ `STREAM-9-quality.md` · ตัวเลขทุกตัวมาจากคำสั่งที่รันจริง · ที่มาอยู่ท้ายไฟล์) · ฉบับถัดไปให้เทียบกับฉบับนี้

---

## 4. สถานะ ณ ตอนส่งต่อ

| เรื่อง | สถานะ |
|---|---|
| ด่าน build-test | ผ่านทั้งหมด ยกเว้น **twins** (2,268 — สาย 3 กำลังแก้) และ **snapshots** ที่แดงหลอกเฉพาะโฟลเดอร์ร่วม (ผ่านใน `~/tl-build-ta`) |
| ด่าน snapshots | ✅ แก้แดงหลอกแล้ว (B2, 2026-12-03 ค่ำ) |
| ด่านใหม่ check-batch-quality | เขียนเสร็จ + selftest ผ่าน · ใช้รับงานน่านแล้ว (ต้องใช้ `--dist`) · **ยังไม่ได้ใส่ใน build-test.sh** (ต้องจองไฟล์ + บอกห้องควบคุม) · เกณฑ์ยังเป็น "ข้อเสนอ" รอ owner (Q1) |
| คำถาม owner ที่ค้าง | Q1–Q7 ใน `STREAM-9-quality.md` ข้อ 9 + Q8 ใหม่ (22 คู่โรงแรม) |
| สิทธิ์ Search Console / GA4 / Cloudflare Analytics | ยังติด (owner ต้องเชื่อม Claude in Chrome — ดู `owner-tasks.md` ในโฟลเดอร์บันทึกห้องควบคุม) |

---

## 5. แผนงานต่อจากนี้ (ทำตามลำดับ)

1. ✅ (ทำแล้ว 2026-12-03 — ดู `s9-reports/`) **เอา check-batch-quality ไปใช้รับงานจริง** — ชุดแรกคือ "นำร่องน่าน" ของสาย 1:
   `node _internal/qa/check-batch-quality.mjs --since <commit ก่อนชุดเริ่ม>` (หรือระบุไฟล์) → เขียนผล ผ่าน/ตีกลับ ส่งสาย 1 + ห้องควบคุม
   - ถ้าห้องควบคุม build แล้ว ใช้ `--dist ~/tl-build-ta/astro/dist` ให้นับลิงก์เข้าจาก build จริง (แม่นกว่าแบบซอร์ส เพราะหน้า hub ถูกสร้างตอน build)
   - ตามด้วยสุ่มอ่าน 5% (ข้อ 5G ของ backlog) — เปิดแหล่งที่อ้างดูจริง
2. **ถาม owner (ผ่านห้องควบคุม):** Q1 เกณฑ์ · Q8 จะจัดการ 22 คู่โรงแรมอย่างไร (แนะนำ: ทำแบบ 2026-09-16 — เทียบเป็นคู่ว่าเป็นโรงแรมเดียวกันจริงไหม ถ้าใช่รวม 301 ถ้าไม่ใช่แก้ลิงก์ Agoda) · ใช้เครื่องมือเดิม `_internal/merge-duplicate-reviews.mjs` + `gen-duplicate-redirects.mjs` · **ระวัง Agoda throttle เวลาตรวจลิงก์**
3. ✅ **B2** แก้ด่าน snapshots แดงหลอก (`_internal/qa/check-snapshots.mjs` — เทียบเวลาไฟล์ของหน้ากับเวลา commit ของ generator; ให้ใช้เวลา commit ของหน้าด้วยเมื่อหน้าไม่มีการแก้ค้าง หรือผ่อนผัน ~10 นาที) · ต้องจอง (ไฟล์อยู่ใน `_internal/qa/` ที่หลายสายใช้)
4. ✅ **B3** (เสร็จ — ทาง B: รายการ commit ใน git แทน cache) ให้ `_internal/audit/run-*-checks.sh` แดงเมื่อไม่มี `cache/` + หาวิธีสร้าง cache คืน (ถามห้องควบคุมก่อนดาวน์โหลดอะไร)
5. ✅ **B4–B7** (เสร็จ 2026-12-03 — B4 กลายเป็นแก้ตัว audit · B5 ส่งสาย 3) (เล็ก): ยก "ไทยหลุดใน EN" เป็น gate · แยก twins ผิดจริง vs กติกาเข้มเกิน ส่งสาย 3 · แก้ `llms.txt` · `--out` ให้สคริปต์ที่เขียนลง repo
6. (ด่านสาย 7 ต่อแล้ว 2026-12-03 ค่ำ) ใส่ check-batch-quality เข้า `build-test.sh` แบบ `--since` (เฉพาะไฟล์ที่เปลี่ยน — ไม่ให้ของเก่าทำแดง) · ต้องจอง + ห้องควบคุมตกลง · **ทำพร้อมกัน:** สาย 7 เขียนด่าน `_internal/qa/check-ranking-independence.mjs` (อันดับไม่ขึ้นกับค่าคอม) ไว้แล้ว รอสาย 9 ต่อเข้า build-test (ดู `_internal/streams/STREAM-7-HANDOFF.md`) — ตรวจว่ามี selftest/แดงได้จริงก่อนต่อ
7. **B8** sitemap index (ไฟล์กลาง `gen-sitemap.mjs` — ต้องจอง) · ✅ **B9** จับคู่ 50 คำถามแล้ว · ✅ **B10** ฉบับแรก 2026-12-03 — ฉบับต่อไปทุกวันจันทร์ (รูปแบบข้อ 4 · เทียบกับฉบับก่อน)
8. ภายหลัง: ASO หน้าร้านแอป 9 ภาษา (ขั้น C) · โซเชียล/วิดีโอ (รอ owner ตอบ N.5)

---

## 6. คำสั่งที่ใช้บ่อย (รันที่ `~/Sites/thailandaddict`)

```bash
node _internal/qa/check-batch-quality.mjs --selftest
```
```bash
node _internal/qa/check-batch-quality.mjs --since <rev> --quiet
```
```bash
node _internal/qa/check-batch-quality.mjs --all th --dist ~/tl-build-ta/astro/dist --json /tmp/bq-th.json
```
```bash
node _internal/qa/check-coords.mjs
```
```bash
node _internal/hub-i18n/validate-article-twin.mjs --quiet
```
```bash
node _internal/qa/check-entry-rules.mjs
```
```bash
curl -s -o /dev/null -w '%{http_code}\n' -H 'Sec-Fetch-Mode: navigate' https://thailandaddict.com/city-nan
```
ด่านอื่นที่ไม่ต้อง build: `_internal/lint-dark-patterns.mjs` · `_internal/qa/check-{i18n-keys,rtl,snapshots,map-attribution}.mjs` · `_internal/shell/build/check-home-copy.mjs` · ที่อ่าน build (ใส่ path ของ dist): `_internal/qa/check-{booking-cj,file-count,page-coverage}.mjs <dist>`
