import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assignReviewer, decide, completeReview, attachRegisterDraft, goLive, digestRows } from '../src/hub.js';
import { goLiveGate, openItemsSummary } from '../src/golive.js';
import { guardRegisterDraft, registerRow, dashboard } from '../src/register.js';
import { directory, assessed } from './helpers.js';

const at = '2026-12-02T09:00:00Z';

const draft = (over = {}) => ({
  initiative_id: 'AIG-2026-0900',
  system_name: 'Test system',
  purpose: 'A synthetic system for go-live tests.',
  model_source_description: 'Approved platform',
  agent_identities: [{ display_name: 'Test agent', platform: 'copilot_studio' }],
  monitoring_plan: {
    measures: [
      { name: 'Edits before sending', target: 'Tracked', frequency: 'monthly' },
      { name: 'Reported errors', target: 'Under two per hundred', frequency: 'monthly' },
    ],
    owner_role: 'Service Owner',
    incident_route: 'Service desk, AI incident category',
    human_oversight_check: 'A person sends every output',
    stop_procedure: 'Owner unpublishes the agent',
  },
  transparency_notice: 'Drafted by AI.',
  ...over,
});

function approvedLimited() {
  let init = assessed({}, { tier: 'limited' });
  init = assignReviewer(init, { reviewType: 'security_review', reviewer: 'isaiah.langer@contoso.com', at }, directory).init;
  init = assignReviewer(init, { reviewType: 'human_oversight_design', reviewer: 'patti.fernandez@contoso.com', at }, directory).init;
  init = decide(init, { by: 'adele.vance@contoso.com', role: 'council_delegate', decision: 'approve', at }, directory).init;
  init = decide(init, { by: 'diego.siciliani@contoso.com', role: 'business_risk_owner', decision: 'approve', at }, directory).init;
  assert.equal(init.status, 'APPROVED_TO_BUILD');
  return init;
}

const completeAll = (init) => {
  for (const [t, r] of Object.entries(init.reviews)) init = completeReview(init, { reviewType: t, by: r.reviewer, outcome: 'complete', at }, directory).init;
  return init;
};

test('go-live is blocked until reviews, register entry and monitoring plan are in place', () => {
  const init = approvedLimited();
  const g = goLiveGate(init);
  assert.deepEqual(g.blockers.map((b) => b.detail ? `${b.code}:${b.detail}` : b.code).sort(), ['monitoring-plan-missing', 'register-entry-missing', 'review-incomplete:human_oversight_design', 'review-incomplete:security_review']);
  assert.match(openItemsSummary(init), /Security review open/);
});

test('changes requested is not complete', () => {
  let init = approvedLimited();
  init = completeReview(init, { reviewType: 'security_review', by: 'isaiah.langer@contoso.com', outcome: 'changes_requested', at }, directory).init;
  assert.ok(goLiveGate(init).blockers.some((b) => b.detail === 'security_review'));
});

test('with everything complete the owner can go live and the next review is set by tier', () => {
  let init = completeAll(approvedLimited());
  init = attachRegisterDraft(init, { attempts: [draft()], at }, directory).init;
  assert.equal(goLiveGate(init).ok, true);
  assert.deepEqual(goLive(init, { by: 'adele.vance@contoso.com', at }, directory).result.errors, ['not-owner-or-sponsor']);
  const live = goLive(init, { by: 'lee.gu@contoso.com', at: '2026-12-10T09:00:00Z' }, directory);
  assert.equal(live.init.status, 'LIVE');
  assert.equal(live.init.nextReview, '2027-06-10');
  assert.deepEqual(goLive(live.init, { by: 'lee.gu@contoso.com', at }, directory).result.errors, ['already-live']);
});

test('go-live before approval is blocked', () => {
  const init = assessed();
  assert.ok(goLive(init, { by: 'lee.gu@contoso.com', at }, directory).result.errors.includes('not-approved'));
});

test('an open council referral blocks go-live', () => {
  const init = { ...completeAll(approvedLimited()), hardStops: [{ code: 'x' }], registerDraft: draft() };
  assert.ok(goLiveGate(init).blockers.some((b) => b.code === 'open-hard-stop'));
});

