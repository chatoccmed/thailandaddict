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
