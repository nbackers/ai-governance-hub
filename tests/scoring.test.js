import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scoreImpact, tierFromScore, determineTier, validateFacts, floors, POINTS, FACT_VALUES } from '../src/scoring.js';
import { baseFacts } from './helpers.js';

const f = (over) => ({ ...baseFacts(), ...over });

test('base facts score 4 and land in minimal', () => {
  const r = determineTier(f({}));
  assert.equal(r.score, 4);
  assert.equal(r.tier, 'minimal');
  assert.equal(r.factors.length, 7);
});

test('thresholds: 4 minimal, 5 limited, 9 limited, 10 high', () => {
  assert.equal(tierFromScore(4), 'minimal');
  assert.equal(tierFromScore(5), 'limited');
  assert.equal(tierFromScore(9), 'limited');
  assert.equal(tierFromScore(10), 'high');
});

test('the highest affected group counts once', () => {
  assert.equal(scoreImpact(f({ affected: ['staff', 'public', 'customers'] })).factors[0].points, 3);
  assert.equal(scoreImpact(f({ affected: ['staff', 'customers'] })).factors[0].value, 'customers');
});

test('every fact value has points', () => {
  for (const [k, values] of Object.entries(FACT_VALUES)) {
    if (k === 'prohibitedIndicators') continue;
    for (const v of values) assert.equal(typeof POINTS[k][v], 'number', `${k}.${v}`);
  }
});

test('unknown or missing facts are errors, not zero points', () => {
  assert.equal(validateFacts(f({ autonomy: 'mostly_autonomous' })).ok, false);
  assert.equal(validateFacts(f({ affected: [] })).ok, false);
  const missing = f({});
  delete missing.scale;
  assert.equal(validateFacts(missing).ok, false);
  assert.equal(validateFacts(null).ok, false);
  assert.throws(() => scoreImpact(missing));
  assert.equal(validateFacts(f({ prohibitedIndicators: ['mind_reading'] })).ok, false);
});

test('floor: a regulated domain with decisions about individuals is high whatever the score', () => {
  const r = determineTier(f({ regulatedDomain: 'insurance', decisionsAboutIndividuals: 'informs', dataSensitivity: 'internal', autonomy: 'suggest', scale: 'team' }));
  assert.ok(r.score < 10);
  assert.equal(r.scoreTier, 'limited');
  assert.equal(r.tier, 'high');
  assert.deepEqual(r.floorsApplied.map((x) => x.code), ['regulated-decision-about-individuals']);
});

test('floor: sensitive personal information is high', () => {
  const r = determineTier(f({ dataSensitivity: 'sensitive_personal', scale: 'team', autonomy: 'suggest' }));
  assert.equal(r.score, 5);
  assert.equal(r.tier, 'high');
});

test('floor: acting autonomously on customers is high; on staff it is not', () => {
  assert.ok(floors(f({ autonomy: 'act_autonomously', affected: ['customers'] })).some((x) => x.code === 'autonomous-on-customers-or-public'));
  assert.equal(floors(f({ autonomy: 'act_autonomously', affected: ['staff'] })).length, 0);
});

test('a regulated domain with no decisions about individuals adds points but no floor', () => {
  const r = determineTier(f({ regulatedDomain: 'health', decisionsAboutIndividuals: 'none' }));
  assert.equal(r.score, 7);
  assert.equal(r.tier, 'limited');
});

test('any prohibited indicator gives prohibited pending review, even with a low score', () => {
  const r = determineTier(f({ prohibitedIndicators: ['social_scoring'], scale: 'team', autonomy: 'suggest' }));
  assert.equal(r.tier, 'prohibited_pending_review');
  assert.deepEqual(r.prohibitedIndicators, ['social_scoring']);
});

test('the same facts always give the same tier', () => {
  const facts = f({ affected: ['customers'], dataSensitivity: 'personal', scale: 'enterprise' });
  assert.deepEqual(determineTier(facts), determineTier(structuredClone(facts)));
});
