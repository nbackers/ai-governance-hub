# Security and compliance

Last reviewed: December 2026.

These controls are designed to **support** an organisation's AI governance and compliance obligations. They do not
make a deployment, or an AI system that passes through the hub, compliant with any law or standard, and nothing here
has been assessed or certified. Run your own threat model, privacy impact assessment and security review before any
real use.

## Principles

1. **Agents propose, code decides.** The impact score, tier, required reviews, approvers, hard stops, separation of
   duties, go-live gate and re-review dates are code in `src/`, with tests. No prompt can change them.
2. **The model may raise the tier, never lower it** (AIP-01 3.5). A lower recommendation is ignored and flagged.
3. **Cited or dropped.** A finding counts only if every citation is a clause in the policy index.
4. **Untrusted by default.** Proposal documents are fenced and scanned before any model sees them. Model output is
   parsed against a strict schema and checked again.
5. **The caller is the identity.** Submitter, reviewer and approver come from the authenticated caller, never from a
   field in a message.
6. **No agent can approve, assign, send or change status.** Those are hub functions called with a person's identity.
7. **Metadata only leaves the hub.** Cards, digests and the register carry an allow-listed set of fields, leak
   checked, to allow-listed recipients.
8. **No secrets.** Placeholders only (`${{NAME}}`). Managed identities and Entra ID; local authentication disabled.

## Threat model

STRIDE threats and the OWASP Top 10 for LLM Applications (2025) that apply to this design.

| Threat | Where | Control | Implemented in |
|---|---|---|---|
| **Prompt injection, indirect** (LLM01) | Uploaded proposal documents | Fenced in `<<<UNTRUSTED_DOCUMENT` markers; spoofed markers neutralised; instruction patterns (approve, skip review, set tier, ignore policy) flagged; a flagged document sends the assessment to a person | `src/fence.js`, `src/hub.js`, `foundry/_common.md`, scenario 06 |
| Injection followed but not detected | Impact Assessor output | Approval-language scan on findings and rationale; the model's own `document_instructions_detected` compared with the fencing result; tier cannot fall | `src/assessment.js`, scenario 06 |
| **Prompt injection, direct** (LLM01) | Copilot or Teams chat | The declarative agent has no approve, assign or status tool; the hub ignores identity claims in chat | `appPackage/ai-plugin.json`, `src/api.js` |
| **Sensitive information disclosure** (LLM02) | Teams cards, digest, register | Field allow-list per card; leak check for long digit runs and six-word runs copied from findings or documents; register draft rejected on contact details | `src/cards.js`, `src/digest.js`, `src/leaks.js`, scenario 13 |
| Confidential detail on an approval card | Teams | The approval card carries counts and roles only; findings stay in the hub behind Dataverse security roles | `flows/cards/approval-request.json`, `dataverse/README.md` |
| **Supply chain** (LLM03) | Actions, SDKs, third-party AI | No runtime dependencies in the core; Dependabot for actions; gitleaks in CI; third-party AI always adds security and legal review (AIP-07 2.1) | `package.json`, `.github/`, `src/rules.js` |
| **Data and model poisoning** (LLM04) | Policy index | Index built only from owned policy files; read-only connection for the agent; citations checked against the same clause list | `knowledge/`, `src/policyIndex.js` |
| **Improper output handling** (LLM05) | Every agent response | Strict JSON schema in Foundry and the full schema again in code; one retry, then a person | `src/schema.js`, `src/assessment.js`, scenario 11 |
| **Excessive agency** (LLM06) | Agents and flows | The assistant can submit (with confirmation) and read; Foundry agents have one read-only search tool or none; flows hold no decision logic | `appPackage/`, `foundry/agents.json`, `flows/README.md` |
| **System prompt leakage** (LLM07) | Agent instructions | Instructions hold no secrets, ids or data; they are published here | `appPackage/instructions.md`, `foundry/`, `copilot-studio/` |
| **Vector and embedding weaknesses** (LLM08) | Policy search, Work IQ grounding | One owned index; Work IQ results are permission-trimmed and advisory only | `foundry/README.md`, `foundry/related-work.md` |
| **Misinformation** (LLM09) | Findings, citations | Invented or missing citations drop the finding and flag it; the code's tier stands regardless | `src/assessment.js`, scenarios 04, 05 |
| **Unbounded consumption** (LLM10) | Agents | Two attempts per agent call; length caps on every free-text field; findings capped at twelve | `src/schema.js`, `foundry/schemas/` |
| Spoofing an approver | Approval card, chat | Approver from the card action's authenticated user; the role and the person checked by code | `src/separation.js` |
| Elevation: sponsor approves own initiative | Decision | Sponsor, owner, submitter and delivery team cannot approve or review; one person one role | `src/separation.js`, scenario 07 |
| Elevation: conflicted reviewer | Review assignment | Declared conflicts, reporting line to sponsor or owner, same business unit for independent reviews | `src/separation.js`, `data/directory.json`, scenario 08 |
| Elevation: delegate approves a referral | Decision | Hard stops require the full council, recorded by the chair with a minutes reference | `src/rules.js`, `src/separation.js`, scenario 03 |
| Tampering: go live early | Status change | Go-live gate: every review complete, register entry and monitoring plan accepted, referral decided, caller is owner or sponsor | `src/golive.js`, scenario 09 |
| Tampering with records | Dataverse | Hub service identity is the only writer; role-based read access; audit on | `dataverse/README.md` |
| Repudiation | Every step | Event per action, including refusals, with actor and clause | `src/hub.js` |
| Information disclosure: wrong recipient | Digest and cards | Outbound allow-list (`@contoso.com` by default); look-alike and sub-domain tricks rejected; blocked recipients reported | `src/outbound.js`, scenario 10 |
| Denial of service on the council | Volume of proposals | Minimal tier goes to a delegate; council time reserved for high and referred initiatives | `src/rules.js` |

