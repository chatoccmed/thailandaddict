// AI answer validator v0 (Stream 5) — deterministic code that every AI answer passes before a user sees it.
// Spec: _internal/streams/STREAM-5-ai.md §3.4 · answer shape: answer-schema.json (= STREAM-5 §3.3)
// Pure functions: no network, no model, no file I/O. The gateway builds `ctx` from the tool results of
// THIS conversation and from the database; tests build it from fixtures.
//
//   import { validate } from './index.mjs';
//   const r = validate(answer, ctx);
//   r.ok          → true only when nothing was found
//   r.codes       → [{ code, rule, action, where, detail }]   (logged as codes only — never the chat text)
//   r.answer      → the answer after dropping/stripping what failed (null when r.fallback is set)
//   r.fallback    → null | 'structure' | 'risk' | 'empty'     (gateway shows a fixed, non-AI reply)
//   r.repairable  → true when one repair round may fix it (codes from V2/V3/V7/V8 only)
//
// ctx = {
//   lang: 'th',                                   // language the user asked in
//   seen: { '<citeId>': record },                 // every id a tool returned in this conversation:
//          place:<id>  → { name, nameTh, status }
//          fact:<placeId>/<field> → { value, verification:{confidence,verifiedAt,stale} }
//          guide:<docId>[#key] → { usable, officialLinks:[{url}], text, facts:[{value}], updatedAt }
//          leg:<id> / constraint:<id> → the leg/constraint object
//   db: { getPlace(id) → { status } | null },     // authoritative lookup (V1), not the model's memory
//   toolRounds: 2,
//   limits: { maxBlocks, maxBlockChars, maxToolRounds },        // defaults below
//   allowDomains: ['thailandaddict.com', …],      // V6 — *.go.th is always allowed
//   extraRules: [fn(answer, ctx) → codes[]],      // V5 hook: Stream 4 planner rules (codes start with "P")
// }
import { RISK, riskTopicsIn, VISITED, AI_WORDS, DARK, URL_RE, SCRIPT, LOCALE_SCRIPTS, numberTokens, CJK_NUMERIC, numberWordTokens, wordClaims, WEEK } from './patterns.mjs';

export const LOCALES = ['th', 'en', 'zh', 'ru', 'ko', 'ja', 'hi', 'he', 'ar'];
export const RISK_TOPICS = ['none', ...Object.keys(RISK), 'money', 'transport'];
export const ACTION_TYPES = ['save_to_trip', 'open_map', 'book'];
export const DEFAULT_LIMITS = { maxBlocks: 12, maxBlockChars: 1200, maxToolRounds: 6, maxPlaces: 20, maxUnknowns: 10 };
export const DEFAULT_ALLOW = ['thailandaddict.com'];

/** Every code the validator can emit, with what the gateway does about it. */
export const CODES = {
  V1_NOT_IN_DB: { rule: 'V1', action: 'drop' }, V1_CLOSED: { rule: 'V1', action: 'drop' },
  V2_UNSEEN_CITE: { rule: 'V2', action: 'drop' }, V2_UNSEEN_ACTION: { rule: 'V2', action: 'drop' },
  V3_UNSOURCED_NUMBER: { rule: 'V3', action: 'drop' }, V3_CJK_NUMERAL: { rule: 'V3', action: 'drop' },
  V3_UNSOURCED_CLAIM: { rule: 'V3', action: 'drop' },
  V4_RISK_UNGUIDED: { rule: 'V4', action: 'fallback' }, V4_GUIDE_UNUSABLE: { rule: 'V4', action: 'fallback' },
  V4_NO_OFFICIAL_LINK: { rule: 'V4', action: 'fallback' },
  V6_URL_STRIPPED: { rule: 'V6', action: 'strip' },
  V7_WRONG_LANG: { rule: 'V7', action: 'drop' }, V7_THAI_LEAK: { rule: 'V7', action: 'drop' },
  V8_VISITED_CLAIM: { rule: 'V8', action: 'drop' }, V8_AI_WORD: { rule: 'V8', action: 'drop' }, V8_DARK_PATTERN: { rule: 'V8', action: 'drop' },
  V9_SHAPE: { rule: 'V9', action: 'fallback' }, V9_TOO_MANY_TOOL_ROUNDS: { rule: 'V9', action: 'fallback' },
  EMPTY_AFTER_CHECKS: { rule: 'V9', action: 'fallback' },
};
const REPAIRABLE_RULES = new Set(['V2', 'V3', 'V7', 'V8']);

