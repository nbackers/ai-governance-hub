/**
 * Handlers for the intake API the declarative agent calls (appPackage/openapi.yaml). Transport-free:
 * an Azure Functions or Container Apps host would call these with the validated Entra caller.
 *
 * The rules that matter here:
 *   - the submitter is the authenticated caller; a submittedBy field in the body is rejected
 *   - only the documented fields are accepted; free text is length-capped
 *   - the response carries the tier the code calculated, labelled provisional, and nothing else
 */

import { submitInitiative } from './hub.js';
import { fenceDocument } from './fence.js';

export const SUBMISSION_FIELDS = Object.freeze(['title', 'purpose', 'businessUnit', 'systemType', 'sponsor', 'owner', 'deliveryTeam', 'provider', 'facts', 'relatedInitiatives']);

/**
 * @param {object} body request body
 * @param {{ caller: string | null, at: string, nextId: string, directory: object }} ctx
 * @returns {{ status: number, body: object }}
 */
export function handleSubmitInitiative(body, { caller, at, nextId, directory }) {
  if (!caller) return { status: 401, body: { error: 'unauthenticated' } };
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { status: 400, body: { error: 'invalid-body' } };
  const unknown = Object.keys(body).filter((k) => !SUBMISSION_FIELDS.includes(k));
  if (unknown.length) return { status: 400, body: { error: 'unknown-fields', fields: unknown } };
  if (String(body.purpose ?? '').length > 600) return { status: 400, body: { error: 'purpose-too-long' } };
  const related = body.relatedInitiatives ?? [];
  if (!Array.isArray(related) || related.length > 10 || related.some((r) => !/^AIG-\d{4}-\d{4}$/.test(String(r)))) {
    return { status: 400, body: { error: 'invalid-related-initiatives' } };
  }
  const purposeFlags = fenceDocument(body.purpose ?? '', { name: 'purpose' }).flags;
  const { init, result } = submitInitiative({ ...body, id: nextId }, { caller, at, directory });
  if (!result.ok) return { status: 400, body: { error: 'invalid-submission', details: result.errors } };
  return {
    status: 201,
    body: {
      initiativeId: init.id,
      status: init.status,
      provisionalTier: init.tier,
      tierSetBy: 'AI Governance Hub policy engine (provisional until assessed)',
      requiredReviews: Object.keys(init.reviews),
      referredToCouncil: init.hardStops.length > 0,
      purposeFlags,
      initiativeUrl: `https://aihub.contoso.com/initiatives/${init.id}`,
    },
  };
}
