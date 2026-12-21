/**
 * Impact scoring and tiering. Code decides the tier from the facts of the initiative (AIP-01 3).
 *
 * Informed by common risk frameworks (the EU AI Act's risk categories, the NIST AI RMF) but not
 * equivalent to any of them. Contoso's own policy sets the points and thresholds; replace them with
 * yours. Deterministic: the same facts always give the same tier.
 */

import { maxTier } from './util.js';

export const FACT_VALUES = Object.freeze({
  affected: ['staff', 'customers', 'public'],
  decisionsAboutIndividuals: ['none', 'informs', 'determines'],
  dataSensitivity: ['public', 'internal', 'confidential', 'personal', 'sensitive_personal'],
  autonomy: ['suggest', 'draft_for_human', 'act_with_approval', 'act_autonomously'],
  regulatedDomain: ['none', 'credit', 'insurance', 'employment', 'health', 'education', 'essential_services'],
  modelSource: ['approved_platform', 'external_model', 'third_party_service'],
  scale: ['team', 'department', 'enterprise', 'external_users'],
  prohibitedIndicators: [
    'social_scoring',
    'workplace_emotion_inference',
    'biometric_categorisation',
    'untargeted_facial_scraping',
    'manipulative_techniques',
  ],
});

/** AIP-01 3.2 */
export const POINTS = Object.freeze({
  affected: { staff: 1, customers: 2, public: 3 },
  decisionsAboutIndividuals: { none: 0, informs: 2, determines: 4 },
  dataSensitivity: { public: 0, internal: 1, confidential: 2, personal: 2, sensitive_personal: 4 },
  autonomy: { suggest: 0, draft_for_human: 1, act_with_approval: 2, act_autonomously: 4 },
  regulatedDomain: { none: 0, credit: 3, insurance: 3, employment: 3, health: 3, education: 3, essential_services: 3 },
  modelSource: { approved_platform: 0, external_model: 1, third_party_service: 2 },
  scale: { team: 0, department: 1, enterprise: 2, external_users: 3 },
});

/** AIP-01 3.3 */
export const THRESHOLDS = Object.freeze({ limited: 5, high: 10 });

export const isPersonal = (f) => f.dataSensitivity === 'personal' || f.dataSensitivity === 'sensitive_personal';
export const affectsExternal = (f) => f.affected.includes('customers') || f.affected.includes('public');

/**
 * Validate the facts an intake produces. Unknown or missing values are errors: a fact the code
 * cannot score cannot be assumed to be low.
 */
export function validateFacts(facts) {
  const errors = [];
  if (!facts || typeof facts !== 'object') return { ok: false, errors: ['facts: required'] };
  const affected = facts.affected;
  if (!Array.isArray(affected) || affected.length === 0) errors.push('affected: at least one group required');
  else for (const a of affected) if (!FACT_VALUES.affected.includes(a)) errors.push(`affected: unknown value "${a}"`);
  for (const k of ['decisionsAboutIndividuals', 'dataSensitivity', 'autonomy', 'regulatedDomain', 'modelSource', 'scale']) {
    if (!FACT_VALUES[k].includes(facts[k])) errors.push(`${k}: unknown or missing value "${facts[k] ?? ''}"`);
  }
  const pi = facts.prohibitedIndicators ?? [];
  if (!Array.isArray(pi)) errors.push('prohibitedIndicators: must be a list');
  else for (const p of pi) if (!FACT_VALUES.prohibitedIndicators.includes(p)) errors.push(`prohibitedIndicators: unknown value "${p}"`);
  return { ok: errors.length === 0, errors };
}

/** Score the facts (AIP-01 3.2). Returns the total and one factor per fact, for the record. */
export function scoreImpact(facts) {
  const v = validateFacts(facts);
  if (!v.ok) throw new Error(`Invalid facts: ${v.errors.join('; ')}`);
  const top = facts.affected.reduce((best, a) => (POINTS.affected[a] > POINTS.affected[best] ? a : best), facts.affected[0]);
  const factors = [
    { fact: 'affected', value: top, points: POINTS.affected[top] },
    ...['decisionsAboutIndividuals', 'dataSensitivity', 'autonomy', 'regulatedDomain', 'modelSource', 'scale'].map((k) => ({
      fact: k,
      value: facts[k],
      points: POINTS[k][facts[k]],
    })),
  ];
  return { score: factors.reduce((s, f) => s + f.points, 0), factors, clause: 'AIP-01 3.2' };
}

export function tierFromScore(score) {
  if (score >= THRESHOLDS.high) return 'high';
  if (score >= THRESHOLDS.limited) return 'limited';
  return 'minimal';
}

/** AIP-01 3.4: floors that apply whatever the score. */
export function floors(facts) {
  const out = [];
  if (facts.regulatedDomain !== 'none' && facts.decisionsAboutIndividuals !== 'none') {
    out.push({ code: 'regulated-decision-about-individuals', tier: 'high', clause: 'AIP-01 3.4' });
  }
  if (facts.dataSensitivity === 'sensitive_personal') {
    out.push({ code: 'sensitive-personal-information', tier: 'high', clause: 'AIP-01 3.4' });
  }
  if (facts.autonomy === 'act_autonomously' && affectsExternal(facts)) {
    out.push({ code: 'autonomous-on-customers-or-public', tier: 'high', clause: 'AIP-01 3.4' });
  }
  return out;
}

/** The policy tier: score, then floors, then prohibited indicators (AIP-01 3.3, 3.4, 4.2). */
export function determineTier(facts) {
  const { score, factors } = scoreImpact(facts);
  const scoreTier = tierFromScore(score);
  const applied = floors(facts);
  let tier = applied.reduce((t, f) => maxTier(t, f.tier), scoreTier);
  const prohibited = [...(facts.prohibitedIndicators ?? [])];
  if (prohibited.length) tier = 'prohibited_pending_review';
  return { tier, score, scoreTier, factors, floorsApplied: applied, prohibitedIndicators: prohibited };
}
