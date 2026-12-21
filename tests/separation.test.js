import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assignReviewer, decide, completeReview } from '../src/hub.js';
import { checkReviewerAssignment, checkApproval } from '../src/separation.js';
import { directory, assessed } from './helpers.js';

const codes = (r) => r.errors.map((e) => e.code).sort();
// Customer Operations initiative, sponsor megan, owner lee, delivery team irvin, minimal tier unless raised.
const limited = () => assessed({ dataSensitivity: 'personal', affected: ['customers'] });
const at = '2026-12-02T09:00:00Z';

test('a qualified, independent reviewer can be assigned', () => {
  const init = limited();
  assert.equal(checkReviewerAssignment(init, 'privacy_impact_assessment', 'lidia.holloway@contoso.com', directory).ok, true);
});

test('reviewer must hold the role for the review', () => {
  assert.deepEqual(codes(checkReviewerAssignment(limited(), 'privacy_impact_assessment', 'pradeep.gupta@contoso.com', directory)), ['reviewer-not-qualified']);
});

test('sponsor, owner and delivery team cannot review', () => {
  const init = limited();
  assert.ok(codes(checkReviewerAssignment(init, 'security_review', 'megan.bowen@contoso.com', directory)).includes('reviewer-is-sponsor'));
  assert.ok(codes(checkReviewerAssignment(init, 'security_review', 'lee.gu@contoso.com', directory)).includes('reviewer-is-owner'));
  assert.ok(codes(checkReviewerAssignment(init, 'security_review', 'irvin.sayers@contoso.com', directory)).includes('reviewer-in-delivery-team'));
});

test('a reviewer who reports to the sponsor, inside the business unit, is refused', () => {
  assert.deepEqual(codes(checkReviewerAssignment(limited(), 'privacy_impact_assessment', 'grady.archie@contoso.com', directory)), ['reviewer-reports-to-sponsor-or-owner', 'reviewer-same-business-unit']);
});

test('a declared conflict blocks the reviewer', () => {
  const init = assessed({ dataSensitivity: 'personal' }, { extra: { id: 'AIG-2026-0999' } });
  assert.deepEqual(codes(checkReviewerAssignment(init, 'security_review', 'isaiah.langer@contoso.com', directory)), ['reviewer-declared-conflict']);
  assert.equal(checkReviewerAssignment(limited(), 'security_review', 'isaiah.langer@contoso.com', directory).ok, true);
});

test('a review that is not required cannot be assigned', () => {
  assert.ok(codes(checkReviewerAssignment(assessed(), 'legal_review', 'nestor.wilke@contoso.com', directory)).includes('review-not-required'));
});

test('an unknown person cannot be assigned', () => {
  assert.deepEqual(codes(checkReviewerAssignment(limited(), 'security_review', 'someone@contoso.com', directory)), ['unknown-person']);
});

test('one person, one role: a reviewer cannot also approve', () => {
  let init = assessed({}, { tier: 'high' });
  init = assignReviewer(init, { reviewType: 'model_risk_review', reviewer: 'johanna.lorenz@contoso.com', at }, directory).init;
  assert.equal(init.reviews.model_risk_review.status, 'assigned');
  // Diego is a business risk owner; give him a review he is not qualified for to prove the role check is separate.
  const r = checkApproval({ ...init, approvals: [], reviews: { ...init.reviews, legal_review: { status: 'assigned', reviewer: 'diego.siciliani@contoso.com' } } }, { by: 'diego.siciliani@contoso.com', role: 'business_risk_owner' }, directory);
  assert.deepEqual(codes(r), ['one-person-one-role']);
});

test('the sponsor, owner and submitter cannot approve', () => {
  const init = assessed({}, { extra: { sponsor: 'debra.berger@contoso.com', owner: 'cameron.white@contoso.com', businessUnit: 'Risk Office', deliveryTeam: [] } });
  assert.ok(codes(checkApproval(init, { by: 'debra.berger@contoso.com', role: 'council_delegate' }, directory)).includes('approver-is-sponsor'));
  const sub = { ...init, submittedBy: 'adele.vance@contoso.com' };
  assert.ok(codes(checkApproval(sub, { by: 'adele.vance@contoso.com', role: 'council_delegate' }, directory)).includes('approver-is-submitter'));
});

