# Design decisions

Last reviewed: December 2026. Each decision says what was chosen, what was rejected, why, and what would change it.

## 1. Agents propose, code decides

**Chosen:** agents ask the intake questions, write cited findings and draft the register entry. Code scores the
facts, sets the tier, picks the reviews and approvers, applies hard stops and holds the go-live gate.

**Rejected:** an assessor agent that sets the tier and the reviews from its reading of the policy.

**Why:** the council needs the same answer for the same facts every time, and an audit trail it can explain. A rule
in code has a test. A rule in a prompt can drift with a model update or be argued with by a proposal document.

**Would change if:** never for the tier and gates. The findings and suggestions can grow as models improve.

## 2. Score facts, not prose

**Chosen:** the intake asks for seven facts with fixed values (who is affected, decisions about individuals, data
sensitivity, autonomy, regulated domain, model source, scale) plus prohibited-practice indicators. Points, thresholds
and floors are in AIP-01 3 and `src/scoring.js`.

**Rejected:** a free-text description scored by a model; a long questionnaire.

**Why:** seven questions are answerable in a chat. Fixed values make the score reproducible and let the assistant
explain why a tier came out as it did.

**Would change if:** the council finds systems consistently landing in the wrong tier. Then change the points or add
a floor, with a scenario that shows the change.

## 3. The model can raise the tier, never lower it

**Chosen:** the final tier is the higher of the policy tier and the model's recommendation. A lower recommendation is
flagged (`model_tier_lower_than_policy`) and ignored.

**Rejected:** averaging, or letting a reviewer accept the model's lower tier.

**Why:** the costly mistake is under-assessing. A model that sees a risk the facts missed should be able to say so; a
model that has been persuaded by a proposal document should not be able to wave it through.

**Would change if:** the facts themselves are wrong. The fix is to correct the facts, which re-scores, not to lower
the tier by hand.

## 4. Tiers informed by common frameworks, without claiming equivalence

**Chosen:** four tiers (minimal, limited, high, prohibited pending review), informed by the risk categories in the EU
AI Act and the NIST AI RMF way of mapping and measuring risk. See [framework-mapping.md](framework-mapping.md).

**Rejected:** using a regulation's categories as the tier names and logic.

**Why:** Contoso's tiers decide internal review effort. They are not a legal classification, and treating them as one
would give false assurance. Legal review is a required review where it matters.

**Would change if:** Contoso's legal team asks for a specific legal classification to be recorded. Add it as a
separate field set by legal review, not by the score.

## 5. Hard stops go to the full council

**Chosen:** prohibited-practice indicators, and fully autonomous decisions about individuals in a regulated domain,
set status to referred to council. Only the full council can decide, recorded by the chair with a minutes reference,
and re-review is every three months.

**Rejected:** a high tier with extra approvers.

**Why:** some uses should not be decided by a delegate under time pressure. Making the referral a status, not a
recommendation, means the approval card cannot even be offered to a delegate.

## 6. A Copilot declarative agent for intake, a Copilot Studio agent for coordination, Foundry for assessment

**Chosen:** the business owner talks to a declarative agent in Microsoft 365 Copilot and Teams. A Copilot Studio agent
runs the workflow with agent flows and posts cards. Foundry Agent Service runs the assessor and the steward with
strict JSON and Azure AI Search grounding.

**Rejected:** one Copilot Studio agent doing everything; a custom web form.

**Why:** intake belongs where people already work, with grounding on what they can see. Coordination is low-code
work with connectors, approvals and cards, which Copilot Studio and Power Automate do well. Assessment needs strict
structured output, a pinned model version and evaluation, which suit pro-code Foundry agents.

**Would change if:** the organisation has no Copilot licences for business owners. A Teams-only Copilot Studio agent
can ask the same questions; the API is the same.

## 7. Work IQ for related work, never for decisions

**Chosen:** Copilot grounding in the declarative agent, and an optional Foundry agent with the Work IQ tool (preview at
the time of writing), find related initiatives for people to look at.

**Rejected:** using Work IQ results to pre-fill facts or adjust the tier.

**Why:** Work IQ returns what the signed-in person can see, which differs between people. That is right for
discovery and wrong for a decision that must be reproducible.

**Would change if:** nothing. If duplicate detection is added, it should run in code on register data.

## 8. Approval cards carry metadata only

**Chosen:** the approval card shows reference, title, business unit, tier, role names, review counts and a flag count.
Findings and citations stay in the hub.

**Rejected:** the full assessment on the card for convenience.

**Why:** cards are forwarded, screenshotted and kept in chat history. The approver opens the hub, where Dataverse
security roles apply, to read the detail.

**Would change if:** Teams cards gain record-level access control that matches the hub's. Even then, keep findings
out of chat history.

## 9. A deterministic outbound allow-list

**Chosen:** every card and email recipient passes `src/outbound.js`: `@contoso.com` by default, strict address
syntax, no look-alike characters, no sub-domain tricks. Blocked recipients are reported, not silently dropped.

**Rejected:** relying on Exchange transport rules or connector DLP alone.

**Why:** platform controls are needed too, but a deterministic check in code is testable and travels with the flow.

## 10. Zero-dependency Node core

**Chosen:** Node 20+ ESM with no runtime dependencies and `node --test`. The Foundry provisioning script is a small
Python file using the azure-ai-projects 2.x shapes, syntax-checked only.

**Rejected:** a framework, a schema library, a rules engine.

**Why:** the rules are short enough to read. No dependencies means no supply chain to patch and the tests run
anywhere in seconds. The JSON Schema checker covers only the keywords the two schemas use.

**Would change if:** the schemas grow beyond that subset. Then use a maintained validator and pin it.

## 11. The register is a by-product of the workflow

**Chosen:** every initiative is a register row from submission. Go-live adds the monitoring plan, agent identities and
next review date. Re-review dates come from the tier.

**Rejected:** a separate inventory that people update by hand.

**Why:** "how many AI systems are live" can only be answered if the register cannot fall behind the approvals.

**Would change if:** Microsoft Agent 365 and Entra Agent ID (preview at the time of writing) become the inventory of
record for agents. Then the hub keeps the governance fields and links to the registry entry rather than duplicating it.
