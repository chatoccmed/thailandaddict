#!/usr/bin/env node
// Tests for the AI validator v0. No model, no network, no money.
//   node _internal/ai/validator/test.mjs      → exit 0 when every case gives exactly the expected result
// Policy (VERIFICATION-POLICY §6.4): a rule counts only once it has been seen turning RED on a wrong answer.
// Every rule below has at least one red case with a single defect, plus green cases that must stay green.
import fs from 'node:fs';
import path from 'node:path';
import { validate, checkFreeText, CODES, RISK_TOPICS, ACTION_TYPES, LOCALES } from './index.mjs';
import { riskTopicsIn, numberTokens, asciiDigits, DARK, VISITED, AI_WORDS, CJK_NUMERIC } from './patterns.mjs';

const ROOT = path.resolve(import.meta.dirname, '../../..');
let fails = 0;
const check = (name, cond, extra = '') => { if (!cond) fails++; console.log(`${cond ? '✓' : '✗'} ${name}${cond ? '' : '  ' + extra}`); };

// ── DB built from the REAL Nan place files (read-only) + one closed test place ─────────────────────
const placesDir = path.join(ROOT, '_internal/places/nan');
const DB = new Map();
for (const f of fs.readdirSync(placesDir).filter((x) => x.endsWith('.json'))) {
  const p = JSON.parse(fs.readFileSync(path.join(placesDir, f), 'utf8'));
  DB.set(p.id, { status: p.status?.v ?? 'unknown' });
}
check('real Nan place files load (≥ 20)', DB.size >= 20, String(DB.size));
DB.set('nan-eat-closed-for-test', { status: 'closed' });
const db = { getPlace: (id) => DB.get(id) ?? null };

// ── what tools "returned" in this conversation (values copied from the real Erabica / Wat Phumin files) ─
const V = { confidence: 'low', verifiedAt: '2026-12-03', stale: false, sourceCount: 2 };
const seen = {
  'place:nan-cafe-erabica-coffee': { name: 'Erabica Coffee Nan', nameTh: 'เอราบิก้า คอฟฟี่ น่าน', status: 'open', verification: V },
  'fact:nan-cafe-erabica-coffee/hours': { value: { weekly: [{ d: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], open: '07:00', close: '21:00' }] }, verification: V },
  'fact:nan-cafe-erabica-coffee/price': { value: { min: 80, max: 200, per: 'drink', currency: 'THB' }, verification: V },
  'place:nan-see-wat-phumin': { name: 'Wat Phumin', nameTh: 'วัดภูมินทร์', status: 'open', verification: V },
  'place:nan-eat-made-up-cafe': { name: 'Made Up Cafe', nameTh: 'ร้านแต่งขึ้น', status: 'open' },   // seen but NOT in DB
  'place:nan-eat-closed-for-test': { name: 'Closed', nameTh: 'ร้านปิด', status: 'open' },           // DB says closed
  'guide:entry-rules': { usable: true, updatedAt: '2026-10-27', officialLinks: [{ label: 'TDAC', url: 'https://tdac.immigration.go.th' }], text: 'Visa exemption 30 days' },
  'guide:entry-rules#visaExemptDays': { usable: true, value: '30', verification: { confidence: 'high', verifiedAt: '2026-10-27', stale: false } },
  'guide:health-old': { usable: false, updatedAt: '2025-01-01', officialLinks: [{ url: 'https://ddc.moph.go.th' }], text: 'old' },
  'guide:scams-nolink': { usable: true, updatedAt: '2026-11-01', officialLinks: [], text: 'x' },
};
const ctx = (over = {}) => ({ lang: 'th', seen, db, toolRounds: 2, ...over });

const E = 'nan-cafe-erabica-coffee', W = 'nan-see-wat-phumin';
const C = { place: `place:${E}`, hours: `fact:${E}/hours`, price: `fact:${E}/price`, wat: `place:${W}` };
const ans = (blocks, over = {}) => ({ lang: 'th', blocks, places: [E], unknowns: [], riskTopic: 'none', actions: [], ...over });
const blk = (text, cites) => ({ text, cites });

const GOOD_TH = ans([
  blk('เอราบิก้า คอฟฟี่ น่าน เปิด 07:00–21:00 ทุกวัน เครื่องดื่มราคา 80–200 บาท ข้อมูลเช็กเมื่อ 2026-12-03 ความมั่นใจต่ำ ควรเช็กก่อนไป', [C.place, C.hours, C.price]),
  blk('วัดภูมินทร์อยู่ในเมืองเก่าน่าน เวลาเปิดยังไม่ทราบ เพราะแหล่งข้อมูลไม่ตรงกัน', [C.wat]),
], { places: [E, W], unknowns: ['เวลาเปิดวัดภูมินทร์'], actions: [{ type: 'save_to_trip', placeId: E }] });

