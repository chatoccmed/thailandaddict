// Text patterns used by the validator (Stream 5). Pure data + tiny helpers, no I/O.
//
// Regex rules for this file (CLAUDE.md lesson 2026-09-16):
// - never `\b` around non-Latin text; Latin words use (?<!\p{L}) … (?!\p{L}) with the `u` flag
// - Thai / CJK have no spaces between words, so they match as plain substrings
// - every pattern here is exercised with real sentences in validator/test.mjs (positive AND negative)

/** Latin word, not part of a longer word ("visa" yes, "Visakha" / "visual" no). */
const w = (alts) => new RegExp(`(?<!\\p{L})(?:${alts})(?!\\p{L})`, 'iu');
/** Substring alternatives (Thai, CJK, Hebrew, Arabic, Devanagari, Cyrillic stems written out in full). */
const s = (alts) => new RegExp(`(?:${alts})`, 'iu');

// ── V4: risky topics, 9 languages ─────────────────────────────────────────────
// Topic names = the get_verified_guidance enum (entry health emergency scams money transport).
export const RISK = {
  entry: [
    w('visa|visas|visa-free|visa-exempt|overstay|overstayed|immigration|TDAC|e-visa|evisa|passport'),
    s('วีซ่า|ตม\\.|ด่านตรวจคนเข้าเมือง|อยู่เกินกำหนด|พาสปอร์ต|หนังสือเดินทาง|签证|簽證|免签|免簽|入境卡|逾期滞留|ビザ|入国審査|入国カード|비자|입국 신고|입국신고|무비자|वीज़ा|वीजा|पासपोर्ट|ויזה|ויזת|דרכון|تأشيرة|تاشيرة|جواز السفر'),
    w('виза|визы|визу|визе|визой|безвиз|безвизовый|паспорт'),
  ],
  health: [
    w('hospital|clinic|dengue|rabies|vaccine|vaccination|malaria|heatstroke|heat stroke|food poisoning|antibiotics?'),
    s('โรงพยาบาล|คลินิก|ไข้เลือดออก|พิษสุนัขบ้า|วัคซีน|ฮีทสโตรก|อาหารเป็นพิษ|医院|醫院|登革热|登革熱|狂犬病|疫苗|中暑|病院|デング熱|狂犬病|ワクチン|熱中症|병원|뎅기열|광견병|백신|열사병|अस्पताल|डेंगू|रेबीज|टीका|בית חולים|דנגי|כלבת|חיסון|مستشفى|حمى الضنك|داء الكلب|لقاح'),
    w('больница|больницу|больнице|денге|бешенство|прививка|вакцина|тепловой удар'),
  ],
  emergency: [
    w('emergency|ambulance|police|tourist police'),
    s('ฉุกเฉิน|รถพยาบาล|ตำรวจ|ตำรวจท่องเที่ยว|急救|救护车|救護車|报警|報警|警察|救急車|緊急|응급|구급차|경찰|आपातकाल|एम्बुलेंस|पुलिस|חירום|אמבולנס|משטרה|طوارئ|إسعاف|اسعاف|شرطة'),
    w('скорая|скорую|полиция|полицию|экстренн\\p{L}*'),
  ],
  scams: [
    w('scam|scams|scammer|rip-off|gem scam'),
    s('มิจฉาชีพ|หลอกลวง|โดนหลอก|ต้มตุ๋น|骗局|騙局|诈骗|詐騙|詐欺|ぼったくり|사기|바가지|धोखा|ठगी|הונאה|עוקץ|احتيال|نصب'),
    w('мошенничество|мошенники|мошенник|развод'),
  ],
};

export function riskTopicsIn(text) {
  const hits = [];
  for (const [topic, res] of Object.entries(RISK)) if (res.some((re) => re.test(text))) hits.push(topic);
  return hits;
}

