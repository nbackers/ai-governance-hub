# Framework mapping

Last reviewed: December 2026.

This page shows how the hub's controls are **informed by** two widely used frameworks: the NIST AI Risk Management
Framework (AI RMF 1.0) and ISO/IEC 42001 (AI management systems). It also notes how the tiers relate to the EU AI Act's
risk categories.

It is not a compliance mapping. Using the hub does not make Contoso, or any AI system, conformant with these
frameworks or compliant with any law. The mapping is at the level of functions and themes only, from a general reading
of the frameworks; verify against the current texts before relying on it, and involve your legal and risk teams.

## NIST AI RMF functions

| Function | What the function is about (paraphrased) | Hub controls informed by it | Where |
|---|---|---|---|
| **Govern** | Policies, roles, accountability and a culture of risk management across the AI lifecycle | AI policy set with numbered clauses; named roles (sponsor, owner, secretariat, reviewers, approvers); separation of duties; council referral for hard stops; event log of every action and refusal | `knowledge/AIP-01`, `src/separation.js`, `src/rules.js`, `src/hub.js` |
| **Map** | Understand the context, intended use, people affected and potential impacts | Seven intake facts (who is affected, decisions about individuals, data, autonomy, regulated domain, model source, scale); prohibited-practice indicators; related-work discovery | `src/scoring.js`, `appPackage/instructions.md`, `foundry/related-work.md` |
| **Measure** | Assess, analyse and track risks with appropriate methods | Deterministic impact score and tier; cited findings checked against policy; model risk review; monitoring measures required before go-live | `src/scoring.js`, `src/assessment.js`, `foundry/register-steward.md` |
| **Manage** | Prioritise and act on risks, respond and recover, and monitor over time | Required reviews by tier; approvers by tier; go-live gate; re-review dates by tier; stop procedure and incident route in the monitoring plan; overdue re-reviews on the dashboard | `src/rules.js`, `src/golive.js`, `src/register.js` |

The NIST AI RMF also describes characteristics of trustworthy AI (for example valid and reliable, safe, secure and
resilient, accountable and transparent, explainable, privacy-enhanced, fair). The review types map loosely to these:
model risk review (valid, reliable, fair), security review (secure, resilient), privacy impact assessment
(privacy-enhanced), human oversight design and records and transparency policy (accountable, transparent,
explainable).

## ISO/IEC 42001 themes

ISO/IEC 42001 sets out requirements for an AI management system. The hub is a tool inside such a system, not the
system itself.

| Theme | Hub controls informed by it | Gaps the organisation fills |
|---|---|---|
| Context, scope and leadership | AI council, sponsor and owner on every initiative | Management system scope, leadership commitment and resourcing |
| AI policy and objectives | AIP-01 to AIP-07 (synthetic here) | Approved, owned and reviewed policies |
| Roles, responsibilities and competence | Hub roles in the directory; reviewer roles checked by code | Training and competence records |
| Risk assessment and treatment | Impact score, tiers, findings, required reviews, hard stops | Organisation-level risk appetite and criteria |
| AI system impact assessment | Intake facts and Impact Assessor findings; privacy impact assessment where personal data is involved | Assessment methods for specific domains |
| Operational control and lifecycle | Approved to build, go-live gate, monitoring plan, re-review | Change management for live systems |
| Third-party and supplier relationships | AIP-07; external models and third-party services always add security and legal review | Contract terms and supplier assessment |
| Documentation and records | Event log, register entry, transparency notice (AIP-06) | Retention schedule and records management |
| Performance evaluation and improvement | Dashboard (overdue re-reviews, tiers, statuses); scenarios as regression tests | Internal audit, management review, corrective action |

## EU AI Act risk categories

The hub's tiers are informed by the Act's broad risk-based structure. They are Contoso's internal review levels, not
a legal classification.

| Hub tier | Loosely informed by | Important difference |
|---|---|---|
| Prohibited pending review | The Act's prohibited practices | The hub does not decide that a practice is prohibited. An indicator sends the initiative to the full council and legal review |
| High | The Act's high-risk category, for example uses in employment, credit and essential services | The hub's high tier is reached by score and floors. A system can be high tier here and not high-risk under the Act, or the reverse; legal review decides the legal question |
| Limited | The Act's transparency obligations for certain systems | The hub requires a transparency notice for every live system, not only those the Act names |
| Minimal | Systems with no specific obligations under the Act | Minimal tier still needs a register entry, a monitoring plan and a 12-month re-review |

Obligations under the Act depend on role (for example provider or deployer), timing and the final text and guidance.
None of that is assessed by the hub.
