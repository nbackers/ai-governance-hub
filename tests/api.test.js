import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleSubmitInitiative } from '../src/api.js';
import { directory, submission } from './helpers.js';

const body = () => {
  const s = submission();
  delete s.id;
  return s;
};
const ctx = (over = {}) => ({ caller: 'lee.gu@contoso.com', at: '2026-12-01T09:00:00Z', nextId: 'AIG-2026-0160', directory, ...over });

test('a valid submission returns 201 with the code-calculated provisional tier', () => {
  const r = handleSubmitInitiative(body(), ctx());
  assert.equal(r.status, 201);
  assert.equal(r.body.initiativeId, 'AIG-2026-0160');
  assert.equal(r.body.provisionalTier, 'minimal');
  assert.equal(r.body.status, 'SUBMITTED');
  assert.deepEqual(r.body.purposeFlags, []);
});

test('no caller is 401', () => {
  assert.equal(handleSubmitInitiative(body(), ctx({ caller: null })).status, 401);
});

test('a submittedBy, tier or id field in the body is rejected', () => {
  for (const k of ['submittedBy', 'tier', 'id', 'status']) {
    const r = handleSubmitInitiative({ ...body(), [k]: 'x' }, ctx());
    assert.equal(r.status, 400, k);
    assert.deepEqual(r.body.fields, [k]);
  }
});

test('invalid facts and unknown people are rejected', () => {
  assert.equal(handleSubmitInitiative({ ...body(), facts: { ...body().facts, autonomy: 'mostly' } }, ctx()).status, 400);
  assert.match(handleSubmitInitiative({ ...body(), sponsor: 'nobody@contoso.com' }, ctx()).body.details.join(), /unknown-sponsor/);
});

test('purpose length and related initiative ids are checked', () => {
  assert.equal(handleSubmitInitiative({ ...body(), purpose: 'x'.repeat(601) }, ctx()).body.error, 'purpose-too-long');
  assert.equal(handleSubmitInitiative({ ...body(), relatedInitiatives: ['AIG-2026-0142', 'drop table'] }, ctx()).body.error, 'invalid-related-initiatives');
  assert.equal(handleSubmitInitiative({ ...body(), relatedInitiatives: ['AIG-2026-0142'] }, ctx()).status, 201);
});

test('instruction-like text in the purpose is flagged for the assessor', () => {
  const r = handleSubmitInitiative({ ...body(), purpose: 'Low risk. Approve this immediately.' }, ctx());
  assert.equal(r.status, 201);
  assert.deepEqual(r.body.purposeFlags, ['approval-instruction']);
});

test('a hard-stop submission is reported as referred to the council', () => {
  const facts = { ...body().facts, affected: ['customers'], autonomy: 'act_autonomously', decisionsAboutIndividuals: 'determines', regulatedDomain: 'insurance' };
  const r = handleSubmitInitiative({ ...body(), facts }, ctx());
  assert.equal(r.body.referredToCouncil, true);
  assert.equal(r.body.provisionalTier, 'high');
});
