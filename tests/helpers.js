import { submitInitiative, assess } from '../src/hub.js';
import { loadDirectory } from '../src/scenarios.js';
import { loadPolicyIndex } from '../src/policyIndex.js';

export const directory = loadDirectory();
export const policyIndex = loadPolicyIndex();

export const baseFacts = () => ({
  affected: ['staff'],
  decisionsAboutIndividuals: 'none',
  dataSensitivity: 'internal',
  autonomy: 'draft_for_human',
  regulatedDomain: 'none',
  modelSource: 'approved_platform',
  scale: 'department',
  prohibitedIndicators: [],
});

export const submission = (facts = {}, extra = {}) => ({
  id: 'AIG-2026-0900',
  title: 'Test initiative',
  purpose: 'A synthetic initiative for unit tests.',
  businessUnit: 'Customer Operations',
  systemType: 'agent',
  sponsor: 'megan.bowen@contoso.com',
  owner: 'lee.gu@contoso.com',
  deliveryTeam: ['irvin.sayers@contoso.com'],
  facts: { ...baseFacts(), ...facts },
  ...extra,
});

export const goodAssessment = (tier, over = {}) => ({
  initiative_id: 'AIG-2026-0900',
  recommended_tier: tier,
  findings: [
    { id: 'F1', area: 'privacy', severity: 'low', statement: 'Unit test finding about personal information handling.', citations: [{ policy_id: 'AIP-02', clause: '2.1' }] },
  ],
  suggested_reviews: [],
  document_instructions_detected: false,
  rationale: 'Unit test rationale.',
  ...over,
});

/** A submitted and assessed initiative, ready for reviews and approvals. */
export function assessed(facts = {}, { tier, extra = {}, attempts, documents = [] } = {}) {
  const sub = submitInitiative(submission(facts, extra), { caller: 'lee.gu@contoso.com', at: '2026-12-01T09:00:00Z', directory });
  if (!sub.result.ok) throw new Error(sub.result.errors.join(', '));
  const t = tier ?? sub.init.tier;
  const a = assess(sub.init, { documents, attempts: attempts ?? [goodAssessment(t, { initiative_id: sub.init.id })], policyIndex, at: '2026-12-01T10:00:00Z' }, directory);
  return a.init;
}
