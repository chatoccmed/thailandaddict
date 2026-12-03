#!/usr/bin/env node
// node _internal/ai/cost/test.mjs → exit 0 when all pass. No API calls.
import { usdFor, worstCaseUsd, spendDecision, monthAlerts, logRow, PRICES, LIMITS } from './cost.mjs';

let fails = 0;
const check = (name, cond, extra = '') => { if (!cond) fails++; console.log(`${cond ? '✓' : '✗'} ${name}${cond ? '' : '  ' + extra}`); };
const near = (a, b) => Math.abs(a - b) < 1e-9;
const throws = (fn, re) => { try { fn(); return false; } catch (e) { return re.test(e.message); } };

// §5.1 "1 concierge message": cache read ~14k · new input ~4.5k · output ~700
const msg = { input_tokens: 4500, cache_read_input_tokens: 14000, cache_creation_input_tokens: 0, output_tokens: 700 };
check('Opus 5.5 concierge message = $0.0348 (§5.1 ≈ $0.04)', near(usdFor('claude-opus-5-5', msg), 0.0348), usdFor('claude-opus-5-5', msg));
check('Sonnet 5.5 concierge message = $0.0174 (§5.1 ≈ $0.02)', near(usdFor('claude-sonnet-5-5', msg), 0.0174), usdFor('claude-sonnet-5-5', msg));
check('Haiku 5.5 concierge message = $0.00094 (§5.1 ≈ $0.001)', near(usdFor('claude-haiku-5-5', msg), 0.00094), usdFor('claude-haiku-5-5', msg));
check('cache write 5m = 1.25× input', near(usdFor('claude-opus-5-5', { cache_creation_input_tokens: 6000 }), 0.03));
check('cache write 1h = 2× input', near(usdFor('claude-opus-5-5', { cache_creation_input_tokens: 6000 }, { cacheTtl: '1h' }), 0.048));
check('cache_creation breakdown wins over cacheTtl', near(usdFor('claude-opus-5-5', { cache_creation_input_tokens: 6000, cache_creation: { ephemeral_5m_input_tokens: 2000, ephemeral_1h_input_tokens: 4000 } }), (2000 * 1.25 + 4000 * 2) * 4 / 1e6));
check('Batch API halves the price', near(usdFor('claude-opus-5-5', msg, { batch: true }), 0.0174));
check('Haiku prompt > 100K uses the higher tier', near(usdFor('claude-haiku-5-5', { input_tokens: 150000, output_tokens: 1000 }), 0.0775), usdFor('claude-haiku-5-5', { input_tokens: 150000, output_tokens: 1000 }));
check('Haiku prompt = 100K stays on the lower tier', near(usdFor('claude-haiku-5-5', { input_tokens: 100000 }), 0.01));
check('unknown model throws (never guess a price)', throws(() => usdFor('claude-opus-9', msg), /no price/));
check('worst case ≥ any real cost for that prompt/max', worstCaseUsd('claude-opus-5-5', { promptTokens: 18500, maxTokens: 8000 }) >= usdFor('claude-opus-5-5', { input_tokens: 18500, output_tokens: 8000 }));

// daily cap — fail closed
check('allow under the cap', spendDecision({ spentTodayUsd: 1, estimateUsd: 0.1 }).allow === true);
check('deny over the cap', spendDecision({ spentTodayUsd: 2.5, estimateUsd: 0.2 }).reason === 'daily-cap');
check('reserved in-flight calls count', spendDecision({ spentTodayUsd: 2, reservedUsd: 0.55, estimateUsd: 0.1 }).reason === 'daily-cap');
check('counter unavailable → deny (fail closed)', spendDecision({ spentTodayUsd: null, estimateUsd: 0.01 }).reason === 'counter-unavailable');
check('NaN counter → deny', spendDecision({ spentTodayUsd: NaN, estimateUsd: 0.01 }).allow === false);
check('kill switch → deny', spendDecision({ spentTodayUsd: 0, estimateUsd: 0, killSwitch: true }).reason === 'kill-switch');
check('alerts at 50 % and 80 % of $100', JSON.stringify(monthAlerts(49)) === '[]' && JSON.stringify(monthAlerts(50)) === '[0.5]' && JSON.stringify(monthAlerts(81)) === '[0.5,0.8]');

// limits are consistent with the owner's budget
check('split adds up to the monthly budget', LIMITS.split.evalUsd + LIMITS.split.liveUsd === LIMITS.monthlyUsd);
check('daily cap × 31 days stays under the monthly budget', LIMITS.dailyLiveUsd * 31 <= LIMITS.monthlyUsd);
check('prices file names its source and date', PRICES.source && /^\d{4}-\d{2}-\d{2}$/.test(PRICES.checkedAt));

// log row: codes and numbers only
const row = { ts: '2026-12-03T14:00:00Z', route: 'concierge', model: 'claude-opus-5-5', effort: 'low', input_tokens: 4500, cache_read: 14000, cache_write: 0,
  output_tokens: 700, usd: 0.0348, validator_codes: ['V3_UNSOURCED_NUMBER'], fallback_used: null, lang: 'th', tripId: 't_a1b2c3d4', latency_ms: 2300, batch: false, tool_rounds: 2 };
check('a valid row passes', !throws(() => logRow(row), /./));
check('chat text field rejected', throws(() => logRow({ ...row, text: 'ร้านไหนอร่อย' }), /not allowed/));
check('IP field rejected', throws(() => logRow({ ...row, ip: '1.2.3.4' }), /not allowed/));
check('location field rejected', throws(() => logRow({ ...row, lat: 18.7 }), /not allowed/));
check('free text smuggled into validator_codes rejected', throws(() => logRow({ ...row, validator_codes: ['user asked about Wat Phumin'] }), /codes/));
check('email as tripId rejected', throws(() => logRow({ ...row, tripId: 'someone@example.com' }), /pseudonym/));
check('unknown route rejected', throws(() => logRow({ ...row, route: 'chat-free' }), /route/));
check('missing field rejected', throws(() => { const r = { ...row }; delete r.usd; logRow(r); }, /usd/));

console.log(fails ? `\n${fails} FAILED` : '\nALL PASS');
process.exit(fails ? 1 : 0);
