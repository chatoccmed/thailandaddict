// AI cost accounting (Stream 5) — pure functions, no I/O except reading the two JSON files next to this one.
// STREAM-5-ai.md §5.4 (cost control) · §5.5 (one log row per call) · §5.6 (owner budget $100/month)
//
//   usdFor(model, usage, { batch, cacheTtl })  → USD for one API response, from response.usage
//   worstCaseUsd(model, { promptTokens, maxTokens })  → what to RESERVE before a call (cap can't be overshot)
//   spendDecision({ spentTodayUsd, reservedUsd, estimateUsd })  → { allow, reason }  — fail-closed
//   monthAlerts(spentMonthUsd)  → thresholds crossed (50 %, 80 %)
//   logRow(fields)  → the one row we keep per call; throws on any field that could hold chat text or a person
import fs from 'node:fs';
import path from 'node:path';

const here = import.meta.dirname;
export const PRICES = JSON.parse(fs.readFileSync(path.join(here, 'prices.json'), 'utf8'));
export const LIMITS = JSON.parse(fs.readFileSync(path.join(here, 'limits.json'), 'utf8'));
const M = 1_000_000;

function priceRow(model) {
  const p = PRICES.models[model];
  if (!p) throw new Error(`no price for model "${model}" — add it to prices.json (never guess a price)`);
  return p;
}

/**
 * @param usage Anthropic `response.usage`: input_tokens (uncached remainder), cache_creation_input_tokens,
 *              cache_read_input_tokens, output_tokens (includes thinking), optional cache_creation
 *              {ephemeral_5m_input_tokens, ephemeral_1h_input_tokens} breakdown [ต้องยืนยัน the field names on a real response].
 * Model = the model that SERVED the response (response.model), so a server-side fallback is priced at the
 * fallback model's rates. Mixed-billing details for mid-stream refusals are not modelled yet [ต้องยืนยัน].
 */
export function usdFor(model, usage, { batch = false, cacheTtl = '5m' } = {}) {
  const p = priceRow(model);
  const inp = usage.input_tokens || 0;
  const cr = usage.cache_read_input_tokens || 0;
  const cw = usage.cache_creation_input_tokens || 0;
  const out = usage.output_tokens || 0;
  const prompt = inp + cr + cw;
  const tier = p.longPrompt && prompt > p.longPrompt.aboveTokens ? { ...p, ...p.longPrompt } : p;
  const mult = PRICES.cacheWriteMultiplier;
  let cwUsd;
  const br = usage.cache_creation;
  if (br && (br.ephemeral_5m_input_tokens != null || br.ephemeral_1h_input_tokens != null)) {
    cwUsd = ((br.ephemeral_5m_input_tokens || 0) * mult['5m'] + (br.ephemeral_1h_input_tokens || 0) * mult['1h']) * tier.input / M;
  } else {
    cwUsd = cw * (mult[cacheTtl] ?? mult['5m']) * tier.input / M;
  }
  let usd = (inp * tier.input + cr * tier.cacheRead + out * tier.output) / M + cwUsd;
  if (batch) usd *= PRICES.batchDiscount;
  return Math.round(usd * 1e6) / 1e6;
}

/** Upper bound before the call: whole prompt uncached at the 1h write price + every allowed output token. */
export function worstCaseUsd(model, { promptTokens, maxTokens }) {
  const p = priceRow(model);
  const tier = p.longPrompt && promptTokens > p.longPrompt.aboveTokens ? { ...p, ...p.longPrompt } : p;
  return Math.round((promptTokens * tier.input * PRICES.cacheWriteMultiplier['1h'] + maxTokens * tier.output) / M * 1e6) / 1e6;
}

/**
 * Daily kill switch. The counter must be exact (Durable Object / atomic counter — NOT KV, whose edge cache
 * lags ~60 s and lets bursts through). Anything unknown → deny: money fails CLOSED, unlike the old rate
 * limiter in worker.js which fails open.
 */
export function spendDecision({ spentTodayUsd, reservedUsd = 0, estimateUsd, dailyCapUsd = LIMITS.dailyLiveUsd, killSwitch = false }) {
  const num = (x) => typeof x === 'number' && Number.isFinite(x) && x >= 0;
  if (killSwitch) return { allow: false, reason: 'kill-switch' };
  if (!num(spentTodayUsd) || !num(reservedUsd) || !num(estimateUsd) || !num(dailyCapUsd)) return { allow: false, reason: 'counter-unavailable' };
  if (spentTodayUsd + reservedUsd + estimateUsd > dailyCapUsd) return { allow: false, reason: 'daily-cap' };
  return { allow: true, reason: 'ok' };
}

export function monthAlerts(spentMonthUsd, budgetUsd = LIMITS.monthlyUsd) {
  return LIMITS.alertAt.filter((t) => spentMonthUsd >= t * budgetUsd);
}

// ── the log row (§5.5): codes and numbers only ────────────────────────────────
export const ROUTES = Object.keys(LIMITS.routes).concat(['eval']);
const ROW_FIELDS = {
  ts: 'string', route: 'string', model: 'string', effort: 'string',
  input_tokens: 'number', cache_read: 'number', cache_write: 'number', output_tokens: 'number',
  usd: 'number', validator_codes: 'array', fallback_used: 'string|null', lang: 'string',
  tripId: 'string|null', latency_ms: 'number', batch: 'boolean', tool_rounds: 'number',
};
const CODE_RE = /^[A-Z][A-Z0-9_]{1,40}$/;
const TRIP_RE = /^t_[A-Za-z0-9]{8,32}$/;   // pseudonymous trip id, never a name/email/booking ref

export function logRow(f) {
  for (const k of Object.keys(f)) if (!(k in ROW_FIELDS)) throw new Error(`log row: field "${k}" is not allowed (no chat text, no IP, no location, no user ids)`);
  for (const [k, t] of Object.entries(ROW_FIELDS)) {
    const v = f[k];
    const okType = t === 'array' ? Array.isArray(v) : t.split('|').some((tt) => (tt === 'null' ? v === null : typeof v === tt));
    if (!okType) throw new Error(`log row: "${k}" must be ${t}`);
  }
  if (!ROUTES.includes(f.route)) throw new Error(`log row: unknown route "${f.route}"`);
  if (!PRICES.models[f.model]) throw new Error(`log row: unknown model "${f.model}"`);
  if (!f.validator_codes.every((c) => typeof c === 'string' && CODE_RE.test(c))) throw new Error('log row: validator_codes must be codes like V3_UNSOURCED_NUMBER, not text');
  if (f.tripId !== null && !TRIP_RE.test(f.tripId)) throw new Error('log row: tripId must be a pseudonym t_xxxxxxxx');
  if (!['th', 'en', 'zh', 'ru', 'ko', 'ja', 'hi', 'he', 'ar'].includes(f.lang)) throw new Error('log row: lang');
  if (!/^\d{4}-\d{2}-\d{2}T/.test(f.ts)) throw new Error('log row: ts must be ISO');
  return Object.fromEntries(Object.keys(ROW_FIELDS).map((k) => [k, f[k]]));
}