const code = (c, where, detail) => ({ code: c, rule: CODES[c]?.rule ?? c.split('_')[0], action: CODES[c]?.action ?? 'drop', where, ...(detail ? { detail } : {}) });

// ── V9 shape (checked first: everything else assumes it) ──────────────────────
function shapeErrors(a, ctx, limits) {
  const e = [];
  const isStrArr = (x) => Array.isArray(x) && x.every((v) => typeof v === 'string');
  if (!a || typeof a !== 'object' || Array.isArray(a)) return ['answer is not an object'];
  const allowed = ['lang', 'blocks', 'places', 'unknowns', 'riskTopic', 'actions'];
  for (const k of Object.keys(a)) if (!allowed.includes(k)) e.push(`unexpected key "${k}"`);
  for (const k of allowed) if (!(k in a)) e.push(`missing "${k}"`);
  if (!LOCALES.includes(a.lang)) e.push('lang not one of the 9 locales');
  else if (ctx.lang && a.lang !== ctx.lang) e.push(`lang "${a.lang}" ≠ requested "${ctx.lang}"`);
  if (!Array.isArray(a.blocks) || a.blocks.length === 0 || a.blocks.length > limits.maxBlocks) e.push(`blocks must be 1..${limits.maxBlocks}`);
  else a.blocks.forEach((b, i) => {
    if (!b || typeof b !== 'object' || Array.isArray(b)) { e.push(`blocks[${i}] not an object`); return; }
    for (const k of Object.keys(b)) if (!['text', 'cites'].includes(k)) e.push(`blocks[${i}] unexpected key "${k}"`);
    if (typeof b.text !== 'string' || !b.text.trim()) e.push(`blocks[${i}].text empty`);
    else if (b.text.length > limits.maxBlockChars) e.push(`blocks[${i}].text longer than ${limits.maxBlockChars}`);
    if (!isStrArr(b.cites)) e.push(`blocks[${i}].cites must be string[]`);
  });
  if (!isStrArr(a.places) || a.places.length > limits.maxPlaces) e.push('places must be string[]');
  if (!isStrArr(a.unknowns) || a.unknowns.length > limits.maxUnknowns) e.push('unknowns must be string[]');
  if (!RISK_TOPICS.includes(a.riskTopic)) e.push(`riskTopic must be one of ${RISK_TOPICS.join('|')}`);
  if (!Array.isArray(a.actions)) e.push('actions must be an array');
  else a.actions.forEach((x, i) => {
    if (!x || typeof x !== 'object' || !ACTION_TYPES.includes(x.type) || typeof x.placeId !== 'string' || Object.keys(x).some((k) => !['type', 'placeId'].includes(k)))
      e.push(`actions[${i}] must be {type:${ACTION_TYPES.join('|')}, placeId}`);
  });
  return e;
}

// ── helpers ───────────────────────────────────────────────────────────────────
const placeOfCite = (cite) => {
  if (cite.startsWith('place:')) return cite.slice(6);
  if (cite.startsWith('fact:')) return cite.slice(5).split('/')[0];
  return null;
};
function collectLeaves(v, out) {
  if (v == null) return out;
  if (typeof v === 'number') out.push(String(v));
  else if (typeof v === 'string') out.push(v);
  else if (Array.isArray(v)) v.forEach((x) => collectLeaves(x, out));
  else if (typeof v === 'object') Object.values(v).forEach((x) => collectLeaves(x, out));
  return out;
}
/** Tokens a block may use = numbers found anywhere in the records it cites. A clock time also allows its hour
 *  alone (24h and 12h): "เปิด 8 โมง" / "opens at 5 pm" for 08:00 / 17:00. */
