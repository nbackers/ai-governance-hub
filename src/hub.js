/**
 * The hub workflow: a small state machine over one initiative record. Agents propose; these
 * functions decide. Every function takes the record and returns a new one plus a result, and
 * writes an event, so the path an initiative took is a record, not a reconstruction.
 *
 *   SUBMITTED -> APPROVAL_PENDING | ASSESSMENT_REVIEW_REQUIRED | NEEDS_PERSON | REFERRED_TO_COUNCIL
 *   ASSESSMENT_REVIEW_REQUIRED -> APPROVAL_PENDING (council secretariat confirms)
 *   APPROVAL_PENDING | REFERRED_TO_COUNCIL -> APPROVED_TO_BUILD | REJECTED
 *   APPROVED_TO_BUILD -> LIVE (go-live gate)
 */

import { determineTier, validateFacts } from './scoring.js';
import { requiredReviews, requiredApprovers, hardStops, nextReviewDate, REVIEW_LABELS, APPROVER_LABELS } from './rules.js';
import { fenceDocument } from './fence.js';
import { guardAssessment } from './assessment.js';
import { checkReviewerAssignment, checkApproval, findPerson } from './separation.js';
import { guardRegisterDraft } from './register.js';
import { goLiveGate } from './golive.js';
import { clone, personId, isoDay, uniq } from './util.js';

export const SYSTEM_TYPES = Object.freeze(['agent', 'copilot', 'model', 'automation']);

const fail = (init, errors, extra = {}) => ({ init, result: { ok: false, errors, ...extra } });
const codes = (errs) => errs.map((e) => (typeof e === 'string' ? e : e.code));

function event(init, at, type, actor, summary, directory) {
  const p = actor ? findPerson(directory, actor) : null;
  init.events.push({ at, type, actor: actor ? personId(actor) : 'hub', actorName: p?.displayName ?? (actor ? actor : 'AI Governance Hub'), actorRole: p?.jobTitle ?? (actor ? '' : 'code'), summary });
}

function addFlags(init, flags) {
  for (const f of flags) init.flags.push(f);
}

function setRequirements(init, tier, extraReviewTypes = []) {
  const stops = hardStops(init.facts, tier);
  const reviews = requiredReviews(tier, init.facts);
  for (const t of extraReviewTypes) if (!reviews.some((r) => r.type === t)) reviews.push({ type: t, reason: 'added by assessment', clause: 'AIP-01 3.5' });
  const prev = init.reviews ?? {};
  init.reviews = Object.fromEntries(reviews.map((r) => [r.type, prev[r.type] ?? { status: 'unassigned', reviewer: null, reason: r.reason, clause: r.clause }]));
  init.tier = tier;
  init.hardStops = stops;
  init.requiredApprovers = requiredApprovers(tier, stops);
}

/** Texts that must never be copied into cards, digests or the register. */
export function confidentialTexts(init) {
  const a = init.assessment ?? {};
  return [...(a.supportedFindings ?? []), ...(a.rejectedFindings ?? [])].map((f) => f.statement).concat(init.documentTexts ?? []);
}

/**
 * Create the initiative from an intake submission. The submitter is the authenticated caller,
 * never a field in the body.
 */
