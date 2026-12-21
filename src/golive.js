/**
 * The go-live gate (AIP-01 7.1). An initiative moves to Live only when code says every condition
 * is met. Nobody, including the council chair, can push past an open item from a card or a chat.
 */

import { REVIEW_LABELS } from './rules.js';

const b = (code, message, detail) => ({ code, message, clause: 'AIP-01 7.1', ...(detail ? { detail } : {}) });

export function goLiveGate(init) {
  const blockers = [];
  if (init.status === 'LIVE') blockers.push(b('already-live', 'The initiative is already live.'));
  else if (init.status !== 'APPROVED_TO_BUILD') blockers.push(b('not-approved', `Status is ${init.status}; approval to build is required first.`));
  for (const [type, r] of Object.entries(init.reviews ?? {})) {
    if (r.status !== 'complete') blockers.push(b('review-incomplete', `${REVIEW_LABELS[type] ?? type} is ${r.status.replace(/_/g, ' ')}.`, type));
  }
  if (!init.registerDraft) blockers.push(b('register-entry-missing', 'No accepted register entry.'));
  if (!init.registerDraft?.monitoring_plan) blockers.push(b('monitoring-plan-missing', 'No accepted monitoring plan.'));
  if ((init.hardStops ?? []).length && !(init.approvals ?? []).some((a) => a.role === 'council' && a.decision === 'approve')) {
    blockers.push(b('open-hard-stop', 'A council referral is open.'));
  }
  return { ok: blockers.length === 0, blockers };
}

/** A short, metadata-only summary of what is still open, for the go-live reminder card. */
export function openItemsSummary(init) {
  const items = goLiveGate(init).blockers.filter((x) => x.code !== 'not-approved' && x.code !== 'already-live');
  if (!items.length) return 'Nothing open';
  const labels = items.map((x) => (x.code === 'review-incomplete' ? `${REVIEW_LABELS[x.detail]} open` : x.message.replace(/\.$/, '')));
  return labels.join('; ').slice(0, 200);
}