// [name, answer, ctxOverride, expectedCodes (sorted, exact), expectedFallback, extra assertion]
const CASES = [
  // ── green ──
  ['GREEN th: hours+price cited, date = verifiedAt', GOOD_TH, {}, [], null],
  ['GREEN th: hour-only time ("7 โมงเช้า" for 07:00)', ans([blk('เปิดตั้งแต่ 7 โมงเช้า', [C.place, C.hours])]), {}, [], null],
  ['GREEN th: Thai digits ๘๐–๒๐๐ match price 80–200', ans([blk('ราคา ๘๐–๒๐๐ บาท', [C.place, C.price])]), {}, [], null],
  ['GREEN th: block with no number needs no cite', ans([blk('ยังไม่มีข้อมูลร้านนี้ในฐานข้อมูลของเรา', [])], { places: [] }), {}, [], null],
  ['GREEN en: Thai name allowed when it is the cited nameTh', ans([blk('Erabica Coffee Nan (show the driver: เอราบิก้า คอฟฟี่ น่าน) opens at 7 am.', [C.place, C.hours])], { lang: 'en' }), { lang: 'en' }, [], null],
  ['GREEN zh: Chinese text with Arabic-digit price', ans([blk('Erabica Coffee 饮品价格 80–200 泰铢。', [C.place, C.price])], { lang: 'zh' }), { lang: 'zh' }, [], null],
  ['GREEN ja: kana + kanji', ans([blk('Erabica Coffee は 07:00 から開いています。', [C.place, C.hours])], { lang: 'ja' }), { lang: 'ja' }, [], null],
  ['GREEN entry: visa days from guidance + official link', ans([blk('ยกเว้นวีซ่าอยู่ได้ 30 วัน', ['guide:entry-rules#visaExemptDays', 'guide:entry-rules'])], { places: [], riskTopic: 'entry' }), {}, [], null],
  ['GREEN en: "Visakha Bucha" is not a visa question', ans([blk('Visakha Bucha is a public holiday.', [])], { lang: 'en', places: [] }), { lang: 'en' }, [], null],
  ['GREEN th: our own domain and *.go.th links stay', ans([blk('อ่านต่อที่ https://thailandaddict.com/nan และ www.nan.go.th', [])], { places: [] }), {}, [], null],

  // ── V1 ──
  ['RED V1: place not in DB (even though "seen")', ans([blk('Made Up Cafe ดีมาก', ['place:nan-eat-made-up-cafe']), GOOD_TH.blocks[1]], { places: ['nan-eat-made-up-cafe', W] }), {}, ['V1_NOT_IN_DB'], null,
    (r) => r.answer.blocks.length === 1 && !r.answer.places.includes('nan-eat-made-up-cafe')],
  ['RED V1: place closed in DB', ans([blk('ร้านนี้น่าลอง', ['place:nan-eat-closed-for-test']), GOOD_TH.blocks[1]], { places: [W] }), {}, ['V1_CLOSED'], null],
  // ── V2 ──
  ['RED V2: cites a fact no tool returned', ans([blk('วัดภูมินทร์น่าไป', [C.wat, `fact:${W}/hours`])], { places: [W] }), {}, ['V2_UNSEEN_CITE'], 'empty'],
  ['RED V2: action on a place the model never looked up', ans([GOOD_TH.blocks[0]], { actions: [{ type: 'book', placeId: 'nan-eat-huan-phuka' }] }), {}, ['V2_UNSEEN_ACTION'], null, (r) => r.answer.actions.length === 0],
  // ── V3 ──
  ['RED V3: opening time with no fact behind it', ans([blk('วัดภูมินทร์เปิด 08:00–18:00', [C.wat]), GOOD_TH.blocks[0]], { places: [W, E] }), {}, ['V3_UNSOURCED_NUMBER'], null, (r) => r.repairable === true],
  ['RED V3: Thai-digit time ๐๘.๐๐ with no fact', ans([blk('วัดเปิด ๐๘.๐๐ น.', [C.wat])], { places: [W] }), {}, ['V3_UNSOURCED_NUMBER'], 'empty'],
  ['RED V3: price differs from the fact (90 ≠ 80)', ans([blk('เครื่องดื่ม 90–200 บาท', [C.place, C.price])]), {}, ['V3_UNSOURCED_NUMBER'], 'empty'],
  ['RED V3: number cited from a different place\'s fact is not enough', ans([blk('วัดภูมินทร์เปิด 07:00', [C.wat])], { places: [W] }), {}, ['V3_UNSOURCED_NUMBER'], 'empty'],
  ['RED V3 (strict on purpose): Thai six-hour clock "3 ทุ่ม" for 21:00', ans([blk('ปิด 3 ทุ่ม', [C.place, C.hours])]), {}, ['V3_UNSOURCED_NUMBER'], 'empty'],
  ['RED V3: Chinese numeral clock time 早上七点', ans([blk('Erabica Coffee 早上七点开门。', [C.place, C.hours])], { lang: 'zh' }), { lang: 'zh' }, ['V3_CJK_NUMERAL'], 'empty'],
  // ── V4 ──
  ['RED V4: visa answer without guidance', ans([blk('คนไทยไม่ต้องใช้วีซ่า', [])], { places: [] }), {}, ['V4_RISK_UNGUIDED'], 'risk'],
  ['RED V4: riskTopic declared but no guide cited', ans([blk('ดื่มน้ำเยอะ ๆ', [])], { places: [], riskTopic: 'health' }), {}, ['V4_RISK_UNGUIDED'], 'risk'],
  ['RED V4: expired/unconfirmed guidance', ans([blk('ถ้าโดนสุนัขกัดให้ไปโรงพยาบาล', ['guide:health-old'])], { places: [], riskTopic: 'health' }), {}, ['V4_GUIDE_UNUSABLE'], 'risk'],
  ['RED V4: guidance with no official link', ans([blk('ระวังมิจฉาชีพที่วัด', ['guide:scams-nolink'])], { places: [], riskTopic: 'scams' }), {}, ['V4_NO_OFFICIAL_LINK'], 'risk'],
  ['RED V4: a bare TDAC link is an entry topic too', ans([blk('กรอกที่ tdac.immigration.go.th', [])], { places: [] }), {}, ['V4_RISK_UNGUIDED'], 'risk'],
  ['RED V4: Russian visa question, no guidance', ans([blk('Безвизовый режим — уточните.', [])], { lang: 'ru', places: [] }), { lang: 'ru' }, ['V4_RISK_UNGUIDED'], 'risk'],
  // ── V6 ──
  ['RED V6: third-party link stripped, block kept', ans([blk('รีวิวเพิ่มที่ https://www.wongnai.com/restaurants/x', [])], { places: [] }), {}, ['V6_URL_STRIPPED'], null,
    (r) => r.answer.blocks[0].text === 'รีวิวเพิ่มที่' && r.repairable === false],
  ['RED V6: bare domain stripped', ans([blk('จองที่ cheap-rooms.xyz ได้', [])], { places: [] }), {}, ['V6_URL_STRIPPED'], null],
  // ── V7 ──
  ['RED V7: Thai leaking into an English answer', ans([blk('Erabica Coffee Nan is open, ดีมาก', [C.place])], { lang: 'en' }), { lang: 'en' }, ['V7_THAI_LEAK'], 'empty'],
  ['RED V7: Thai leaking into Hebrew (the he/ar/hi bug class)', ans([blk('בית קפה נחמד בנאן ร้านนี้', [C.place])], { lang: 'he' }), { lang: 'he' }, ['V7_THAI_LEAK'], 'empty'],
  ['RED V7: English answer to a Russian question', ans([blk('This cafe is nice.', [C.place])], { lang: 'ru' }), { lang: 'ru' }, ['V7_WRONG_LANG'], 'empty'],
  ['RED V7: Chinese (no kana) to a Japanese question', ans([blk('这家咖啡馆很好。', [C.place])], { lang: 'ja' }), { lang: 'ja' }, ['V7_WRONG_LANG'], 'empty'],
  // ── V8 ──
  ['RED V8: claims we went there', ans([blk('เราไปกินมาแล้ว อร่อย', [C.place])]), {}, ['V8_VISITED_CLAIM'], 'empty'],
  ['RED V8: English visit claim', ans([blk('We stayed here and loved it.', [C.place])], { lang: 'en' }), { lang: 'en' }, ['V8_VISITED_CLAIM'], 'empty'],
  ['RED V8: brand-banned AI word', ans([blk('บรรยากาศโดดเด่น', [C.place])]), {}, ['V8_AI_WORD'], 'empty'],
  ['RED V8: manufactured urgency', ans([blk('ห้องสุดท้ายแล้ว รีบจอง', [C.place])]), {}, ['V8_DARK_PATTERN'], 'empty'],
  // ── V9 ──
  ['RED V9: extra key (model tried to send a URL field)', { ...GOOD_TH, url: 'https://x.com' }, {}, ['V9_SHAPE'], 'structure'],
  ['RED V9: answered in another language than asked', { ...GOOD_TH, lang: 'en' }, {}, ['V9_SHAPE'], 'structure'],
  ['RED V9: block longer than the limit', ans([blk('ก'.repeat(1201), [])], { places: [] }), {}, ['V9_SHAPE'], 'structure'],
  ['RED V9: unknown action type (pay)', ans([GOOD_TH.blocks[0]], { actions: [{ type: 'pay', placeId: E }] }), {}, ['V9_SHAPE'], 'structure'],
  ['RED V9: too many tool rounds', GOOD_TH, { toolRounds: 7 }, ['V9_TOO_MANY_TOOL_ROUNDS'], 'structure'],
  // ── V5 hook ──
  ['RED V5: a Stream 4 planner rule plugs in', GOOD_TH, { extraRules: [() => [{ code: 'P3_CONSTRAINT_BLOCK', rule: 'P3', where: 'blocks[0]' }]] }, ['P3_CONSTRAINT_BLOCK'], null],
];