test('a register draft before approval is refused', () => {
  assert.deepEqual(attachRegisterDraft(assessed(), { attempts: [draft()], at }, directory).result.errors, ['not-approved']);
});

test('register guard: schema, initiative id, leaks, then a person', () => {
  const init = { id: 'AIG-2026-0900' };
  assert.equal(guardRegisterDraft({ initiative: init, attempts: [draft()] }).ok, true);
  assert.equal(guardRegisterDraft({ initiative: init, attempts: [draft({ initiative_id: 'AIG-2026-0001' })] }).ok, false);
  const leaky = draft({ transparency_notice: 'Questions to lee.gu@contoso.com' });
  const r = guardRegisterDraft({ initiative: init, attempts: [leaky, 'prose'] });
  assert.equal(r.ok, false);
  assert.equal(r.needsPerson, true);
  assert.deepEqual(r.attempts[0].leaks.map((l) => l.code), ['email_address']);
  const copied = draft({ purpose: 'It sends customer complaint text to an external classification service for routing.' });
  const c = guardRegisterDraft({ initiative: init, attempts: [copied], confidentialTexts: ['Complaint text is sent to an external classification service for routing and triage.'] });
  assert.equal(c.attempts[0].leaks[0].code, 'assessment_detail');
});

test('register rows come from the record; tier, status and next review are never the steward\'s', () => {
  let init = completeAll(approvedLimited());
  init = attachRegisterDraft(init, { attempts: [draft({ system_name: 'Steward name' })], at }, directory).init;
  const row = registerRow({ ...init, agentIdentityLinks: { 'Test agent': 'linked' } });
  assert.equal(row.systemName, 'Steward name');
  assert.equal(row.tier, 'limited');
  assert.equal(row.status, 'APPROVED_TO_BUILD');
  assert.deepEqual(row.agentIdentities, [{ displayName: 'Test agent', platform: 'copilot_studio', entraAgentId: 'linked' }]);
});

test('dashboard counts tiers, statuses, overdue and due reviews, and linked identities', () => {
  const rows = [
    { initiativeId: 'A', tier: 'minimal', status: 'LIVE', nextReview: '2026-12-01', agentIdentities: [{ entraAgentId: 'linked' }] },
    { initiativeId: 'B', tier: 'limited', status: 'LIVE', nextReview: '2026-12-20', agentIdentities: [{ entraAgentId: 'pending' }] },
    { initiativeId: 'C', tier: 'high', status: 'LIVE', nextReview: '2027-03-01', agentIdentities: [] },
    { initiativeId: 'D', tier: 'high', status: 'APPROVAL_PENDING', nextReview: null },
    { initiativeId: 'E', tier: 'prohibited_pending_review', status: 'REFERRED_TO_COUNCIL', nextReview: null },
  ];
  const d = dashboard(rows, '2026-12-14');
  assert.equal(d.total, 5);
  assert.equal(d.live, 3);
  assert.equal(d.inAssessment, 1);
  assert.equal(d.referredToCouncil, 1);
  assert.deepEqual(d.byTier, { minimal: 1, limited: 1, high: 2, prohibited_pending_review: 1 });
  assert.deepEqual(d.reviewsOverdue, ['A']);
  assert.deepEqual(d.reviewsDueIn30Days, ['B']);
  assert.deepEqual(d.agentIdentities, { total: 2, linked: 1 });
});

test('digest rows are metadata only and come from events', () => {
  let init = completeAll(approvedLimited());
  init = attachRegisterDraft(init, { attempts: [draft()], at }, directory).init;
  init = goLive(init, { by: 'lee.gu@contoso.com', at: '2026-12-10T09:00:00Z' }, directory).init;
  const rows = digestRows(init);
  assert.deepEqual(rows.map((r) => r.decision), ['approved_to_build', 'live']);
  assert.equal(rows[0].decidedByRole, 'Business risk owner');
  for (const r of rows) assert.deepEqual(Object.keys(r).sort(), ['at', 'decidedByRole', 'decision', 'initiativeId', 'nextReview', 'tier', 'title']);
});
