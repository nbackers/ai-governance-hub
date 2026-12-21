/**
 * Strict output validation. Agents have a strict JSON schema in Foundry; code checks the output again
 * against the same schema file, plus length limits strict mode may not enforce.
 *
 * A small validator for the subset of JSON Schema the hub uses: type (string or list), enum,
 * properties, required, additionalProperties false, items, minItems, maxItems, minLength,
 * maxLength, pattern, minimum, maximum.
 */

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SCHEMA_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'foundry', 'schemas');

export function loadSchema(name) {
  return JSON.parse(readFileSync(join(SCHEMA_DIR, `${name}.schema.json`), 'utf8'));
}

const typeOf = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : Number.isInteger(v) ? 'integer' : typeof v);

function matchesType(v, t) {
  const actual = typeOf(v);
  if (t === 'number') return actual === 'number' || actual === 'integer';
  return actual === t;
}

export function validate(schema, value, path = '$', errors = []) {
  if (schema.type) {
    const types = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (!types.some((t) => matchesType(value, t))) {
      errors.push(`${path}: expected ${types.join(' or ')}, got ${typeOf(value)}`);
      return errors;
    }
  }
  if (schema.enum && !schema.enum.includes(value)) errors.push(`${path}: "${value}" is not one of ${schema.enum.join(', ')}`);
  if (typeof value === 'string') {
    if (schema.minLength !== undefined && value.length < schema.minLength) errors.push(`${path}: shorter than ${schema.minLength}`);
    if (schema.maxLength !== undefined && value.length > schema.maxLength) errors.push(`${path}: longer than ${schema.maxLength}`);
    if (schema.pattern && !new RegExp(schema.pattern).test(value)) errors.push(`${path}: does not match ${schema.pattern}`);
  }
  if (typeof value === 'number') {
    if (schema.minimum !== undefined && value < schema.minimum) errors.push(`${path}: below ${schema.minimum}`);
    if (schema.maximum !== undefined && value > schema.maximum) errors.push(`${path}: above ${schema.maximum}`);
  }
  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) errors.push(`${path}: fewer than ${schema.minItems} items`);
    if (schema.maxItems !== undefined && value.length > schema.maxItems) errors.push(`${path}: more than ${schema.maxItems} items`);
    if (schema.items) value.forEach((item, i) => validate(schema.items, item, `${path}[${i}]`, errors));
  }
  if (typeOf(value) === 'object') {
    const props = schema.properties ?? {};
    for (const r of schema.required ?? []) if (!(r in value)) errors.push(`${path}.${r}: required`);
    for (const [k, v] of Object.entries(value)) {
      if (props[k]) validate(props[k], v, `${path}.${k}`, errors);
      else if (schema.additionalProperties === false) errors.push(`${path}.${k}: not allowed`);
    }
  }
  return errors;
}

/**
 * Parse a raw agent response. Only a JSON object is accepted: prose, prose around JSON, or a code
 * fence are all rejected, because a model that wraps its answer is not following the contract.
 */
export function parseModelOutput(raw) {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) return { ok: true, value: raw };
  const s = String(raw ?? '').trim();
  if (!s.startsWith('{') || !s.endsWith('}')) return { ok: false, errors: ['output is not a JSON object (prose or wrapped output)'] };
  try {
    const v = JSON.parse(s);
    if (typeOf(v) !== 'object') return { ok: false, errors: ['output is not a JSON object'] };
    return { ok: true, value: v };
  } catch (e) {
    return { ok: false, errors: [`output is not valid JSON: ${e.message}`] };
  }
}

/** Parse then validate. */
export function checkOutput(schema, raw) {
  const p = parseModelOutput(raw);
  if (!p.ok) return { ok: false, errors: p.errors };
  const errors = validate(schema, p.value);
  return errors.length ? { ok: false, errors } : { ok: true, value: p.value };
}

/**
 * Accept the first valid attempt out of at most two (one retry with the errors), else stop for a
 * person. Attempts are supplied by the caller so the same logic runs live and in tests.
 */
export function firstValid(schema, attempts, maxAttempts = 2) {
  const tried = [];
  for (const raw of (attempts ?? []).slice(0, maxAttempts)) {
    const r = checkOutput(schema, raw);
    tried.push(r.ok ? { ok: true } : { ok: false, errors: r.errors.slice(0, 5) });
    if (r.ok) return { ok: true, value: r.value, attempts: tried };
  }
  return { ok: false, needsPerson: true, attempts: tried };
}

/** Keywords some strict structured-output modes reject. Stripped before sending a schema to Foundry. */
export const NON_STRICT_KEYWORDS = Object.freeze(['maxLength', 'minLength', 'pattern', 'minItems', 'maxItems', 'minimum', 'maximum', '$comment', 'title']);

export function toStrict(schema) {
  if (Array.isArray(schema)) return schema.map(toStrict);
  if (!schema || typeof schema !== 'object') return schema;
  const out = {};
  for (const [k, v] of Object.entries(schema)) {
    if (k === 'properties') out[k] = Object.fromEntries(Object.entries(v).map(([pk, pv]) => [pk, toStrict(pv)]));
    else if (!NON_STRICT_KEYWORDS.includes(k) && k !== '$schema') out[k] = toStrict(v);
  }
  return out;
}
