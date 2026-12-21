# Executive brief: AI Governance Hub

Last reviewed: December 2026. One page for the AI council and its sponsors.

## Outcome

Every AI initiative at Contoso is assessed the same way before build and before go-live, with the reviews the risk
requires, approved by people who are allowed to approve it, and recorded on one register that says how many AI
systems are live and when each is next reviewed.

## Measures

| Measure | Today | Target |
|---|---|---|
| AI systems on a register with owner, tier and next review | Unknown | All live systems |
| Approvals with every required review complete before go-live | Not tracked | All |
| Time from proposal to assessment | Up to a month (monthly meeting) | Days for minimal and limited tier |
| Council time spent on minimal-tier proposals | Most of the agenda | Delegated |
| Re-reviews overdue | Not tracked | None older than 30 days |

## How it works, in plain words

1. A business owner describes the idea to an assistant in Microsoft 365 Copilot or Teams. It asks seven questions and
   shows related work the person can already see.
2. Code turns the answers into a score and a tier. An AI assessor reads the proposal against Contoso's AI policies and
   writes findings, each with a policy clause. It can make the tier higher, never lower.
3. Code decides which reviews are needed (privacy, security, model risk, legal, human oversight, accessibility) and who
   must approve. Sponsors cannot approve their own initiatives, and conflicted reviewers are refused.
4. Approvers get a Teams card and open the hub for the detail. The riskiest uses go to the full council.
5. Nothing goes live until every review is complete and a monitoring plan exists. The register entry, re-review date
   and a weekly decision email follow automatically.

## Risks and controls

| Risk | Control |
|---|---|
| The AI assessor is wrong or manipulated by a proposal | Code sets the tier; citations checked; documents fenced; suspicious assessments go to a person |
| Approval without the right reviews | Go-live gate in code |
| Conflict of interest | Separation-of-duties rules in code, with declared conflicts |
| Confidential detail leaks through Teams or email | Metadata-only cards and digest; Contoso-only recipients |
| False assurance | The hub supports governance; it does not make any system compliant. Tiers are informed by the EU AI Act and NIST AI RMF, not equivalent to them |

## Rollout in stages

1. **Pilot (one quarter):** Customer Operations and Corporate Services. Register the systems already live.
2. **Extend:** all business units; delegate minimal tier; council meets for high tier and referrals.
3. **Connect:** link agent identities to Microsoft Entra Agent ID and Agent 365 (preview at the time of writing);
   report unregistered agents.
4. **Evaluate:** quarterly review of tier outcomes against reviewer judgement; adjust points with the council.

## Cost drivers (no prices)

Microsoft 365 Copilot licences for business owners who use the assistant; Copilot Studio capacity for the
coordinator and flows; Foundry model usage per assessment and register draft; Azure AI Search for the policy index;
Dataverse capacity; reviewer and council time, which should fall for low-risk proposals. Verify licensing in your
tenant.

## Decision needed

Approve a one-quarter pilot with two business units, name the council secretariat as the service owner, and confirm
that the AI use policy (AIP-01) scoring and tier rules are the basis for the pilot.