test('an approver must hold the role and the role must be required', () => {
  const init = assessed();
  assert.deepEqual(codes(checkApproval(init, { by: 'diego.siciliani@contoso.com', role: 'council_delegate' }, directory)), ['approver-lacks-role']);
  assert.deepEqual(codes(checkApproval(init, { by: 'miriam.graham@contoso.com', role: 'council_chair' }, directory)), ['role-not-required']);
});

test('the same approver role cannot be filled twice', () => {
  let init = assessed({}, { tier: 'limited' });
  for (const [t, p] of [['security_review', 'isaiah.langer@contoso.com'], ['human_oversight_design', 'patti.fernandez@contoso.com']]) {
    init = assignReviewer(init, { reviewType: t, reviewer: p, at }, directory).init;
  }
  init = decide(init, { by: 'adele.vance@contoso.com', role: 'council_delegate', decision: 'approve', at }, directory).init;
  assert.ok(decide(init, { by: 'debra.berger@contoso.com', role: 'council_delegate', decision: 'approve', at }, directory).result.errors.includes('role-already-filled'));
});

test('approval to build needs every review assigned; rejection does not', () => {
  const init = assessed({}, { tier: 'limited' });
  assert.deepEqual(decide(init, { by: 'adele.vance@contoso.com', role: 'council_delegate', decision: 'approve', at }, directory).result.errors, ['reviews-not-assigned']);
  const rej = decide(init, { by: 'adele.vance@contoso.com', role: 'council_delegate', decision: 'reject', at }, directory);
  assert.equal(rej.init.status, 'REJECTED');
});

test('a council decision needs the chair and a minutes reference', () => {
  let init = assessed({ prohibitedIndicators: ['social_scoring'] });
  for (const [t, p] of [['privacy_impact_assessment', 'lidia.holloway@contoso.com'], ['security_review', 'isaiah.langer@contoso.com'], ['model_risk_review', 'johanna.lorenz@contoso.com'], ['legal_review', 'nestor.wilke@contoso.com'], ['human_oversight_design', 'patti.fernandez@contoso.com'], ['accessibility_review', 'pradeep.gupta@contoso.com']]) {
    const r = assignReviewer(init, { reviewType: t, reviewer: p, at }, directory);
    assert.equal(r.result.ok, true, `${t}: ${r.result.errors}`);
    init = r.init;
  }
  assert.deepEqual(decide(init, { by: 'adele.vance@contoso.com', role: 'council', decision: 'approve', minutesRef: 'MIN-2026-12', at }, directory).result.errors, ['approver-lacks-role']);
  assert.deepEqual(decide(init, { by: 'miriam.graham@contoso.com', role: 'council', decision: 'approve', minutesRef: 'tbc', at }, directory).result.errors, ['minutes-reference-required']);
  const ok = decide(init, { by: 'miriam.graham@contoso.com', role: 'council', decision: 'approve', minutesRef: 'MIN-2026-12', at }, directory);
  assert.equal(ok.init.status, 'APPROVED_TO_BUILD');
  assert.equal(ok.init.approvals[0].minutesRef, 'MIN-2026-12');
});

test('only the assigned reviewer can complete a review', () => {
  let init = assessed({}, { tier: 'limited' });
  init = assignReviewer(init, { reviewType: 'security_review', reviewer: 'isaiah.langer@contoso.com', at }, directory).init;
  assert.deepEqual(completeReview(init, { reviewType: 'security_review', by: 'patti.fernandez@contoso.com', outcome: 'complete', at }, directory).result.errors, ['not-assigned-reviewer']);
  assert.deepEqual(completeReview(init, { reviewType: 'security_review', by: 'isaiah.langer@contoso.com', outcome: 'waived', at }, directory).result.errors, ['invalid-outcome']);
  assert.equal(completeReview(init, { reviewType: 'security_review', by: 'ISAIAH.LANGER@contoso.com ', outcome: 'complete', at }, directory).init.reviews.security_review.status, 'complete');
});

test('a refused assignment or approval is written to the event log', () => {
  const init = limited();
  const r = assignReviewer(init, { reviewType: 'privacy_impact_assessment', reviewer: 'grady.archie@contoso.com', at }, directory);
  assert.equal(r.init.events.at(-1).type, 'reviewer_refused');
  const d = decide(init, { by: 'lee.gu@contoso.com', role: 'council_delegate', decision: 'approve', at }, directory);
  assert.equal(d.init.events.at(-1).type, 'approval_refused');
});