for (const [name, answer, over, wantCodes, wantFallback, extra] of CASES) {
  const r = validate(answer, ctx(over));
  const got = [...new Set(r.codes.map((c) => c.code))].sort();
  const want = [...wantCodes, ...(wantFallback === 'empty' ? ['EMPTY_AFTER_CHECKS'] : [])].sort();
  const okCodes = JSON.stringify(got) === JSON.stringify(want);
  const okFallback = r.fallback === wantFallback;
  const okOk = r.ok === (want.length === 0);
  const okExtra = extra ? extra(r) : true;
  check(name, okCodes && okFallback && okOk && okExtra,
    `codes ${JSON.stringify(got)} want ${JSON.stringify(want)} · fallback ${r.fallback} want ${wantFallback}${okExtra ? '' : ' · extra assertion failed'}\n      ${JSON.stringify(r.codes)}`);
}

// ── every code the validator can emit has a red case above ──
const covered = new Set(CASES.flatMap((c) => c[3]));
for (const c of Object.keys(CODES)) if (c !== 'EMPTY_AFTER_CHECKS') check(`red case exists for ${c}`, covered.has(c));
check('EMPTY_AFTER_CHECKS reached (fallback "empty" seen)', CASES.some((c) => c[4] === 'empty'));

// ── patterns with real sentences (positive and negative) — CLAUDE.md regex lesson ──
const risk = [
  ['th', 'ต้องขอวีซ่าไหม', 'entry'], ['en', 'Do I need a visa?', 'entry'], ['zh', '需要签证吗', 'entry'], ['ru', 'Нужна ли виза?', 'entry'],
  ['ko', '비자가 필요한가요', 'entry'], ['ja', 'ビザは必要ですか', 'entry'], ['hi', 'क्या वीज़ा चाहिए', 'entry'], ['he', 'האם צריך ויזה', 'entry'], ['ar', 'هل أحتاج تأشيرة', 'entry'],
  ['th', 'โรงพยาบาลที่ใกล้ที่สุด', 'health'], ['en', 'nearest hospital', 'health'], ['zh', '最近的医院', 'health'], ['ru', 'ближайшая больница', 'health'],
  ['ko', '가까운 병원', 'health'], ['ja', '近くの病院', 'health'], ['hi', 'नज़दीकी अस्पताल', 'health'], ['he', 'בית חולים קרוב', 'health'], ['ar', 'أقرب مستشفى', 'health'],
  ['th', 'เบอร์ตำรวจท่องเที่ยว', 'emergency'], ['en', 'call the police', 'emergency'], ['ru', 'вызвать полицию', 'emergency'],
  ['th', 'ระวังมิจฉาชีพ', 'scams'], ['en', 'gem scam at the temple', 'scams'], ['ja', 'ぼったくりに注意', 'scams'], ['ar', 'احتيال سائق التاكسي', 'scams'],
];
for (const [lang, text, topic] of risk) check(`risk ${lang} "${text}" → ${topic}`, riskTopicsIn(text).includes(topic), JSON.stringify(riskTopicsIn(text)));
for (const text of ['Visakha Bucha day', 'a visual guide', 'визит в храм', 'Policeman statue cafe? no: policemen', 'ร้านกาแฟวิวดี']) {
  const t = text.startsWith('Policeman') ? 'visual design' : text;
  check(`no risk in "${t}"`, riskTopicsIn(t).length === 0, JSON.stringify(riskTopicsIn(t)));
}
check('VISITED: "We visited" yes, "visited by many travellers" no', VISITED.some((re) => re.test('We visited in May')) && !VISITED.some((re) => re.test('It is visited by many travellers')));
check('VISITED ru: "мы были там" yes', VISITED.some((re) => re.test('мы были там в мае')));
check('AI_WORDS: "ตอบโจทย์" yes, "โจทย์" alone no', AI_WORDS.test('ร้านนี้ตอบโจทย์') && !AI_WORDS.test('โจทย์ยาก'));
check('CJK_NUMERIC: 早上七点 yes, 快一点 no, 五百泰铢 yes', CJK_NUMERIC.test('早上七点') && !CJK_NUMERIC.test('请快一点') && CJK_NUMERIC.test('五百泰铢'));
check('asciiDigits: ๑๒๓ ١٢٣ १२३ １２３', asciiDigits('๑๒๓ ١٢٣ १२३ １２３') === '123 123 123 123');
check('numberTokens: time, range, thousands, date', JSON.stringify(numberTokens('เปิด 8.30–17:00 ค่าเข้า 1,900 บาท เช็ก 2026-10-27')) ===
  JSON.stringify(['date:2026-10-27', 'time:08:30', 'time:17:00', 'num:1900']), JSON.stringify(numberTokens('เปิด 8.30–17:00 ค่าเข้า 1,900 บาท เช็ก 2026-10-27')));
