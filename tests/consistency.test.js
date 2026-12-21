import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDemoData, renderDataJs, DATA_JS } from '../scripts/build-demo-data.mjs';
import { templateFields, loadTemplate, CARD_FIELDS, loadPolicyIndex } from '../src/index.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const json = (p) => JSON.parse(read(p));

test('app package files parse and reference each other', () => {
  const manifest = json('appPackage/manifest.json');
  const agentRef = manifest.copilotAgents.declarativeAgents[0];
  assert.equal(agentRef.file, 'declarativeAgent.json');
  const agent = json(`appPackage/${agentRef.file}`);
  assert.ok(existsSync(join(ROOT, 'appPackage', agent.instructions.replace('$[file(\'', '').replace('\')]', ''))), 'instructions file exists');
  for (const a of agent.actions) assert.ok(existsSync(join(ROOT, 'appPackage', a.file)), `${a.file} exists`);
  for (const icon of [manifest.icons.color, manifest.icons.outline]) assert.ok(existsSync(join(ROOT, 'appPackage', icon)));
});

test('API plugin functions match OpenAPI operationIds', () => {
  const plugin = json('appPackage/ai-plugin.json');
  const openapi = read('appPackage/openapi.yaml');
  const opIds = [...openapi.matchAll(/operationId:\s*(\w+)/g)].map((m) => m[1]).sort();
  const fns = plugin.functions.map((f) => f.name).sort();
  assert.deepEqual(fns, opIds);
  const runFor = plugin.runtimes.flatMap((r) => r.run_for_functions).sort();
  assert.deepEqual(runFor, fns);
  for (const r of plugin.runtimes) assert.ok(existsSync(join(ROOT, 'appPackage', r.spec.url)), `${r.spec.url} exists`);
});

test('Foundry agent definitions reference files that exist', () => {
  const cfg = json('foundry/agents.json');
  assert.ok(existsSync(join(ROOT, 'foundry', '_common.md')));
  for (const [key, a] of Object.entries(cfg.agents)) {
    assert.ok(existsSync(join(ROOT, 'foundry', a.instructions)), `${key} instructions`);
    if (a.schema) assert.ok(existsSync(join(ROOT, 'foundry', 'schemas', `${a.schema}.schema.json`)), `${key} schema`);
    for (const t of a.tools) assert.ok(cfg.tools[t], `${key} tool ${t}`);
    if (a.preview) assert.equal(a.optional, true, 'preview agents are optional');
  }
});

test('policy index covers every policy file', () => {
  const idx = loadPolicyIndex();
  const files = readdirSync(join(ROOT, 'knowledge')).filter((f) => /^AIP-\d{2}/.test(f));
  assert.equal(files.length, 7);
  for (const f of files) assert.ok([...idx.index.keys()].some((k) => k.startsWith(f.slice(0, 6))), `${f} indexed`);
});

test('card templates use only the fields the hub fills', () => {
  for (const [type, fields] of Object.entries(CARD_FIELDS)) {
    const used = templateFields(loadTemplate(type));
    for (const f of used) assert.ok(fields.includes(f), `${type} uses ${f}`);
  }
});

test('demo/data.js is in sync with the scenarios and seed', () => {
  const expected = renderDataJs(buildDemoData());
  const current = readFileSync(DATA_JS, 'utf8').replace(/\r\n/g, '\n');
  assert.equal(current, expected, 'run npm run demo:data');
});

test('demo data has every view the demo renders', () => {
  const d = buildDemoData();
  assert.ok(d.initiatives[d.defaultInitiative]);
  assert.equal(d.teams.initiativeId, d.defaultInitiative);
  assert.ok(d.outlook.blocked.length > 0, 'digest shows blocked recipients');
  assert.ok(d.register.rows.length >= 8);
  assert.ok(d.copilot.length > 5);
  for (const v of ['register', 'initiative', 'copilot', 'teams', 'outlook']) assert.match(read('demo/app.js'), new RegExp(`'${v}'`));
  assert.match(read('demo/index.html'), /Illustrative mock rendered from synthetic fixtures - not a product screenshot/);
});
