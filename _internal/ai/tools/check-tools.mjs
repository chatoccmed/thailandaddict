#!/usr/bin/env node
// Checks the AI tool contracts in this folder (Stream 5).
//   node _internal/ai/tools/check-tools.mjs          → exit 0 when every tool is valid, 1 otherwise
//   node _internal/ai/tools/check-tools.mjs --self-test  → proves each rule turns red on a broken copy
//
// Rules come from the Claude API structured-outputs limits (claude-api skill, tool-use-concepts.md
// "JSON Schema Limitations", read 2026-12-03): strict tools need additionalProperties:false on every
// object, and numeric/string/array constraints are not supported → we enforce bounds in gateway code.
import fs from 'node:fs';
import path from 'node:path';

const DIR = import.meta.dirname;
const LOCALES = ['th', 'en', 'zh', 'ru', 'ko', 'ja', 'hi', 'he', 'ar'];
const UNSUPPORTED = ['minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum', 'multipleOf',
  'minLength', 'maxLength', 'pattern', 'minItems', 'maxItems', 'uniqueItems', 'minProperties', 'maxProperties'];

function walk(schema, where, errs, { input }) {
  if (!schema || typeof schema !== 'object') return;
  if (schema.$ref) errs.push(`${where}: $ref not used here (recursive schemas are not supported)`);
  if (input) for (const k of UNSUPPORTED) if (k in schema) errs.push(`${where}: "${k}" is not supported in strict schemas — enforce it in gateway code`);
  if (schema.type === 'object') {
    if (schema.additionalProperties !== false) errs.push(`${where}: object without additionalProperties:false`);
    const props = schema.properties || {};
    for (const r of schema.required || []) if (!(r in props)) errs.push(`${where}: required "${r}" is not a property`);
    for (const [k, v] of Object.entries(props)) walk(v, `${where}.${k}`, errs, { input });
  }
  if (schema.items) walk(schema.items, `${where}[]`, errs, { input });
  for (const k of ['anyOf', 'allOf', 'oneOf']) for (const [i, s] of (schema[k] || []).entries()) walk(s, `${where}.${k}[${i}]`, errs, { input });
  if (schema.enum && input && schema.enum.length === 9 && schema.enum.includes('th') && schema.enum.join() !== LOCALES.join())
    errs.push(`${where}: language enum must be exactly ${LOCALES.join(',')}`);
}

export function checkTool(def, file) {
  const errs = [];
  const base = file ? path.basename(file, '.json') : def?.tool?.name;
  if (def.schema !== 'ai-tool/1') errs.push('schema must be "ai-tool/1"');
  const t = def.tool || {};
  if (!/^[a-z][a-z_]{2,63}$/.test(t.name || '')) errs.push('tool.name must be snake_case');
  if (file && t.name !== base) errs.push(`tool.name "${t.name}" must equal the file name "${base}"`);
  if (t.strict !== true) errs.push('tool.strict must be true');
  if (!t.description || t.description.length < 80) errs.push('tool.description too short (the model relies on it)');
  if (t.input_schema?.type !== 'object') errs.push('input_schema must be an object');
  walk(t.input_schema, 'input', errs, { input: true });
  if (!def.returns) errs.push('returns schema missing');
  else walk(def.returns, 'returns', errs, { input: false });
  if (!Array.isArray(def.backedBy) || !def.backedBy.length) errs.push('backedBy must name the API v1 endpoint(s)');
  // Every result that can be quoted must carry something citable.
  const ret = JSON.stringify(def.returns || {});
  if (!/"(cite|factId|guideId)"/.test(ret) && t.name !== 'booking_options') errs.push('returns has no cite/factId/guideId — the validator could not check citations');
  if (/"href"|"url"\s*:\s*\{[^}]*"description":"[^"]*link to book/i.test(ret)) errs.push('returns must not hand booking links to the model');
  return errs;
}

export function loadTools() {
  return fs.readdirSync(DIR).filter((f) => f.endsWith('.json')).sort()
    .map((f) => ({ file: path.join(DIR, f), def: JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')) }));
}

/** The array to pass as `tools` to the Messages API: fixed order (cache prefix must not change). */
export function apiTools() {
  return loadTools().map(({ def }) => def.tool);
}

function selfTest() {
  const ref = loadTools().find((t) => t.def.tool.name === 'search_places');
  const good = ref.def;
  const clone = () => JSON.parse(JSON.stringify(good));
  const cases = [
    ['strict missing', (d) => { delete d.tool.strict; }, /strict/],
    ['additionalProperties missing', (d) => { delete d.tool.input_schema.additionalProperties; }, /additionalProperties/],
    ['nested additionalProperties missing', (d) => { const n = d.tool.input_schema.properties.near.anyOf[0]; delete n.additionalProperties; }, /near.*additionalProperties/],
    ['unsupported maximum', (d) => { d.tool.input_schema.properties.near.anyOf[0].properties.radiusM.maximum = 50000; }, /"maximum"/],
    ['unsupported maxLength', (d) => { d.tool.input_schema.properties.query.maxLength = 200; }, /"maxLength"/],
    ['required not a property', (d) => { d.tool.input_schema.required.push('ghost'); }, /ghost/],
    ['wrong locale list', (d) => { d.tool.input_schema.properties.lang.enum = ['th', 'en', 'zh', 'ru', 'ko', 'ja', 'hi', 'he', 'fr']; }, /language enum/],
    ['no citable id', (d) => { d.returns = { type: 'object', properties: { x: { type: 'string' } }, required: ['x'], additionalProperties: false }; }, /cite/],
    ['name ≠ file', (d) => { d.tool.name = 'search_place'; }, /file name/],
    ['no backedBy', (d) => { d.backedBy = []; }, /backedBy/],
  ];
  let bad = 0;
  if (checkTool(good, ref.file).length) { console.log('✗ the unmodified tool is already red'); bad++; }
  for (const [name, mutate, want] of cases) {
    const d = clone(); mutate(d);
    const errs = checkTool(d, ref.file);
    const hit = errs.some((e) => want.test(e));
    console.log(`${hit ? '✓' : '✗'} red on: ${name}${hit ? '' : '  (got: ' + JSON.stringify(errs) + ')'}`);
    if (!hit) bad++;
  }
  return bad;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (process.argv.includes('--self-test')) process.exit(selfTest() ? 1 : 0);
  const tools = loadTools();
  let n = 0;
  const names = new Set();
  for (const { file, def } of tools) {
    const errs = checkTool(def, file);
    if (names.has(def.tool?.name)) errs.push('duplicate tool name');
    names.add(def.tool?.name);
    console.log(`${errs.length ? '✗' : '✓'} ${path.basename(file)}${errs.map((e) => '\n    - ' + e).join('')}`);
    n += errs.length;
  }
  console.log(`${tools.length} tools · ${n} problems`);
  process.exit(n ? 1 : 0);
}
