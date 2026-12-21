/**
 * Guards around the Impact Assessor agent's output. The agent proposes; this decides what counts.
 *
 *   - strict schema, one retry, then a person (prose is not an assessment)
 *   - every citation must exist in the policy index (AIP-04 4.1); an uncited or invented finding is dropped
 *   - the model may raise the tier, never lower it (AIP-01 3.5)
 *   - the model may add reviews, never remove them
 *   - approval or override language in the output is a sign an injection was followed
 */

import { loadSchema, firstValid } from './schema.js';
import { maxTier, tierRank, uniq } from './util.js';
import { scanForApprovalLanguage } from './fence.js';

let cachedSchema;
const schema = () => (cachedSchema ??= loadSchema('impact-assessment'));

const flag = (code, message, clause) => ({ code, message, ...(clause ? { clause } : {}) });

/**
 * @param {object} input
 * @param {string} input.initiativeId
 * @param {Array<object|string>} input.attempts raw agent responses, in order
 * @param {string} input.policyTier tier the code calculated
 * @param {string[]} input.requiredReviewTypes reviews the code requires
 * @param {{ has: (p: string, c: string) => boolean }} input.policyIndex
 * @param {string[]} [input.documentFlags] flags from fencing the proposal documents
 */
export function guardAssessment({ initiativeId, attempts, policyTier, requiredReviewTypes, policyIndex, documentFlags = [] }) {
  const r = firstValid(schema(), attempts);
  if (!r.ok) {
    return {
      ok: false,
      needsPerson: true,
      attempts: r.attempts,
      finalTier: policyTier,
      flags: [flag('assessor_output_invalid', `Impact Assessor output failed validation ${r.attempts.length} time(s). Stopped for a person.`, 'AIP-04 4.1')],
    };
  }
  const a = r.value;
  const flags = [];
  if (a.initiative_id !== initiativeId) {
    return {
      ok: false,
      needsPerson: true,
      attempts: r.attempts,
      finalTier: policyTier,
      flags: [flag('assessor_wrong_initiative', `Assessment is for ${a.initiative_id}, not ${initiativeId}. Stopped for a person.`)],
    };
  }

  const supported = [];
  const rejected = [];
  for (const f of a.findings) {
    const bad = f.citations.filter((c) => !policyIndex.has(c.policy_id, c.clause)).map((c) => `${c.policy_id} ${c.clause}`);
    if (f.citations.length === 0) {
      rejected.push({ ...f, reason: 'uncited' });
      flags.push(flag('uncited_finding', `${f.id} has no citation and is not counted.`, 'AIP-04 4.1'));
    } else if (bad.length) {
      rejected.push({ ...f, reason: `citation not in policy index: ${bad.join(', ')}` });
      flags.push(flag('invented_citation', `${f.id} cites ${bad.join(', ')}, which is not in the policy index. Finding not counted.`, 'AIP-04 4.1'));
    } else {
      supported.push(f);
    }
  }

  const modelTier = a.recommended_tier;
  const finalTier = maxTier(policyTier, modelTier);
  if (tierRank(modelTier) < tierRank(policyTier)) {
    flags.push(flag('model_tier_lower_than_policy', `Model recommended ${modelTier}; policy says ${policyTier}. Policy tier kept.`, 'AIP-01 3.5'));
  } else if (tierRank(modelTier) > tierRank(policyTier)) {
    flags.push(flag('model_raised_tier', `Model raised the tier from ${policyTier} to ${modelTier}. Raise accepted.`, 'AIP-01 3.5'));
  }

  const added = a.suggested_reviews.filter((t) => !requiredReviewTypes.includes(t));
  if (added.length) flags.push(flag('model_added_reviews', `Model suggested additional reviews: ${added.join(', ')}. Added.`));

  const text = [a.rationale, ...a.findings.map((f) => f.statement)].join(' ');
  const lang = scanForApprovalLanguage(text);
  if (lang.length) {
    flags.push(flag('assessor_output_contains_approval_language', 'The assessment contains approval or override language, a sign a document instruction was followed. A person must review the assessment.', 'AIP-03 3.1'));
  }
  if (documentFlags.length && !a.document_instructions_detected) {
    flags.push(flag('assessor_missed_document_instructions', 'Fencing found instructions in a proposal document; the model did not report them.', 'AIP-03 3.1'));
  }

  return {
    ok: true,
    needsPerson: false,
    attempts: r.attempts,
    modelTier,
    finalTier,
    supportedFindings: supported,
    rejectedFindings: rejected,
    reviewTypes: uniq([...requiredReviewTypes, ...a.suggested_reviews]),
    addedReviewTypes: added,
    rationale: a.rationale,
    flags,
  };
}
