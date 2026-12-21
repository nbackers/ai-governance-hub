/**
 * The AI system register and its dashboard (AIP-01 2.3, AIP-06 2).
 *
 * The Register Steward agent drafts the descriptive parts of an entry and the monitoring plan.
 * Code checks the draft (schema, leaks, completeness) and sets everything that matters itself:
 * tier, status, owner, next review date. A draft that fails twice stops for a person.
 */

import { loadSchema, checkOutput } from './schema.js';
import { findLeaks } from './leaks.js';

let cachedSchema;
const schema = () => (cachedSchema ??= loadSchema('register-entry'));

/**
 * @param {object} input
 * @param {object} input.initiative
 * @param {Array<object|string>} input.attempts raw Register Steward responses
 * @param {string[]} [input.confidentialTexts] findings and document text that must not be copied
 */
export function guardRegisterDraft({ initiative, attempts, confidentialTexts = [] }) {
  const tried = [];
  for (const raw of (attempts ?? []).slice(0, 2)) {
    const r = checkOutput(schema(), raw);
    if (!r.ok) {
      tried.push({ ok: false, errors: r.errors.slice(0, 5), leaks: [] });
      continue;
    }
    const errors = [];
    if (r.value.initiative_id !== initiative.id) errors.push(`initiative_id is ${r.value.initiative_id}, expected ${initiative.id}`);
    const leaks = findLeaks(r.value, { confidentialTexts });
    if (errors.length || leaks.length) {
      tried.push({ ok: false, errors, leaks });
      continue;
    }
    tried.push({ ok: true, errors: [], leaks: [] });
    return { ok: true, draft: r.value, attempts: tried, needsPerson: false };
  }
  return { ok: false, attempts: tried, needsPerson: true };
}

/** One register row per initiative. Steward content, where accepted, adds the monitoring plan. */
export function registerRow(initiative) {
  const d = initiative.registerDraft;
  return {
    initiativeId: initiative.id,
    systemName: d?.system_name ?? initiative.title,
    purpose: d?.purpose ?? initiative.purpose ?? '',
    systemType: initiative.systemType,
    businessUnit: initiative.businessUnit,
    ownerRole: initiative.ownerRole,
    tier: initiative.tier,
    status: initiative.status,
    modelSource: initiative.facts?.modelSource,
    provider: initiative.provider ?? null,
    agentIdentities: (d?.agent_identities ?? []).map((a) => ({
      displayName: a.display_name,
      platform: a.platform,
      entraAgentId: initiative.agentIdentityLinks?.[a.display_name] ?? 'pending',
    })),
    monitoringPlan: d?.monitoring_plan ?? null,
    transparencyNotice: d?.transparency_notice ?? null,
    nextReview: initiative.nextReview ?? null,
    goLiveAt: initiative.goLiveAt ?? null,
  };
}

const IN_ASSESSMENT = ['SUBMITTED', 'ASSESSMENT_REVIEW_REQUIRED', 'NEEDS_PERSON', 'APPROVAL_PENDING'];

/** Dashboard figures for the register. `now` is an ISO date, given, never read from the clock. */
export function dashboard(rows, now) {
  const byTier = { minimal: 0, limited: 0, high: 0, prohibited_pending_review: 0 };
  const byStatus = {};
  const overdue = [];
  const dueSoon = [];
  const soon = new Date(`${now}T00:00:00Z`);
  soon.setUTCDate(soon.getUTCDate() + 30);
  const soonIso = soon.toISOString().slice(0, 10);
  let identities = 0;
  let linked = 0;
  for (const r of rows) {
    if (r.tier in byTier) byTier[r.tier] += 1;
    byStatus[r.status] = (byStatus[r.status] ?? 0) + 1;
    if (r.status === 'LIVE' && r.nextReview) {
      if (r.nextReview < now) overdue.push(r.initiativeId);
      else if (r.nextReview <= soonIso) dueSoon.push(r.initiativeId);
    }
    for (const a of r.agentIdentities ?? []) {
      identities += 1;
      if (a.entraAgentId === 'linked') linked += 1;
    }
  }
  return {
    total: rows.length,
    live: byStatus.LIVE ?? 0,
    inAssessment: IN_ASSESSMENT.reduce((n, s) => n + (byStatus[s] ?? 0), 0),
    approvedToBuild: byStatus.APPROVED_TO_BUILD ?? 0,
    referredToCouncil: byStatus.REFERRED_TO_COUNCIL ?? 0,
    byTier,
    byStatus,
    reviewsOverdue: overdue,
    reviewsDueIn30Days: dueSoon,
    agentIdentities: { total: identities, linked },
  };
}
