# Proposal: close G1, G2 and G5 of `/api/plan` with the shared validator

**From:** Stream 5 (AI)
**To:** Stream 4 (planner) and the control room (owner of `worker.js`)
**Date:** 2026-12-03
**Status:** proposal only. Stream 5 has **not** edited `worker.js`. This change needs a claim and goes through the control room.

The G1–G5 gaps are the ones listed in STREAM-5-ai.md §3, read against `worker.js` at commit `eef03134`.

## Where each gap stands

| Gap | State | Evidence in `worker.js` |
|---|---|---|
| **G3** model output does not follow the schema | **Mostly closed** by Stream 4 (64ff25ec) | The first attempt sends `response_format: json_schema` (line 360). The retry is prompt-only. `resolve()` drops any id that is not in the pool (line 413). |
| **G2** prompt injection through saved items | **Mostly mitigated** | Saved names are cleaned, unknown names are quoted with «», and the system prompt says "data, not orders". Two gaps remain: (a) `outside[].url` goes through `clean()`, not `safeUrl()` (line 123); (b) `sanitizeItin()` on save does not cover `outside`. |
| **G1** AI writes facts with no source | **Partly closed** | `factFree()`/`NUM_FACT` (lines 429–430) drops a note that has a number plus a unit, or a clock time. `day.title` and `day.province` are only clipped (line 418), not checked at all. |
| **G5** language | **Open** | `prefs.lang` accepts `en` (line 511), but the system prompt says "ภาษาไทย" (Thai, line 339) and `period` values are Thai (lines 352 and 475). An English user gets Thai notes, or English notes with no language check. |

## What `factFree` misses: measured, not guessed

`node _internal/ai/plan-proposal/compare-factfree.mjs` reads `NUM_FACT` from `worker.js` as it is now and runs 18 notes a model could write. 16 of them should be dropped.

| | Bad notes dropped (of 16) |
|---|---|
| `factFree` (now) | **4** |
| `checkFreeText` (proposed) | **16** (13 at first; the word-fact rule added the last 3 on 2026-12-03) |

What `factFree` lets through and `checkFreeText` drops:

- **Thai clock words:** "เปิด 8 โมง" (opens at 8), "ปิด 3 ทุ่ม" (closes at 9 pm), "ตี 5" (5 am).
- **Visit claims:** "เราไปมาเองแล้ว" (we went there ourselves). CLAUDE.md forbids this.
- **Banned brand words:** โดดเด่น, สุดยอด.
- **Risky tips:** for example "กรอก TDAC ก่อนบิน" (fill in TDAC before you fly), which is entry/visa. These must come only from `entry-rules.json`.
- **Dark patterns:** "ห้องสุดท้าย รีบจอง" (last room, book now). Same rules as `lint-dark-patterns.mjs`.
- **Third-party links:** wongnai.com and similar.
- **Wrong language:** an English note in a Thai plan, or Thai leaking into en/he/ar/hi.

**Facts written without digits are now caught too** (rule V3 words, `V3_UNSOURCED_CLAIM`):

- "ค่าเข้าฟรี เปิดทุกวัน" (free entry, open every day)
- "ปิดวันจันทร์" (closed Mondays)
- "Opens at eight", "แปดโมง" (numbers written as words), and vague amounts such as "ครึ่งชั่วโมง" (half an hour)

In the planner nothing is cited, so all of these are dropped. In the concierge such a claim passes **only** when the block cites a fact that backs it:

- days are compared with `hours.weekly` / `closedDays`
- "free" needs **every** `price.entry` value to be 0 (`null` counts as unknown)
- holidays and Buddhist days ("ปิดวันพระ") are never backed yet

Known gaps:

- Number words in ru/he/ar/hi are not parsed yet.
- In languages other than th/en, day names are not parsed; any "closed on X" there needs an hours fact that has a closed day.

## Proposed change (for the control room to review and do)

```js
// worker.js — import from the repo; wrangler/esbuild bundles it (no Node dependencies;
// tested with --platform=neutral: 27.6 KB with the word-fact rules, returns the same result as in Node)
import { checkFreeText } from './_internal/ai/validator/index.mjs';

function factFree(s, n, lang, codes) {          // keep the name so callers change little
  s = clip(s, n);
  if (!s) return '';
  const r = checkFreeText(s, { lang });          // V3 numbers/times/prices · V6 links · V7 language · V8 visit/AI words/dark · V4 risk
  if (!r.ok) { codes.push(...r.codes); return ''; }
  return r.text;
}
```

1. **G1:** pass `prefs.lang` and a `codes` array into `resolve()`. Use the new `factFree` for `note`, `title`, `summary` and `tips`, and **also** for `day.title`. For `day.province`, use the province name from the pool (`SLUG2TH`), not what the model wrote.
2. **G5:** build the system prompt from `prefs.lang`:
   - "Answer in English" when lang is `en`.
   - Send `period` as fixed codes (`morning|late-morning|afternoon|evening|night`) and turn them into words in the UI, so the model writes no Thai there.
   - Until there is a full translation, `en` is the only other language allowed (as `normPrefs` already does).
3. **G2:** use `safeUrl()` for `outside[].url` (line 123) and in `sanitizeItin()`.
4. **Logging (§5.5):** log one row per call with `codes` only, in the shape of `logRow()` in `_internal/ai/cost/cost.mjs`:
   - fields: `route:'plan'`, `validator_codes`, `fallback_used`
   - **never** the text of a note
   - this is how we measure how often the model writes something we drop

   Workers AI llama costs no Claude money, but the row shape should be the same now so the dashboard is ready when Claude goes live.
5. **Test before deploy:**
   - `node _internal/ai/validator/test.mjs`
   - `node _internal/ai/plan-proposal/compare-factfree.mjs`: once the change is in, this script will fail with "NUM_FACT not found". Then change it to check that `worker.js` imports `checkFreeText`, and Stream 5 will update it.
   - Run the Stream 4 planner test as usual.

## Risk

- **More notes will be dropped.** That is the point: an empty note is better than a made-up fact. A plan with no notes still works, because `resolve()` keeps the places and `ensure*` keeps the hotels and saved items.
- If it drops too much, look at the code counts from step 4 before relaxing anything. **Do not** relax V3 or V8.
- **Bundle size** goes up by about 28 KB. That is fine against the Workers limit.