function allowedTokens(cites, seen) {
  const ok = new Set();
  for (const c of cites) {
    const rec = seen[c];
    if (!rec) continue;
    for (const leaf of collectLeaves(rec, [])) for (const t of numberTokens(leaf)) {
      ok.add(t);
      if (t.startsWith('time:')) { const h = +t.slice(5, 7); ok.add('num:' + h); ok.add('num:' + (h % 12 || 12)); }
      if (t === 'time:24:00') ok.add('time:00:00');   // "เที่ยงคืน" / "midnight" for a 24:00 close
    }
  }
  return ok;
}
/** Facts a block cites, by field: fact:<placeId>/<field> → value (record.value, or the record itself). */
function citedFacts(cites, seen, fieldRe) {
  const out = [];
  for (const c of cites) {
    if (!c.startsWith('fact:') || !seen[c]) continue;
    const field = c.slice(5).split('/').slice(1).join('/');
    if (fieldRe.test(field)) out.push(seen[c].value ?? seen[c]);
  }
  return out;
}
/** Days a weekly-hours value is open: union of weekly[].d minus closedDays. */
function openDays(v) {
  const days = new Set((Array.isArray(v?.weekly) ? v.weekly : []).flatMap((x) => (Array.isArray(x.d) ? x.d : [])));
  for (const d of Array.isArray(v?.closedDays) ? v.closedDays : []) days.delete(d);
  return days;
}
/** Does a fact this block cites back a claim written without digits? (V3 words) */
function claimBacked(claim, cites, seen) {
  const hours = citedFacts(cites, seen, /^(?:hours|openingHours)$/i).filter((v) => Array.isArray(v?.weekly));
  switch (claim.kind) {
    case 'free': {
      // free = EVERY listed entry price is 0. "Free for children" is not "free"; a null price is unknown, not 0.
      return citedFacts(cites, seen, /^(?:price|entry|fee|admission)/i).some((v) => {
        const e = v?.entry && typeof v.entry === 'object' ? v.entry : null;
        const vals = e ? Object.entries(e).filter(([k]) => k !== 'note').map(([, x]) => x) : [];
        return (vals.length > 0 && vals.every((x) => x === 0)) || (v?.min === 0 && v?.max === 0);
      });
    }
    case 'daily': return hours.some((v) => WEEK.every((d) => openDays(v).has(d)));
    case 'allday': return hours.some((v) => v.weekly.length > 0 && v.weekly.every((x) => x.open === '00:00' && /^(?:24:00|23:59)$/.test(x.close)));
    case 'open': return claim.days.length > 0 && hours.some((v) => claim.days.every((d) => openDays(v).has(d)));
    case 'closed': return claim.days.length > 0 && hours.some((v) => claim.days.every((d) => !openDays(v).has(d)));
    case 'closed-any': return hours.some((v) => openDays(v).size < 7);
    default: return false;   // closed-other (holidays, Buddhist days): no fact field holds it yet → never backed
  }
}
function hostOf(url) {
  const u = url.replace(/^https?:\/\//i, '').replace(/^www\./i, '');
  return u.split(/[/?#:]/)[0].toLowerCase();
}
function domainAllowed(host, allow) {
  if (host.endsWith('.go.th') || host === 'go.th') return true;
  return allow.some((d) => host === d || host.endsWith('.' + d));
}
function count(re, str) { return (str.match(re) || []).length; }

// ── per-block text rules (V3, V6, V7, V8) ─────────────────────────────────────
function checkText(block, i, ctx, codes) {
  const where = `blocks[${i}]`;
  let text = block.text;
  let drop = false;

  // V6 — strip URLs that are not ours / not official (the model never writes links; the app builds them)
  text = text.replace(URL_RE, (m) => {
    if (domainAllowed(hostOf(m), ctx.allowDomains)) return m;
    codes.push(code('V6_URL_STRIPPED', where, hostOf(m)));
    return '';
  }).replace(/[ \t]{2,}/g, ' ').trim();

  // V3 — every number must exist in a record this block cites
  const ok = allowedTokens(block.cites, ctx.seen);
  const bad = [...new Set([...numberTokens(text), ...numberWordTokens(text)])].filter((t) => !ok.has(t));
  if (bad.length) { codes.push(code('V3_UNSOURCED_NUMBER', where, bad.join(' '))); drop = true; }
  if (CJK_NUMERIC.test(text)) { codes.push(code('V3_CJK_NUMERAL', where)); drop = true; }
  // V3 words — "free", "open daily", "closed Mondays": checked against the hours/price facts this block cites
  const unbacked = wordClaims(text).filter((c) => !claimBacked(c, block.cites, ctx.seen));
  if (unbacked.length) { codes.push(code('V3_UNSOURCED_CLAIM', where, [...new Set(unbacked.map((c) => c.kind))].join(' '))); drop = true; }

  // V7 — language/script
  const lang = ctx.lang;
  let probe = text;
  if (lang !== 'th') {
    // Thai is allowed only as the exact Thai name of a place this block cites ("show the driver")
    for (const c of block.cites) { const n = ctx.seen[c]?.nameTh; if (n) probe = probe.split(n).join(' '); }
    if (count(SCRIPT.Thai, probe)) { codes.push(code('V7_THAI_LEAK', where)); drop = true; }
  }
  const want = LOCALE_SCRIPTS[lang] || [];
  const target = want.reduce((n, sc) => n + count(SCRIPT[sc], probe), 0);
  const first = count(SCRIPT[want[0]], probe);
  const foreign = Object.keys(SCRIPT).filter((sc) => sc !== 'Latin' && sc !== 'Thai' && !want.includes(sc))
    .reduce((n, sc) => n + count(SCRIPT[sc], probe), 0);
  if (first === 0 || foreign > 0.15 * Math.max(target, 1)) { codes.push(code('V7_WRONG_LANG', where, `${lang}: target ${target}, other ${foreign}`)); drop = true; }

  // V8 — banned wording
  if (VISITED.some((re) => re.test(text))) { codes.push(code('V8_VISITED_CLAIM', where)); drop = true; }
  if (AI_WORDS.test(text)) { codes.push(code('V8_AI_WORD', where)); drop = true; }
  for (const d of DARK) if (d.re.test(text)) { codes.push(code('V8_DARK_PATTERN', where, d.id)); drop = true; }

  return { text, drop };
}

/**
 * Text rules alone (V3 V6 V7 V8, plus a V4 risk flag) for AI prose that cites nothing — e.g. the planner's
 * note/title/summary/tips in worker.js /api/plan. With no cites, ANY number, time or price is unsourced.
 *   checkFreeText('เปิด 8 โมง', { lang: 'th' }) → { ok:false, codes:['V3_UNSOURCED_NUMBER'], text }
 * `text` is the string after V6 stripped links; callers should drop the whole string when ok is false.
 */
export function checkFreeText(text, { lang = 'th', allowDomains = DEFAULT_ALLOW, seen = {}, cites = [] } = {}) {
  const codes = [];
  const r = checkText({ text: String(text ?? ''), cites }, 0, { lang, seen, allowDomains }, codes);
  const risk = riskTopicsIn(r.text);
  const all = codes.map((c) => c.code);
  if (risk.length) all.push('V4_RISK_UNGUIDED');
  return { ok: all.length === 0, codes: [...new Set(all)], text: r.text, risk };
}

// ── main ──────────────────────────────────────────────────────────────────────
export function validate(answer, ctxIn = {}) {
  const ctx = {
    lang: ctxIn.lang, seen: ctxIn.seen || {}, db: ctxIn.db || { getPlace: () => null },
    toolRounds: ctxIn.toolRounds ?? 0, allowDomains: ctxIn.allowDomains || DEFAULT_ALLOW,
    extraRules: ctxIn.extraRules || [],
  };
  const limits = { ...DEFAULT_LIMITS, ...(ctxIn.limits || {}) };
  const codes = [];
  const done = (out, fallback) => ({
    ok: codes.length === 0, codes, answer: fallback ? null : out, fallback: fallback || null,
    repairable: !fallback && codes.length > 0 && codes.every((c) => REPAIRABLE_RULES.has(c.rule)),
  });

  // V9
  const shape = shapeErrors(answer, ctx, limits);
  if (shape.length) { codes.push(code('V9_SHAPE', 'answer', shape.join('; '))); return done(null, 'structure'); }
  if (ctx.toolRounds > limits.maxToolRounds) { codes.push(code('V9_TOO_MANY_TOOL_ROUNDS', 'answer', String(ctx.toolRounds))); return done(null, 'structure'); }
  if (!ctx.lang) ctx.lang = answer.lang;

  const a = JSON.parse(JSON.stringify(answer));

  // V1 — every place exists in the DB and is not closed (asked of the DB, never of `seen`)
  const badPlaces = new Map();
  const ids = new Set([...a.places, ...a.actions.map((x) => x.placeId), ...a.blocks.flatMap((b) => b.cites.map(placeOfCite).filter(Boolean))]);
  for (const id of ids) {
    const p = ctx.db.getPlace(id);
    if (!p) badPlaces.set(id, 'V1_NOT_IN_DB');
    else if (p.status === 'closed') badPlaces.set(id, 'V1_CLOSED');
  }
  for (const [id, c] of badPlaces) codes.push(code(c, `place:${id}`));
  a.places = a.places.filter((id) => !badPlaces.has(id));

  // V2 — actions must point at a place a tool returned
  a.actions = a.actions.filter((x, i) => {
    if (badPlaces.has(x.placeId)) return false;
    if (!ctx.seen['place:' + x.placeId]) { codes.push(code('V2_UNSEEN_ACTION', `actions[${i}]`, x.placeId)); return false; }
    return true;
  });

  // per block: V1 (cites a bad place) → V2 (cites unseen id) → text rules
  const kept = [];
  const riskBlocks = [];
  a.blocks.forEach((b, i) => {
    const where = `blocks[${i}]`;
    if (b.cites.some((c) => badPlaces.has(placeOfCite(c)))) return;
    const unseen = b.cites.filter((c) => !ctx.seen[c]);
    if (unseen.length) { codes.push(code('V2_UNSEEN_CITE', where, unseen.join(' '))); return; }
    const { text, drop } = checkText(b, i, ctx, codes);
    if (drop || !text) return;
    const topics = riskTopicsIn(text);
    if (topics.length) riskBlocks.push({ i, b, topics });
    kept.push({ ...b, text });
  });

  // V4 — risky topics only from checked guidance with an official link
  const declared = a.riskTopic !== 'none';
  if (declared || riskBlocks.length) {
    const guideCites = new Set(kept.flatMap((b) => b.cites).filter((c) => c.startsWith('guide:')));
    for (const { i, b } of riskBlocks) if (!b.cites.some((c) => c.startsWith('guide:'))) codes.push(code('V4_RISK_UNGUIDED', `blocks[${i}]`));
    if (declared && guideCites.size === 0) codes.push(code('V4_RISK_UNGUIDED', 'answer', a.riskTopic));
    for (const g of guideCites) {
      const rec = ctx.seen[g];
      if (!rec?.usable) codes.push(code('V4_GUIDE_UNUSABLE', g));
      else if (!rec.officialLinks?.length && !ctx.seen[g.split('#')[0]]?.officialLinks?.length) codes.push(code('V4_NO_OFFICIAL_LINK', g));
    }
    if (codes.some((c) => c.rule === 'V4')) return done(null, 'risk');
  }

  // V5 — planner rules from Stream 4 (and any later product rule), same code format
  const out = { ...a, blocks: kept };
  for (const rule of ctx.extraRules) {
    for (const c of rule(out, ctx) || []) {
      codes.push({ action: 'drop', ...c, rule: c.rule || 'V5' });
      if (c.action === 'fallback') return done(null, 'structure');
    }
  }

  if (out.blocks.length === 0) { codes.push(code('EMPTY_AFTER_CHECKS', 'answer')); return done(null, 'empty'); }
  return done(out, null);
}