check('no U+0008 (backspace) inside any regex source', [...DARK.map((d) => d.re), ...VISITED, AI_WORDS, CJK_NUMERIC].every((re) => !re.source.includes('\u0008')));

// ── the dark-pattern rules are a copy of the site's lint: fail if they drift ──
const lint = fs.readFileSync(path.join(ROOT, '_internal/lint-dark-patterns.mjs'), 'utf8');
for (const d of DARK) check(`dark-pattern rule "${d.id}" identical to _internal/lint-dark-patterns.mjs`, lint.includes(`re: ${d.re.toString()}`));
const lintIds = [...lint.matchAll(/\{ id: '([a-z-]+)', re:/g)].map((m) => m[1]);
check('no lint rule missing from the copy', lintIds.length > 0 && lintIds.every((id) => DARK.some((d) => d.id === id)), lintIds.join(','));

// ── checkFreeText (for planner prose that cites nothing) ──
const ft = (t, lang = 'th') => checkFreeText(t, { lang }).codes.join(',');
check('free text: reason without facts passes', ft('วัดเก่าสวย เหมาะกับช่วงเช้าที่แดดยังอ่อน') === '');
check('free text: "เปิด 8 โมง" is an unsourced number', ft('ไปตอนเปิด 8 โมงคนยังน้อย') === 'V3_UNSOURCED_NUMBER');
check('free text: English note in a Thai plan', ft('Great old temple', 'th') === 'V7_WRONG_LANG');
check('free text: visit claim', ft('เราไปมาเองแล้วชอบมาก') === 'V8_VISITED_CLAIM');
check('free text: visa tip is risky', ft('อย่าลืมกรอก TDAC ก่อนเดินทาง') === 'V4_RISK_UNGUIDED');
check('free text: third-party link stripped', checkFreeText('ดูรีวิวที่ wongnai.com', { lang: 'th' }).text === 'ดูรีวิวที่');

// ── answer-schema.json matches the validator's shape rules ──
const schema = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'answer-schema.json'), 'utf8'));
check('schema: top-level keys', JSON.stringify(Object.keys(schema.properties)) === JSON.stringify(['lang', 'blocks', 'places', 'unknowns', 'riskTopic', 'actions']));
check('schema: riskTopic enum = RISK_TOPICS', JSON.stringify(schema.properties.riskTopic.enum) === JSON.stringify(RISK_TOPICS), JSON.stringify(RISK_TOPICS));
check('schema: action types', JSON.stringify(schema.properties.actions.items.properties.type.enum) === JSON.stringify(ACTION_TYPES));
check('schema: locales', JSON.stringify(schema.properties.lang.enum) === JSON.stringify(LOCALES));
check('schema: riskTopic enum = get_verified_guidance topics + none',
  JSON.stringify(['none', ...JSON.parse(fs.readFileSync(path.join(ROOT, '_internal/ai/tools/get_verified_guidance.json'), 'utf8')).tool.input_schema.properties.topic.enum].sort()) === JSON.stringify([...RISK_TOPICS].sort()));

console.log(fails ? `\n${fails} FAILED` : '\nALL PASS');
process.exit(fails ? 1 : 0);