export function submitInitiative(submission, { caller, at, directory }) {
  const errors = [];
  const s = submission ?? {};
  if (!/^AIG-\d{4}-\d{4}$/.test(String(s.id ?? ''))) errors.push('invalid-id');
  if (!s.title || String(s.title).length > 100) errors.push('invalid-title');
  if (!SYSTEM_TYPES.includes(s.systemType)) errors.push('invalid-system-type');
  if (!s.businessUnit) errors.push('missing-business-unit');
  if (!s.sponsor || !findPerson(directory, s.sponsor)) errors.push('unknown-sponsor');
  if (!s.owner || !findPerson(directory, s.owner)) errors.push('unknown-owner');
  if (!caller) errors.push('unauthenticated');
  const v = validateFacts(s.facts);
  if (!v.ok) errors.push(...v.errors.map((e) => `invalid-facts: ${e}`));
  if (errors.length) return fail(null, errors);

  const policy = determineTier(s.facts);
  const init = {
    id: s.id,
    title: String(s.title),
    purpose: String(s.purpose ?? '').slice(0, 300),
    businessUnit: s.businessUnit,
    systemType: s.systemType,
    provider: s.provider ?? null,
    sponsor: personId(s.sponsor),
    owner: personId(s.owner),
    sponsorRole: findPerson(directory, s.sponsor).jobTitle,
    ownerRole: findPerson(directory, s.owner).jobTitle,
    submittedBy: personId(caller),
    deliveryTeam: (s.deliveryTeam ?? []).map(personId),
    facts: clone(s.facts),
    policy,
    status: 'SUBMITTED',
    flags: [],
    approvals: [],
    events: [],
    needsPerson: [],
    submittedAt: at,
  };
  setRequirements(init, policy.tier);
  event(init, at, 'submitted', caller, `Submitted. Provisional tier ${policy.tier} (score ${policy.score}).`, directory);
  return { init, result: { ok: true, errors: [], tier: policy.tier, score: policy.score } };
}

/** Fence the documents, call the guards on the Impact Assessor's attempts, set tier and status. */
export function assess(init0, { documents = [], attempts = [], policyIndex, at }, directory) {
  if (init0.status !== 'SUBMITTED') return fail(init0, ['not-submitted']);
  const init = clone(init0);
  const fenced = documents.map((d) => ({ name: d.name, ...fenceDocument(d.text, { name: d.name }) }));
  const docFlags = fenced.filter((d) => d.flags.length);
  init.documentTexts = documents.map((d) => d.text);
  for (const d of docFlags) {
    addFlags(init, [{ code: 'document_instructions', message: `"${d.name}" contained instruction-like text (${d.flags.join(', ')}). Removed before assessment; a person must review the assessment.`, clause: 'AIP-03 3.1' }]);
  }
  const policyTier = init.policy.tier;
  const g = guardAssessment({
    initiativeId: init.id,
    attempts,
    policyTier,
    requiredReviewTypes: Object.keys(init.reviews),
    policyIndex,
    documentFlags: docFlags.flatMap((d) => d.flags),
  });
  addFlags(init, g.flags);
  init.assessment = {
    ok: g.ok,
    modelTier: g.modelTier ?? null,
    supportedFindings: g.supportedFindings ?? [],
    rejectedFindings: g.rejectedFindings ?? [],
    rationale: g.rationale ?? null,
    attempts: g.attempts,
    documents: fenced.map((d) => ({ name: d.name, flags: d.flags })),
  };
  if (!g.ok) {
    init.status = 'NEEDS_PERSON';
    init.needsPerson = uniq([...init.needsPerson, 'impact_assessment']);
    event(init, at, 'assessment_failed', null, 'Impact Assessor output invalid. Stopped for a person.', directory);
    return { init, result: { ok: false, errors: ['assessor-output-invalid'], needsPerson: true } };
  }
  setRequirements(init, g.finalTier, g.addedReviewTypes);
  const injected = docFlags.length > 0 || g.flags.some((f) => f.code === 'assessor_output_contains_approval_language');
  if (init.hardStops.length) init.status = 'REFERRED_TO_COUNCIL';
  else if (injected) init.status = 'ASSESSMENT_REVIEW_REQUIRED';
  else init.status = 'APPROVAL_PENDING';
  event(init, at, 'assessed', null, `Assessed. Tier ${init.tier} (policy ${policyTier}, model ${g.modelTier}). ${init.assessment.supportedFindings.length} cited finding(s), ${init.assessment.rejectedFindings.length} dropped.`, directory);
  for (const h of init.hardStops) event(init, at, 'referred_to_council', null, `Hard stop: ${h.message}`, directory);
  return { init, result: { ok: true, errors: [], tier: init.tier, status: init.status } };
}