Pattern matching cannot catch every injection. The list is a floor, not the control. Even when an injection is missed,
a model that follows it cannot lower the tier, remove a review, invent a citation that survives the guard, approve,
or send anything.

## Microsoft platform controls to switch on

These sit outside the code and should be configured in the tenant and subscription. Verify availability and
licensing in your tenant.

| Control | Product | Why |
|---|---|---|
| Content filters and Prompt Shields | Foundry guardrails (set `FOUNDRY_RAI_POLICY`) | A model-level layer against jailbreaks and document attacks, in addition to the code guards |
| Sensitivity labels and DLP for Copilot | Microsoft Purview | Keep labelled proposal documents out of places they should not go; audit Copilot and agent interactions |
| Data security posture for AI | Microsoft Purview | See sensitive data in prompts and responses across the agents |
| Agent identities and inventory | Microsoft Entra Agent ID and Microsoft Agent 365 (preview at the time of writing) | One identity per agent, owner and sponsor recorded, mapped to the register's `agentIdentities` |
| Conditional Access for agents | Microsoft Entra ID | Limit where and how agent identities and the hub API can be used |
| Threat protection for AI | Microsoft Defender for Cloud and Defender for Cloud Apps | Alerts on suspicious prompts and anomalous use of Foundry and Copilot Studio |
| Managed Environments | Power Platform | DLP policies for connectors, sharing limits, solution checker for the Copilot Studio agent and flows |
| Copilot Studio agent security | Copilot Studio and Power Platform admin centre | Authentication required, no anonymous channel, tenant isolation, audit to Purview |
| Agent and app governance | Microsoft 365 admin centre | Control who can install the declarative agent; review its permissions |

## Privacy

- The Impact Assessor sees role names, not people's names (`foundry/_common.md`).
- The Register Steward sees no findings and no documents.
- Reviewer names appear in the hub only, never on cards or in the digest.
- Telemetry, where added, should carry metadata only: initiative id, tier, status, flag codes.

## Next hardening steps (not implemented)

1. Host the hub API (Azure Functions or Container Apps) with Entra token validation through API Management, and
   private endpoints for Dataverse, Foundry and AI Search.
2. Sign the scenario and evaluation results and run them as a release gate for each new agent version.
3. Add a Purview retention label for initiative records in line with AIP-06.
4. Replace the synthetic directory with Entra ID and HR data for reporting lines and conflicts, and add a periodic
   conflict attestation for reviewers.
5. Link each live agent to its Entra Agent ID automatically when that registry is generally available, and alert on
   agents found in the tenant with no register entry.
6. Add rate limits and a size cap on the intake API, and a malware scan on uploaded documents.
