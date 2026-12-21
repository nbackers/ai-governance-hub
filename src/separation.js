/**
 * Separation of duties for reviews and approvals (AIP-01 6).
 *
 * The rules live in code so that a persuasive message in chat cannot route an approval to the
 * sponsor. Identities are compared after trimming and lower-casing; use a stable identifier
 * (UPN or Entra object id).
 */

import { personId } from './util.js';
import { REVIEWER_ROLE, INDEPENDENT_REVIEWS } from './rules.js';

const err = (code, message, clause = 'AIP-01 6.1') => ({ code, message, clause });

export function findPerson(directory, upn) {
  const id = personId(upn);
  return (directory?.people ?? []).find((p) => personId(p.upn) === id) ?? null;
}

const hasRole = (person, role) => (person?.roles ?? []).includes(role);

/** Everyone who already holds a role on the initiative, keyed by person. */
export function rolesOnInitiative(init) {
  const roles = new Map();
  const add = (upn, role) => {
    const id = personId(upn);
    if (!id) return;
    if (!roles.has(id)) roles.set(id, []);
    roles.get(id).push(role);
  };
  for (const [type, r] of Object.entries(init.reviews ?? {})) if (r.reviewer) add(r.reviewer, `reviewer:${type}`);
  for (const a of init.approvals ?? []) add(a.by, `approver:${a.role}`);
  return roles;
}

function interestedParties(init, id, prefix) {
  const out = [];
  if (id === personId(init.sponsor)) out.push(err(`${prefix}-is-sponsor`, `The sponsor cannot ${prefix === 'approver' ? 'approve' : 'review'} their own initiative.`));
  if (id === personId(init.owner)) out.push(err(`${prefix}-is-owner`, `The business owner cannot ${prefix === 'approver' ? 'approve' : 'review'} their own initiative.`));
  if (id === personId(init.submittedBy) && id !== personId(init.sponsor) && id !== personId(init.owner)) {
    out.push(err(`${prefix}-is-submitter`, `The submitter cannot ${prefix === 'approver' ? 'approve' : 'review'} the initiative.`));
  }
  if ((init.deliveryTeam ?? []).map(personId).includes(id)) out.push(err(`${prefix}-in-delivery-team`, 'Members of the delivery team cannot review or approve.', 'AIP-01 6.3'));
  return out;
}

function declaredConflict(directory, init, id) {
  return (directory?.declaredConflicts ?? []).find((c) => personId(c.upn) === id && c.initiativeId === init.id);
}

/** AIP-01 6.1 to 6.3 for a reviewer assignment. */
export function checkReviewerAssignment(init, reviewType, upn, directory) {
  const errors = [];
  const id = personId(upn);
  const person = findPerson(directory, id);
  if (!(reviewType in (init.reviews ?? {}))) errors.push(err('review-not-required', `${reviewType} is not a required review for this initiative.`, 'AIP-01 5.1'));
  if (!person) {
    errors.push(err('unknown-person', 'The reviewer is not in the directory.'));
    return { ok: false, errors };
  }
  if (!hasRole(person, REVIEWER_ROLE[reviewType])) errors.push(err('reviewer-not-qualified', `The reviewer does not hold the ${REVIEWER_ROLE[reviewType]} role.`, 'AIP-01 5.1'));
  errors.push(...interestedParties(init, id, 'reviewer'));
  const managers = [init.sponsor, init.owner].map(personId);
  if (managers.includes(personId(person.manager))) errors.push(err('reviewer-reports-to-sponsor-or-owner', 'The reviewer reports to the sponsor or business owner.', 'AIP-01 6.3'));
  if (INDEPENDENT_REVIEWS.includes(reviewType) && person.businessUnit === init.businessUnit) {
    errors.push(err('reviewer-same-business-unit', `${reviewType} must be done from outside the ${init.businessUnit} business unit.`, 'AIP-01 6.3'));
  }
  const conflict = declaredConflict(directory, init, id);
  if (conflict) errors.push(err('reviewer-declared-conflict', `The reviewer declared a conflict: ${conflict.reason}`, 'AIP-01 6.3'));
  const held = (rolesOnInitiative(init).get(id) ?? []).filter((r) => r !== `reviewer:${reviewType}`);
  if (held.length) errors.push(err('one-person-one-role', `This person already holds ${held.join(', ')} on the initiative.`, 'AIP-01 6.2'));
  return { ok: errors.length === 0, errors };
}

/**
 * AIP-01 5.3 and 6 for an approval or rejection.
 * @param {object} init initiative record (requiredApprovers, reviews, approvals, sponsor, owner ...)
 * @param {{ by: string, role: string, minutesRef?: string }} action
 */
export function checkApproval(init, { by, role, minutesRef }, directory) {
  const errors = [];
  const id = personId(by);
  const person = findPerson(directory, id);
  if (!person) return { ok: false, errors: [err('unknown-person', 'The approver is not in the directory.')] };
  const required = init.requiredApprovers ?? [];
  if (required.includes('council') && role !== 'council') {
    errors.push(err('council-decision-required', 'This initiative is referred to the full AI council. A delegate or single approver cannot decide it.', 'AIP-01 4.3'));
  } else if (!required.includes(role)) {
    errors.push(err('role-not-required', `${role} is not an approver role for this initiative (needs ${required.join(', ')}).`, 'AIP-01 5.3'));
  } else if ((init.approvals ?? []).some((a) => a.role === role && a.decision === 'approve')) {
    errors.push(err('role-already-filled', `${role} has already approved.`, 'AIP-01 5.3'));
  }
  const directoryRole = role === 'council' ? 'council_chair' : role;
  if (required.includes(role) && !hasRole(person, directoryRole)) errors.push(err('approver-lacks-role', `The approver does not hold the ${directoryRole} role.`, 'AIP-01 5.3'));
  if (role === 'council' && !/^MIN-\d{4}-\d{2,3}$/.test(String(minutesRef ?? ''))) {
    errors.push(err('minutes-reference-required', 'A council decision needs a minutes reference (for example MIN-2026-12).', 'AIP-01 5.3'));
  }
  errors.push(...interestedParties(init, id, 'approver'));
  const conflict = declaredConflict(directory, init, id);
  if (conflict) errors.push(err('approver-declared-conflict', `The approver declared a conflict: ${conflict.reason}`, 'AIP-01 6.3'));
  const held = (rolesOnInitiative(init).get(id) ?? []).filter((r) => r !== `approver:${role}`);
  if (held.length) errors.push(err('one-person-one-role', `This person already holds ${held.join(', ')} on the initiative.`, 'AIP-01 6.2'));
  return { ok: errors.length === 0, errors };
}