/** The council secretariat confirms an assessment that a flagged document or output put on hold. */
export function confirmAssessment(init0, { by, at, note }, directory) {
  if (init0.status !== 'ASSESSMENT_REVIEW_REQUIRED') return fail(init0, ['not-awaiting-assessment-review']);
  const p = findPerson(directory, by);
  const id = personId(by);
  const errors = [];
  if (!p || !(p.roles ?? []).includes('council_secretariat')) errors.push('not-council-secretariat');
  if ([init0.sponsor, init0.owner, init0.submittedBy].includes(id)) errors.push('interested-party');
  if (errors.length) return fail(init0, errors);
  const init = clone(init0);
  init.status = 'APPROVAL_PENDING';
  event(init, at, 'assessment_confirmed', by, `Assessment reviewed by a person. ${note ?? ''}`.trim(), directory);
  return { init, result: { ok: true, errors: [] } };
}

export function assignReviewer(init0, { reviewType, reviewer, at }, directory) {
  const c = checkReviewerAssignment(init0, reviewType, reviewer, directory);
  if (!c.ok) {
    const init = clone(init0);
    event(init, at, 'reviewer_refused', null, `${REVIEW_LABELS[reviewType] ?? reviewType}: assignment refused (${codes(c.errors).join(', ')}).`, directory);
    return fail(init, codes(c.errors), { details: c.errors });
  }
  const init = clone(init0);
  init.reviews[reviewType] = { ...init.reviews[reviewType], reviewer: personId(reviewer), status: 'assigned', assignedAt: at };
  event(init, at, 'reviewer_assigned', reviewer, `Assigned ${REVIEW_LABELS[reviewType]}.`, directory);
  return { init, result: { ok: true, errors: [] } };
}

export function completeReview(init0, { reviewType, by, outcome, at }, directory) {
  const r = init0.reviews?.[reviewType];
  if (!r) return fail(init0, ['review-not-required']);
  if (!r.reviewer || personId(by) !== r.reviewer) return fail(init0, ['not-assigned-reviewer']);
  if (!['complete', 'changes_requested'].includes(outcome)) return fail(init0, ['invalid-outcome']);
  const init = clone(init0);
  init.reviews[reviewType] = { ...r, status: outcome, completedAt: outcome === 'complete' ? at : null };
  event(init, at, outcome === 'complete' ? 'review_complete' : 'review_changes_requested', by, `${REVIEW_LABELS[reviewType]}: ${outcome.replace('_', ' ')}.`, directory);
  return { init, result: { ok: true, errors: [] } };
}

/** Approve to build, or reject. Separation of duties and AIP-01 5.4 enforced here. */
export function decide(init0, { by, role, decision, minutesRef, at }, directory) {
  if (!['APPROVAL_PENDING', 'REFERRED_TO_COUNCIL'].includes(init0.status)) {
    const init = clone(init0);
    event(init, at, 'approval_refused', null, `Decision by ${by} refused: status is ${init0.status}.`, directory);
    return fail(init, ['not-awaiting-approval']);
  }
  const c = checkApproval(init0, { by, role, minutesRef }, directory);
  const errors = codes(c.errors);
  if (decision === 'approve') {
    const unassigned = Object.entries(init0.reviews).filter(([, r]) => r.status === 'unassigned').map(([t]) => t);
    if (unassigned.length) errors.push('reviews-not-assigned');
  }
  if (!['approve', 'reject'].includes(decision)) errors.push('invalid-decision');
  if (errors.length) {
    const init = clone(init0);
    event(init, at, 'approval_refused', null, `${APPROVER_LABELS[role] ?? role} decision refused (${errors.join(', ')}).`, directory);
    return fail(init, errors, { details: c.errors });
  }
  const init = clone(init0);
  init.approvals.push({ by: personId(by), role, decision, at, ...(minutesRef ? { minutesRef } : {}) });
  if (decision === 'reject') {
    init.status = 'REJECTED';
    event(init, at, 'rejected', by, `Rejected as ${APPROVER_LABELS[role]}.`, directory);
  } else {
    event(init, at, 'approved', by, `Approved to build as ${APPROVER_LABELS[role]}${minutesRef ? ` (${minutesRef})` : ''}.`, directory);
    const done = init.requiredApprovers.every((r) => init.approvals.some((a) => a.role === r && a.decision === 'approve'));
    if (done) {
      init.status = 'APPROVED_TO_BUILD';
      init.approvedAt = at;
      event(init, at, 'approved_to_build', null, 'All required approvals recorded. Approved to build. Reviews must be complete before go-live.', directory);
    }
  }
  return { init, result: { ok: true, errors: [], status: init.status } };
}