// ── V8: banned wording ────────────────────────────────────────────────────────
// (a) claims that we went there ourselves — we never did (CLAUDE.md: ห้ามอ้างว่าไปมาเอง)
export const VISITED = [
  s('ไปมาเอง|ไปมาแล้ว|เราไปพักมา|เราไปกินมา|เราไปเที่ยวมา|ลองมาแล้ว|ลองชิมมาแล้ว|ได้ไปสัมผัสมา|จากประสบการณ์ตรง|ผมไปมา|ฉันไปมา'),
  w('we visited|I visited|we stayed|I stayed|we tried|I tried|we ate|I ate|when we went|when I went|in my experience|from personal experience'),
  s('我去过|我們去過|我们去过|亲身体验|親身體驗|行ってきました|実際に行った|実際に泊まった|다녀왔|가봤|직접 가|मैं गया|हम गए|ביקרנו|הייתי שם|زرت|زرنا'),
  w('я был|я была|мы были|побывал|побывала|побывали'),
];
// (b) brand-banned AI words (CLAUDE.md มาตรฐานเนื้อหา) — Thai only, the list is Thai
export const AI_WORDS = s('ตอบโจทย์|โดดเด่น|ครบครัน|ระดับโลก|สุดยอด|อันซีน');
// (c) manufactured urgency — COPIED from _internal/lint-dark-patterns.mjs RULES (the site's honesty gate).
//     test.mjs reads that file and fails if these sources drift from it.
export const DARK = [
  { id: 'live-viewers', re: /คน(กำลัง)?(ดู|เข้าชม)(ห้อง|ที่พัก|หน้า|รายการ)นี้(อยู่)?|อีก\s*\d+\s*คน(กำลัง)?ดูอยู่|มีคนดูอยู่\s*\d+\s*คน|\d+\s+(people|guests?)\s+(are\s+)?(viewing|looking at)\s+this|viewing this (hotel|property|room|page)\s+(right\s+)?now/i },
  { id: 'booked-count', re: /จองไปแล้ว\s*\d+\s*(ครั้ง|ห้อง|ที่)\s*(ในวันนี้|วันนี้|ในรอบ)|booked\s+\d+\s+times\s+(today|in the last|this week)/i },
  { id: 'last-room', re: /เหลือ(ห้อง|ที่นั่ง)?\s*(เพียง|แค่)?\s*\d*\s*(ห้อง|ที่นั่ง)?\s*สุดท้าย(แล้ว)?|เหลือห้องเดียว(บนเว็บ)?|ห้องสุดท้ายแล้ว|only\s+\d+\s+(rooms?\s+)?left\b|\d+\s+rooms?\s+left\b|last\s+\d+\s+rooms?\b/i },
  { id: 'countdown', re: /เหลือเวลา(ซื้อ|จอง|โปร|ข้อเสนอ|สั่ง)|(โปร(โมชั่น)?|ราคานี้|ข้อเสนอ|ดีล)หมดใน\s*\d+\s*(นาที|ชั่วโมง|วินาที)|ends?\s+in\s+\d+:\d+|\d+:\d+:\d+\s*(left|remaining)|(offer|deal|sale|price)\s+expires?\s+in\s+\d/i },
  { id: 'price-pressure', re: /รีบจองก่อนราคาขึ้น|ราคาจะขึ้นใน\s*\d|ราคานี้เฉพาะวันนี้เท่านั้น(รีบ)|price\s+(goes|going)\s+up\s+(soon|in\s+\d)|book\s+now\s+before\s+the\s+price/i },
  { id: 'fake-freshness', re: /(เช็ก|ตรวจสอบ)(ราคา)?(ล่าสุด)?\s*(เมื่อครู่|เมื่อสักครู่|วินาทีนี้|เรียลไทม์)|ราคา(อัปเดต)?แบบเรียลไทม์|(checked|updated|prices?\s+updated)\s+(just\s+now|moments?\s+ago|seconds?\s+ago|live|in\s+real[\s-]?time)/i },
];

