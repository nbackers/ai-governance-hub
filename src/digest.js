/**
 * The weekly Outlook digest of council decisions. Metadata only, built by code, and every
 * recipient goes through the outbound allow-list (AIP-03 3.3, AIP-06 4.1).
 */

import { guardRecipients } from './outbound.js';
import { findLeaks } from './leaks.js';
import { TIER_LABELS } from './util.js';

export const DIGEST_FIELDS = Object.freeze(['initiativeId', 'title', 'tier', 'decision', 'decidedByRole', 'at', 'nextReview']);

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const DECISION_LABELS = {
  approved_to_build: 'Approved to build',
  live: 'Went live',
  rejected: 'Rejected',
  referred_to_council: 'Referred to council',
  go_live_blocked: 'Go-live blocked',
};

/**
 * @param {object} input
 * @param {Array<object>} input.decisions rows with DIGEST_FIELDS only
 * @param {string[]} input.recipients
 * @param {string} input.weekEnding ISO date
 * @param {string[]} [input.confidentialTexts]
 */
export function buildDigest({ decisions, recipients, weekEnding, confidentialTexts = [], allowedDomains }) {
  const errors = [];
  const rows = (decisions ?? []).map((d) => {
    for (const k of Object.keys(d)) if (!DIGEST_FIELDS.includes(k)) errors.push(`field "${k}" is not allowed in the digest`);
    return Object.fromEntries(DIGEST_FIELDS.map((k) => [k, d[k] ?? '']));
  });
  const leaks = findLeaks(rows, { confidentialTexts });
  for (const l of leaks) errors.push(`leak: ${l.code} in ${l.path}`);
  const guard = guardRecipients(recipients, allowedDomains ? { allowedDomains } : {});
  const subject = `AI council decisions, week ending ${weekEnding}`;
  if (errors.length) return { ok: false, send: false, errors, to: guard.allowed, blocked: guard.blocked, subject };

  const text = [
    subject,
    '',
    ...rows.map((r) => `${r.initiativeId}  ${r.title}  ${TIER_LABELS[r.tier] ?? r.tier}  ${DECISION_LABELS[r.decision] ?? r.decision}  ${r.decidedByRole}  next review ${r.nextReview || 'set at go-live'}`),
    '',
    'Metadata only. Assessments, findings and review notes are in the AI Governance Hub.',
  ].join('\n');
  const html = [
    `<p>${esc(subject)}</p>`,
    '<table><thead><tr><th>Initiative</th><th>Title</th><th>Tier</th><th>Decision</th><th>Decided by</th><th>Next review</th></tr></thead><tbody>',
    ...rows.map((r) => `<tr><td>${esc(r.initiativeId)}</td><td>${esc(r.title)}</td><td>${esc(TIER_LABELS[r.tier] ?? r.tier)}</td><td>${esc(DECISION_LABELS[r.decision] ?? r.decision)}</td><td>${esc(r.decidedByRole)}</td><td>${esc(r.nextReview || 'Set at go-live')}</td></tr>`),
    '</tbody></table>',
    '<p>Metadata only. Assessments, findings and review notes are in the AI Governance Hub.</p>',
  ].join('');
  return { ok: true, send: guard.send, errors: [], to: guard.allowed, blocked: guard.blocked, subject, text, html, rows };
}