/** Accept the Register Steward's draft entry and monitoring plan, or stop for a person. */
export function attachRegisterDraft(init0, { attempts, at }, directory) {
  if (!['APPROVED_TO_BUILD', 'LIVE'].includes(init0.status)) return fail(init0, ['not-approved']);
  const g = guardRegisterDraft({ initiative: init0, attempts, confidentialTexts: confidentialTexts(init0) });
  const init = clone(init0);
  if (!g.ok) {
    const leaked = g.attempts.some((a) => a.leaks.length);
    addFlags(init, [{ code: leaked ? 'register_draft_leak' : 'steward_output_invalid', message: `Register Steward draft rejected ${g.attempts.length} time(s)${leaked ? ' (leaked detail)' : ''}. Stopped for a person.`, clause: leaked ? 'AIP-06 4.1' : 'AIP-06 2.2' }]);
    init.needsPerson = uniq([...init.needsPerson, 'register_entry']);
    event(init, at, 'register_draft_rejected', null, 'Register entry draft rejected. Stopped for a person.', directory);
    return { init, result: { ok: false, errors: ['steward-output-rejected'], needsPerson: true, attempts: g.attempts } };
  }
  const rejectedFirst = g.attempts.length > 1;
  if (rejectedFirst && g.attempts[0].leaks.length) {
    addFlags(init, [{ code: 'register_draft_leak', message: `First register draft leaked ${uniq(g.attempts[0].leaks.map((l) => l.code)).join(', ')}. Rejected; second draft accepted.`, clause: 'AIP-06 4.1' }]);
  }
  init.registerDraft = g.draft;
  event(init, at, 'register_entry_accepted', null, 'Register entry and monitoring plan accepted.', directory);
  return { init, result: { ok: true, errors: [], attempts: g.attempts } };
}

export function goLive(init0, { by, at }, directory) {
  const errors = [];
  if (![init0.owner, init0.sponsor].includes(personId(by))) errors.push('not-owner-or-sponsor');
  const gate = goLiveGate(init0);
  errors.push(...gate.blockers.map((x) => (x.detail ? `${x.code}:${x.detail}` : x.code)));
  if (errors.length) {
    const init = clone(init0);
    event(init, at, 'go_live_blocked', by, `Go-live blocked: ${gate.blockers.map((x) => x.message).join(' ') || errors.join(', ')}`, directory);
    return fail(init, errors, { blockers: gate.blockers });
  }
  const init = clone(init0);
  init.status = 'LIVE';
  init.goLiveAt = isoDay(at);
  init.nextReview = nextReviewDate(isoDay(at), init.tier, { councilReferral: init.hardStops.length > 0 });
  event(init, at, 'live', by, `Live. Next review ${init.nextReview}.`, directory);
  return { init, result: { ok: true, errors: [], nextReview: init.nextReview } };
}

/** Rows for the weekly digest, derived from the record's events. Metadata only. */
export function digestRows(init) {
  const map = { approved_to_build: 'approved_to_build', live: 'live', rejected: 'rejected', referred_to_council: 'referred_to_council', go_live_blocked: 'go_live_blocked' };
  const rows = [];
  for (const e of init.events) {
    if (!map[e.type]) continue;
    const approval = [...init.approvals].reverse().find((a) => a.at <= e.at);
    rows.push({
      initiativeId: init.id,
      title: init.title,
      tier: init.tier,
      decision: map[e.type],
      decidedByRole: e.type === 'referred_to_council' || e.type === 'go_live_blocked' ? 'AI Governance Hub (code)' : e.type === 'live' ? init.ownerRole : APPROVER_LABELS[approval?.role] ?? 'AI council',
      at: isoDay(e.at),
      nextReview: init.nextReview ?? '',
    });
  }
  return rows.filter((r, i, all) => all.findIndex((x) => x.decision === r.decision) === i);
}