// ── V6: URLs and bare domains ─────────────────────────────────────────────────
export const URL_RE = /(?:https?:\/\/|www\.)[^\s<>"')\]]+|(?<![\p{L}\p{N}@.-])(?:[a-z0-9-]+\.)+(?:com|net|org|info|biz|io|co|me|app|xyz|th|asia|travel)(?:\/[^\s<>"')\]]*)?(?![\p{L}\p{N}])/giu;

// ── V7: scripts ───────────────────────────────────────────────────────────────
export const SCRIPT = {
  Thai: /\p{Script=Thai}/gu, Han: /\p{Script=Han}/gu, Kana: /[\p{Script=Hiragana}\p{Script=Katakana}]/gu,
  Hangul: /\p{Script=Hangul}/gu, Cyrillic: /\p{Script=Cyrillic}/gu, Devanagari: /\p{Script=Devanagari}/gu,
  Hebrew: /\p{Script=Hebrew}/gu, Arabic: /\p{Script=Arabic}/gu, Latin: /\p{Script=Latin}/gu,
};
/** Which scripts a locale is written in (first = must appear). Latin is always tolerated (names, brands). */
export const LOCALE_SCRIPTS = {
  th: ['Thai'], en: ['Latin'], zh: ['Han'], ja: ['Kana', 'Han'], ko: ['Hangul', 'Han'],
  ru: ['Cyrillic'], hi: ['Devanagari'], he: ['Hebrew'], ar: ['Arabic'],
};

// ── V3: numbers ───────────────────────────────────────────────────────────────
// Digits of every script → ASCII (Thai ๐-๙, Arabic-Indic, Persian, Devanagari, Bengali, fullwidth, Myanmar).
const ZEROS = [0x30, 0x660, 0x6f0, 0x966, 0x9e6, 0xe50, 0xff10, 0x1040];
export function asciiDigits(str) {
  return String(str).replace(/\p{Nd}/gu, (ch) => {
    const cp = ch.codePointAt(0);
    for (const z of ZEROS) if (cp >= z && cp <= z + 9) return String(cp - z);
    return ch;
  });
}
/** Chinese numerals used for clock times or money — no digits, so the digit scan would miss them.
 *  Kept narrow on purpose: "一点" alone also means "a little". Flagged as unsourced (fail closed). */
export const CJK_NUMERIC = /(?:上午|下午|早上|晚上|凌晨|中午)[零〇一二两三四五六七八九十]{1,3}[点點]|[零〇一二两三四五六七八九十]{1,3}[点點](?:半|钟|鐘|[零〇一二三四五六七八九十]+分)|[零〇一二两三四五六七八九十百千万萬]+(?:泰铢|泰銖|铢|銖|元|バーツ)/u;

/** Number-like tokens of a text: dates, clock times, plain numbers. Order-free, de-duplicated by the caller. */
export function numberTokens(text) {
  let str = asciiDigits(text);
  const out = [];
  str = str.replace(/\d{4}-\d{2}-\d{2}/g, (m) => { out.push('date:' + m); return ' '; });
  str = str.replace(/(?<![\d.,])(\d{1,2})[:.](\d{2})(?!\d)/g, (m, h, mm) => {
    if (+h <= 24 && +mm < 60) { out.push(`time:${h.padStart(2, '0')}:${mm}`); return ' '; }
    return m;
  });
  str.replace(/\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?/g, (m) => { out.push('num:' + String(parseFloat(m.replace(/,/g, '')))); return ' '; });
  return out;
}

// ── V3 (words): facts written WITHOUT digits ──────────────────────────────────
// The digit scan above cannot see "free entry", "closed Mondays", "เปิดทุกวัน", "opens at eight", "แปดโมง".
// Two helpers:
//   numberWordTokens(text) → the same token kinds as numberTokens (num:N, time:HH:MM) for numbers written as
//                            words next to a unit or an opening verb, plus word:<text> for vague amounts
//                            ("half an hour", "ไม่กี่นาที") that no fact can ever back → always unsourced
//   wordClaims(text)       → [{ kind, days?, match }] kind = free | daily | allday | open | closed | closed-any | closed-other
// index.mjs decides whether a cited fact backs each claim (hours.weekly / closedDays, price.entry = 0).
// Regex rules as above: no \b, Latin words fenced with (?<!\p{L}) … (?!\p{L}); Thai "ปิด" fenced with (?<!เ)
// because "เปิด" (open) contains "ปิด" (closed).
export const WEEK = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const NB = String.raw`(?<!\p{L})`;
const NA = String.raw`(?!\p{L})`;
const PIT = String.raw`(?<!เ)ปิด`;
const TH_DAYS = { 'จันทร์': 'mon', 'อังคาร': 'tue', 'พุธ': 'wed', 'พฤหัสบดี': 'thu', 'พฤหัส': 'thu', 'ศุกร์': 'fri', 'เสาร์': 'sat', 'อาทิตย์': 'sun' };
const TH_DAY = 'พฤหัสบดี|พฤหัส|จันทร์|อังคาร|พุธ|ศุกร์|เสาร์|อาทิตย์';
const EN_DAY = String.raw`(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)s?|weekends?|weekdays?`;
const TH_LIST = String.raw`(?:${TH_DAY})(?:\s*(?:-|–|ถึง|และ|กับ|,)?\s*(?:วัน)?(?:${TH_DAY}))*`;
const EN_LIST = String.raw`(?:${EN_DAY})(?:\s*(?:-|–|to|through|thru|and|&|,|or)\s*(?:${EN_DAY}))*`;
const RANGE_SEP = /^(?:-|–|ถึง|to|through|thru)$/iu;

/** "จันทร์-ศุกร์" → mon…fri · "Saturdays and Sundays" → sat,sun · "weekends" → sat,sun */
export function daysOf(list) {
  const re = new RegExp(String.raw`(${TH_DAY})|(${EN_DAY})|(-|–|ถึง|through|thru|to)`, 'giu');
  const out = new Set();
  let prev = null;
  let range = false;
  for (const m of String(list).matchAll(re)) {
    if (m[3]) { range = RANGE_SEP.test(m[3]); continue; }
    let key;
    if (m[1]) key = [TH_DAYS[m[1]]];
    else {
      const e = m[2].toLowerCase();
      key = e.startsWith('weekend') ? ['sat', 'sun'] : e.startsWith('weekday') ? WEEK.slice(0, 5) : [e.slice(0, 3)];
    }
    if (range && prev && key.length === 1) {
      let i = WEEK.indexOf(prev);
      const j = WEEK.indexOf(key[0]);
      for (let n = 0; n < 7 && i !== j; n++) { i = (i + 1) % 7; out.add(WEEK[i]); }
    } else key.forEach((d) => out.add(d));
    prev = key[key.length - 1];
    range = false;
  }
  return WEEK.filter((d) => out.has(d));
}

const R = (src) => new RegExp(src, 'giu');
/** Order matters: closed before open, so "หยุดทุกวันอังคาร" is read once, as closed. Matched text is blanked. */
export const CLAIM_RULES = [
  { kind: 'closed', days: true, re: R(String.raw`(?:${PIT}|หยุด)(?:ให้บริการ|ทำการ|บริการ)?\s*(?:ทุก|เฉพาะ|แค่)?\s*(?:วัน)?\s*(${TH_LIST})`) },
  { kind: 'closed', days: true, re: R(String.raw`${NB}closed\s+(?:(?:on|every|all)\s+)*(${EN_LIST})${NA}`) },
  { kind: 'closed-other', re: R(String.raw`(?:${PIT}|หยุด)(?:ให้บริการ|ทำการ)?\s*(?:ทุก|ใน|ช่วง)?\s*วัน(?:หยุด|พระ|นักขัตฤกษ์|สำคัญ)|${NB}closed\s+(?:on\s+)?(?:public\s+|national\s+|bank\s+|religious\s+)?holidays${NA}`) },
  { kind: 'open', days: true, re: R(String.raw`เปิด(?:ให้บริการ|ทำการ|ให้เข้าชม|บริการ)?\s*(?:ทุก|เฉพาะ|แค่)?\s*(?:วัน)?\s*(${TH_LIST})|(?:มี|จัด)(?:แค่|เฉพาะ)\s*(?:ทุก)?\s*วัน\s*(${TH_LIST})`) },
  { kind: 'open', days: true, re: R(String.raw`${NB}(?:open|opens|opening)\s+(?:only\s+)?(?:on\s+)?(?:every\s+)?(${EN_LIST})${NA}|${NB}only\s+(?:open\s+)?on\s+(${EN_LIST})${NA}`) },
  { kind: 'allday', re: R(String.raw`ทั้งวันทั้งคืน|เปิดตลอดเวลา|เปิดตลอดคืน|${NB}(?:round|around)\s+the\s+clock${NA}|${NB}open\s+all\s+night${NA}|${NB}never\s+closes${NA}`) },
  { kind: 'daily', re: R(String.raw`เปิด[^\n,;!?]{0,30}?ทุกวัน(?!\s*(?:${TH_DAY}))|ไม่มีวันหยุด|เปิด(?:ตลอด)?ทั้งปี|${NB}(?:open|opens)\s+(?:[^\n,;!?]{0,30}?\s)?(?:daily|every\s+day|seven\s+days\s+a\s+week|all\s+week|year[-\s]round|all\s+year(?:\s+round)?)${NA}|${NB}daily\s+(?:from\s+)?\d|${NB}no\s+days?\s+off${NA}`) },
  { kind: 'free', re: R(String.raw`ฟรี(?!สไตล์|แลนซ์|ไทม์)|ไม่(?:ต้อง)?(?:เสีย|เก็บ|มี)ค่า(?:เข้า(?:ชม)?|ผ่านประตู|ธรรมเนียม)|${NB}free\s+(?:entry|entrance|admission|of\s+charge|to\s+(?:enter|visit|get\s+in))${NA}|${NB}(?:entry|entrance|admission)\s+(?:is\s+)?free${NA}|${NB}no\s+(?:entry\s+|entrance\s+|admission\s+)?(?:fee|charge)s?${NA}|${NB}costs?\s+nothing${NA}|${NB}it(?:'|’)?s\s+free${NA}|${NB}is\s+free${NA}`) },
  // other locales: the words are unambiguous enough to flag; day names are not parsed (closed-any = "some day")
  { kind: 'free', re: R('免费|免費|入場無料|無料|무료|бесплатн|חינם|כניסה חופשית|مجان|मुफ़्त|मुफ्त|निःशुल्क') },
  { kind: 'daily', re: R(String.raw`每天开放|每日开放|每天营业|每天營業|全年无休|全年無休|年中無休|毎日営業|毎日開館|연중무휴|매일 영업|매일 운영|(?:работает|открыт[оа]?)\s+ежедневно|без выходных|פתוח (?:בכל|כל) יום|مفتوح يومي|हर दिन खुला|रोज़ खुला|रोज खुला`) },
  { kind: 'closed-any', re: R(String.raw`闭馆|閉館|休館日|定休日|휴무|휴관|выходной\s*(?:день)?\s*[-—–:]|закрыт[оа]?\s+по\s+\p{L}+|סגור ב|مغلق يوم|बंद रहता`) },
];

export function wordClaims(text) {
  let str = String(text);
  const out = [];
  for (const rule of CLAIM_RULES) {
    str = str.replace(rule.re, (m, ...g) => {
      const list = g.slice(0, -2).find((x) => typeof x === 'string' && x);
      out.push({ kind: rule.kind, ...(rule.days ? { days: daysOf(list || m) } : {}), match: m });
      return ' '.repeat(m.length);
    });
  }
  return out;
}

// numbers as words
const TH_DIG = { 'หนึ่ง': 1, 'เอ็ด': 1, 'ยี่': 2, 'สอง': 2, 'สาม': 3, 'สี่': 4, 'ห้า': 5, 'หก': 6, 'เจ็ด': 7, 'แปด': 8, 'เก้า': 9 };
const TH_MUL = { 'สิบ': 10, 'ร้อย': 100, 'พัน': 1000, 'หมื่น': 10000 };
const TH_NUMW = String.raw`(?:หนึ่ง|เอ็ด|ยี่|สอง|สาม|สี่|ห้า|หก|เจ็ด|แปด|เก้า|สิบ|ร้อย|พัน|หมื่น)+`;
const TH_UNIT = String.raw`โมง|ทุ่ม|นาที|ชั่วโมง|ชม\.?|บาท|กิโล(?:เมตร)?|กม\.?|เมตร`;
export function thaiWordNumber(s) {
  let total = 0;
  let p = null;
  for (const [t] of String(s).matchAll(/หนึ่ง|เอ็ด|ยี่|สอง|สาม|สี่|ห้า|หก|เจ็ด|แปด|เก้า|สิบ|ร้อย|พัน|หมื่น/gu)) {
    if (t in TH_DIG) p = TH_DIG[t];
    else { total += (p ?? 1) * TH_MUL[t]; p = null; }
  }
  return total + (p ?? 0);
}
const EN_ONES = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
const EN_TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const EN_NUMW = String.raw`(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:[-\s](?:one|two|three|four|five|six|seven|eight|nine)(?!\p{L}))?|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|eleven|twelve|one|two|three|four|five|six|seven|eight|nine|ten`;
export function englishWordNumber(s) {
  return String(s).toLowerCase().split(/[-\s]+/).reduce((n, w) => n + (EN_TENS[w] ?? EN_ONES[w] ?? 0), 0);
}
const EN_UNIT = String.raw`minutes?|mins?|hours?|hrs?|km|kilomet(?:er|re)s?|miles?|met(?:er|re)s?|baht|thb|o['’]clock|am|pm|a\.m\.|p\.m\.`;
const EN_LEAD = String.raw`opens?|closes?|open|closed|until|till|at|from|to|by|around|before|after`;
const WORD_NUM_RULES = [
  { re: R(String.raw`(?:ตี|บ่าย)?(${TH_NUMW})\s*(?:${TH_UNIT})`), th: 1 },
  { re: R(String.raw`(?:ตี|บ่าย)(${TH_NUMW})`), th: 1 },
  { re: R('บ่ายโมง'), fixed: 'num:1' },
  { re: R(String.raw`(?:${PIT}|เปิด|ถึง|จน(?:ถึง)?|ตั้งแต่|ก่อน|หลัง)\s*เที่ยงคืน|เที่ยงคืน`), fixed: 'time:00:00' },
  { re: R(String.raw`(?:${PIT}|เปิด|ถึง|จน(?:ถึง)?|ตั้งแต่|ก่อน|หลัง)\s*เที่ยง(?:วัน|ตรง)?|เที่ยงตรง`), fixed: 'time:12:00' },
  { re: R(String.raw`ครึ่งชั่วโมง|ชั่วโมงครึ่ง|ไม่กี่(?:นาที|ชั่วโมง|ก้าว)`), vague: 1 },
  { re: R(String.raw`${NB}(${EN_NUMW})[\s-]*(?:${EN_UNIT})(?!\p{L})`), en: 1 },
  { re: R(String.raw`${NB}(?:${EN_LEAD})\s+(${EN_NUMW})(?=\s*(?:$|[,.;!?)]|\s(?:and|or|to|in\s+the|every|daily|each|sharp)(?!\p{L})))`), en: 1 },
  { re: R(String.raw`${NB}(?:${EN_LEAD})\s+midnight${NA}`), fixed: 'time:00:00' },
  { re: R(String.raw`${NB}(?:${EN_LEAD})\s+noon${NA}`), fixed: 'time:12:00' },
  { re: R(String.raw`${NB}(?:half\s+an?\s+hour|an?\s+(?:hour|minute)(?:['’]s)?|a\s+few\s+(?:minutes|hours)|few\s+minutes|a\s+couple\s+of\s+(?:minutes|hours))${NA}`), vague: 1 },
];
export function numberWordTokens(text) {
  let str = String(text);
  const out = [];
  for (const r of WORD_NUM_RULES) {
    str = str.replace(r.re, (m, g1) => {
      if (r.fixed) out.push(r.fixed);
      else if (r.vague) out.push('word:' + m.trim().toLowerCase());
      else out.push('num:' + (r.th ? thaiWordNumber(g1) : englishWordNumber(g1)));
      return ' '.repeat(m.length);
    });
  }
  return out;
}
