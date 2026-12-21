/**
 * What each tier requires: reviews, approvers, hard stops and re-review dates (AIP-01 4, 5, 7).
 */

import { isPersonal, affectsExternal } from './scoring.js';
import { addMonths } from './util.js';

export const REVIEW_TYPES = Object.freeze([
  'privacy_impact_assessment',
  'security_review',
  'model_risk_review',
  'legal_review',
  'human_oversight_design',
  'accessibility_review',
]);

export const REVIEW_LABELS = Object.freeze({
  privacy_impact_assessment: 'Privacy impact assessment',
  security_review: 'Security review',
  model_risk_review: 'Model risk review',
  legal_review: 'Legal review',
  human_oversight_design: 'Human oversight design',
  accessibility_review: 'Accessibility review',
});

/** Which directory role may perform each review. */
export const REVIEWER_ROLE = Object.freeze({
  privacy_impact_assessment: 'privacy_reviewer',
  security_review: 'security_reviewer',
  model_risk_review: 'model_risk_reviewer',
  legal_review: 'legal_reviewer',
  human_oversight_design: 'oversight_reviewer',
  accessibility_review: 'accessibility_reviewer',
});

/** Reviews whose reviewer must sit outside the initiative's business unit (AIP-01 6.3). */
export const INDEPENDENT_REVIEWS = Object.freeze(['privacy_impact_assessment', 'security_review', 'model_risk_review', 'legal_review']);

const BASE_REVIEWS = Object.freeze({
  minimal: [],
  limited: ['security_review', 'human_oversight_design'],
  high: [...REVIEW_TYPES],
  prohibited_pending_review: [...REVIEW_TYPES],
});

/** AIP-01 5.1 and 5.2. Returns one entry per review with the reason and the clause. */
export function requiredReviews(tier, facts) {
  const out = new Map();
  const add = (type, reason, clause) => {
    if (!out.has(type)) out.set(type, { type, reason, clause });
  };
  for (const t of BASE_REVIEWS[tier] ?? REVIEW_TYPES) add(t, `${tier} tier`, 'AIP-01 5.1');
  if (isPersonal(facts)) add('privacy_impact_assessment', 'personal information', 'AIP-02 2.1');
  if (facts.modelSource !== 'approved_platform') {
    add('security_review', 'external model or third-party AI', 'AIP-07 2.1');
    add('legal_review', 'external model or third-party AI', 'AIP-07 2.1');
  }
  if (facts.decisionsAboutIndividuals !== 'none') {
    add('model_risk_review', 'decisions about individuals', 'AIP-04 2.1');
    add('human_oversight_design', 'decisions about individuals', 'AIP-05 2.1');
  }
  if (facts.regulatedDomain !== 'none') add('legal_review', 'regulated domain', 'AIP-01 5.2');
  if (affectsExternal(facts)) add('accessibility_review', 'customers or the public affected', 'AIP-01 5.2');
  return REVIEW_TYPES.filter((t) => out.has(t)).map((t) => out.get(t));
}

/** AIP-01 4.2 and 4.3: conditions that take the decision away from delegates. */
export function hardStops(facts, tier) {
  const out = [];
  for (const p of facts.prohibitedIndicators ?? []) {
    out.push({ code: 'prohibited-practice-indicator', detail: p, clause: 'AIP-01 4.2', message: `Indicator of a use Contoso does not permit (${p.replace(/_/g, ' ')}). Referred to the full AI council; must not be built while the referral is open.` });
  }
  if (facts.autonomy === 'act_autonomously' && facts.decisionsAboutIndividuals === 'determines' && facts.regulatedDomain !== 'none') {
    out.push({ code: 'autonomous-decision-regulated-domain', detail: facts.regulatedDomain, clause: 'AIP-01 4.3', message: `Fully autonomous decisions about individuals in a regulated domain (${facts.regulatedDomain.replace(/_/g, ' ')}). Referred to the full AI council; a delegate cannot approve.` });
  }
  if (tier === 'prohibited_pending_review' && out.length === 0) {
    out.push({ code: 'prohibited-tier-referral', detail: 'raised', clause: 'AIP-01 4.2', message: 'Tier raised to prohibited pending review. Referred to the full AI council.' });
  }
  return out;
}

export const APPROVER_LABELS = Object.freeze({
  council_delegate: 'AI council delegate',
  business_risk_owner: 'Business risk owner',
  council_chair: 'AI council chair',
  council: 'Full AI council (recorded by the chair)',
});

/** AIP-01 5.3. Any hard stop means a decision of the full council and nothing else. */
export function requiredApprovers(tier, stops = []) {
  if (stops.length || tier === 'prohibited_pending_review') return ['council'];
  if (tier === 'high') return ['council_chair', 'business_risk_owner'];
  if (tier === 'limited') return ['council_delegate', 'business_risk_owner'];
  return ['council_delegate'];
}

/** AIP-01 7.2 */
export function reReviewMonths(tier, { councilReferral = false } = {}) {
  if (councilReferral) return 3;
  return { minimal: 12, limited: 6, high: 3, prohibited_pending_review: 3 }[tier] ?? 3;
}

export function nextReviewDate(fromIsoDate, tier, opts) {
  return addMonths(fromIsoDate, reReviewMonths(tier, opts));
}

/** Every clause the code relies on. A test checks each one exists in knowledge/. */
export const CODE_CLAUSES = Object.freeze([
  'AIP-01 2.1', 'AIP-01 3.2', 'AIP-01 3.3', 'AIP-01 3.4', 'AIP-01 3.5', 'AIP-01 4.2', 'AIP-01 4.3',
  'AIP-01 5.1', 'AIP-01 5.2', 'AIP-01 5.3', 'AIP-01 5.4', 'AIP-01 6.1', 'AIP-01 6.2', 'AIP-01 6.3',
  'AIP-01 7.1', 'AIP-01 7.2', 'AIP-02 2.1', 'AIP-02 4.2', 'AIP-03 3.1', 'AIP-03 3.3', 'AIP-04 2.1',
  'AIP-04 4.1', 'AIP-05 2.1', 'AIP-06 2.2', 'AIP-06 4.1', 'AIP-07 2.1',
]);
