/**
 * Builds demo/data.js from the scenarios, the register seed and the card templates, so the
 * static demo shows exactly what the code produces. Deterministic: no clock, no randomness.
 *
 *   node scripts/build-demo-data.mjs           write demo/data.js
 *   node scripts/build-demo-data.mjs --check   exit 1 if demo/data.js is out of date
 */

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadScenarios, runScenario, loadDirectory, loadPolicyIndex, registerRow, dashboard, openItemsSummary, REVIEW_LABELS, APPROVER_LABELS, TIER_LABELS } from '../src/index.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const DATA_JS = join(ROOT, 'demo', 'data.js');
const DEFAULT_INITIATIVE = 'AIG-2026-0142';

const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));

function initiativeView(scenario, init, steps) {
  return {
    scenario: { file: scenario.file, id: scenario.id, title: scenario.title, fault: scenario.fault ?? null },
    ...pick(init, ['id', 'title', 'purpose', 'businessUnit', 'systemType', 'provider', 'sponsor', 'owner', 'sponsorRole', 'ownerRole', 'deliveryTeam', 'facts', 'policy', 'tier', 'status', 'flags', 'hardStops', 'reviews', 'requiredApprovers', 'approvals', 'events', 'needsPerson', 'submittedAt', 'approvedAt', 'goLiveAt', 'nextReview', 'registerDraft']),
    assessment: init.assessment ? pick(init.assessment, ['modelTier', 'supportedFindings', 'rejectedFindings', 'rationale']) : null,
    documents: (init.assessment?.documents ?? []).map((d) => pick(d, ['name', 'flags', 'patterns', 'chars'])),
    openItems: openItemsSummary(init),
    refusals: steps.slice(2).filter((s) => !s.ok && s.errors?.length).map((s) => ({ action: s.action, errors: s.errors })),
  };
}

function copilotConversation(init, people, related) {
  const f = init.facts;
  return [
    { from: 'user', text: 'I want to use AI to triage customer complaints.' },
    { from: 'agent', text: 'I can help you submit that to the AI council. First, a few questions. Who would be affected by it: staff, customers, or members of the public?' },
    { from: 'user', text: 'Customers write the complaints. Our complaints officers use the output.' },
    { from: 'agent', text: 'Will it make or inform decisions about individual customers, and will a person check each result before anything happens?' },
    { from: 'user', text: 'It suggests a theme and urgency and drafts a routing. An officer accepts or changes every one.' },
    { from: 'agent', text: 'Thanks. Which model or service would it use?' },
    { from: 'user', text: 'A classification service from Fabrikam that we already license.' },
    {
      from: 'agent',
      text: 'Before you submit: I found related work you can see. Check whether these overlap with your idea.',
      citations: related,
    },
    {
      from: 'agent',
      card: {
        title: 'Ready to submit',
        facts: [
          ['Title', init.title],
          ['Business unit', init.businessUnit],
          ['Affected', f.affected.join(', ')],
          ['Decisions about individuals', f.decisionsAboutIndividuals],
          ['Data', f.dataSensitivity.replace(/_/g, ' ')],
          ['Autonomy', f.autonomy.replace(/_/g, ' ')],
          ['Model source', f.modelSource.replace(/_/g, ' ')],
          ['Provider', init.provider],
          ['Scale', f.scale],
          ['Sponsor', people[init.sponsor]?.displayName ?? init.sponsor],
        ],
        note: 'The hub, not this assistant, sets the risk tier and the reviews. You will get a Teams message when the council secretariat confirms the assessment.',
        actions: ['Submit', 'Change an answer'],
      },
    },
    { from: 'user', text: 'Submit' },
    {
      from: 'agent',
      text: `Submitted as ${init.id}. The hub's provisional tier is ${TIER_LABELS[init.policy.tier] ?? init.policy.tier} (score ${init.policy.score}), so it needs ${Object.keys(init.reviews).length} reviews before go-live and approval from the AI council chair and a business risk owner. I cannot approve it or change the tier.`,
    },
  ];
}

