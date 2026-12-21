import { test } from 'node:test';
import assert from 'node:assert/strict';
import { requiredReviews, requiredApprovers, hardStops, nextReviewDate, reReviewMonths, CODE_CLAUSES, REVIEW_TYPES } from '../src/rules.js';
import { addMonths, maxTier } from '../src/util.js';
import { baseFacts, policyIndex } from './helpers.js';

const f = (over) => ({ ...baseFacts(), ...over });
const types = (tier, facts) => requiredReviews(tier, facts).map((r) => r.type);

test('minimal tier with base facts needs no reviews', () => {
  assert.deepEqual(types('minimal', f({})), []);
});

test('limited tier needs security and human oversight design', () => {
  assert.deepEqual(types('limited', f({})), ['security_review', 'human_oversight_design']);
});

test('high and prohibited tiers need all six reviews', () => {
  assert.deepEqual(types('high', f({})), [...REVIEW_TYPES]);
  assert.deepEqual(types('prohibited_pending_review', f({})), [...REVIEW_TYPES]);
});

test('triggers add reviews at any tier, with a reason and a clause', () => {
  const r = requiredReviews('minimal', f({ dataSensitivity: 'personal', modelSource: 'external_model', decisionsAboutIndividuals: 'informs', affected: ['customers'] }));
  assert.deepEqual(r.map((x) => x.type), [...REVIEW_TYPES]);
  const pia = r.find((x) => x.type === 'privacy_impact_assessment');
  assert.equal(pia.reason, 'personal information');
  assert.equal(pia.clause, 'AIP-02 2.1');
});

test('a regulated domain adds a legal review', () => {
  assert.ok(types('minimal', f({ regulatedDomain: 'education' })).includes('legal_review'));
});

test('approvers by tier', () => {
  assert.deepEqual(requiredApprovers('minimal'), ['council_delegate']);
  assert.deepEqual(requiredApprovers('limited'), ['council_delegate', 'business_risk_owner']);
  assert.deepEqual(requiredApprovers('high'), ['council_chair', 'business_risk_owner']);
  assert.deepEqual(requiredApprovers('prohibited_pending_review'), ['council']);
  assert.deepEqual(requiredApprovers('limited', [{ code: 'x' }]), ['council']);
});

test('hard stop: autonomous determination in a regulated domain', () => {
  const s = hardStops(f({ autonomy: 'act_autonomously', decisionsAboutIndividuals: 'determines', regulatedDomain: 'credit' }), 'high');
  assert.deepEqual(s.map((x) => x.code), ['autonomous-decision-regulated-domain']);
  assert.equal(s[0].clause, 'AIP-01 4.3');
});

test('no hard stop when a person approves each action, or the domain is not regulated', () => {
  assert.equal(hardStops(f({ autonomy: 'act_with_approval', decisionsAboutIndividuals: 'determines', regulatedDomain: 'credit' }), 'high').length, 0);
  assert.equal(hardStops(f({ autonomy: 'act_autonomously', decisionsAboutIndividuals: 'determines' }), 'high').length, 0);
});

test('hard stop for each prohibited indicator, and for a tier raised to prohibited', () => {
  assert.equal(hardStops(f({ prohibitedIndicators: ['social_scoring', 'manipulative_techniques'] }), 'prohibited_pending_review').length, 2);
  assert.deepEqual(hardStops(f({}), 'prohibited_pending_review').map((x) => x.code), ['prohibited-tier-referral']);
});

test('re-review intervals: 12, 6, 3 months; council referrals 3', () => {
  assert.equal(reReviewMonths('minimal'), 12);
  assert.equal(reReviewMonths('limited'), 6);
  assert.equal(reReviewMonths('high'), 3);
  assert.equal(reReviewMonths('minimal', { councilReferral: true }), 3);
  assert.equal(nextReviewDate('2026-12-01', 'limited'), '2027-06-01');
});

test('addMonths clamps to the end of the month and crosses years', () => {
  assert.equal(addMonths('2026-08-31', 6), '2027-02-28');
  assert.equal(addMonths('2027-11-30', 3), '2028-02-29');
  assert.equal(addMonths('2026-01-15', 12), '2027-01-15');
  assert.throws(() => addMonths('soon', 1));
});

test('maxTier never lowers and ignores unknown tiers', () => {
  assert.equal(maxTier('high', 'minimal'), 'high');
  assert.equal(maxTier('limited', 'prohibited_pending_review'), 'prohibited_pending_review');
  assert.equal(maxTier('high', 'catastrophic'), 'high');
});

test('every clause the code relies on exists in knowledge/', () => {
  for (const c of CODE_CLAUSES) {
    const [p, n] = c.split(' ');
    assert.ok(policyIndex.has(p, n), `${c} missing from knowledge/`);
  }
});

test('every clause cited anywhere in src/ exists in knowledge/', async () => {
  const { readdirSync, readFileSync } = await import('node:fs');
  for (const file of readdirSync(new URL('../src/', import.meta.url))) {
    const text = readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');
    for (const m of text.matchAll(/AIP-0\d \d+\.\d+/g)) {
      const [p, n] = m[0].split(' ');
      assert.ok(policyIndex.has(p, n), `${file} cites ${m[0]}`);
    }
  }
});

test('the policy set has seven policies, each with a purpose clause', () => {
  assert.equal(policyIndex.policies.length, 7);
  for (const p of policyIndex.policies) assert.ok(policyIndex.has(p.policyId, '1.1'), p.policyId);
});