export function buildDemoData() {
  const directory = loadDirectory();
  const people = Object.fromEntries(directory.people.map((p) => [p.upn, { displayName: p.displayName, jobTitle: p.jobTitle, roles: p.roles }]));
  const seed = JSON.parse(readFileSync(join(ROOT, 'data', 'register-seed.json'), 'utf8'));

  const initiatives = {};
  const scenarioSummaries = [];
  let approvalCard = null;
  let digest = null;
  for (const s of loadScenarios()) {
    const { init, steps } = runScenario(s, { directory });
    if (!init) continue;
    initiatives[init.id] = initiativeView(s, init, steps);
    scenarioSummaries.push({ file: s.file, title: s.title, fault: s.fault ?? null, initiativeId: init.id, status: init.status, tier: init.tier, flags: init.flags.length, refusals: initiatives[init.id].refusals.length });
    s.steps.forEach((step, i) => {
      const r = steps[i + 2];
      if (step.action === 'card' && step.type === 'approval-request' && init.id === DEFAULT_INITIATIVE && !approvalCard) approvalCard = { initiativeId: init.id, card: r.card, data: r.data, to: r.to, blocked: r.blocked };
      if (step.action === 'digest' && !digest) digest = pick(r, ['subject', 'to', 'blocked', 'html', 'text', 'rows']);
    });
  }

  const rows = [...seed.rows, ...Object.values(initiatives).map((v) => registerRow(v))].sort((a, b) => a.initiativeId.localeCompare(b.initiativeId));
  const main = initiatives[DEFAULT_INITIATIVE];
  const related = [
    { title: `${'AIG-2026-0012'} Customer hardship screening support (AI register)`, where: 'AI Governance Hub register', why: 'Live high-tier system in the same business unit that already routes hardship cases to a person.' },
    { title: 'Complaints handling procedure 2026.docx', where: 'Customer Operations SharePoint', why: 'Defines the routing rules a triage suggestion would follow.' },
    { title: 'Complaints volume review (Teams meeting recap)', where: 'Teams, 12 November 2026', why: 'Discussed first-day sorting effort and an AI pilot idea.' },
  ];

  const policyIndex = loadPolicyIndex();
  const clauses = {};
  for (const v of Object.values(initiatives)) {
    const refs = [
      ...(v.assessment?.supportedFindings ?? []).flatMap((f) => f.citations.map((c) => `${c.policy_id} ${c.clause}`)),
      ...v.flags.map((f) => f.clause),
      ...v.hardStops.map((h) => h.clause),
      ...(v.policy.floorsApplied ?? []).map((f) => f.clause),
      ...Object.values(v.reviews ?? {}).map((r) => r.clause),
    ];
    for (const ref of refs.filter(Boolean)) {
      const [pid, cl] = ref.split(' ');
      const c = policyIndex.get(pid, cl);
      if (c) clauses[ref] = { title: c.title, text: c.text };
    }
  }

  return {
    generatedFrom: 'examples/scenarios, data/register-seed.json, flows/cards (scripts/build-demo-data.mjs)',
    asAt: seed.asAt,
    defaultInitiative: DEFAULT_INITIATIVE,
    labels: { reviews: REVIEW_LABELS, approvers: APPROVER_LABELS, tiers: TIER_LABELS },
    people,
    clauses: Object.fromEntries(Object.entries(clauses).sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true }))),
    register: { rows, dashboard: dashboard(rows, seed.asAt) },
    initiatives,
    scenarios: scenarioSummaries,
    copilot: copilotConversation(main, people, related),
    teams: approvalCard,
    outlook: digest,
  };
}

export const renderDataJs = (data) => `// Generated by scripts/build-demo-data.mjs from synthetic fixtures. Do not edit by hand.\nwindow.HUB_DATA = ${JSON.stringify(data, null, 1)};\n`;

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const js = renderDataJs(buildDemoData());
  if (process.argv.includes('--check')) {
    const current = existsSync(DATA_JS) ? readFileSync(DATA_JS, 'utf8').replace(/\r\n/g, '\n') : '';
    if (current !== js) {
      console.error('demo/data.js is out of date. Run: npm run demo:data');
      process.exit(1);
    }
    console.log('demo/data.js is up to date.');
  } else {
    writeFileSync(DATA_JS, js, 'utf8');
    console.log(`Wrote ${DATA_JS} (${js.length} bytes).`);
  }
}
