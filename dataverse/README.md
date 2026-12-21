# Dataverse tables

Publisher prefix `aig_`. One row per initiative, with child tables for the assessment, reviews, approvals, register entry and an append-only event log. The fields mirror the record `src/hub.js` builds.

## aig_initiative

| Column | Type | Notes |
|---|---|---|
| aig_initiativeid | Unique identifier | Primary key |
| aig_reference | Text (14) | `AIG-YYYY-NNNN`, alternate key |
| aig_title | Text (100) | |
| aig_purpose | Text (300) | |
| aig_businessunit | Text (60) | |
| aig_systemtype | Choice | agent, copilot, model, automation |
| aig_provider | Text (120) | Third-party provider or external model, if any |
| aig_sponsor, aig_owner, aig_submittedby | Lookup (User) | Submitter is the authenticated caller |
| aig_factsjson | Multiline text | The intake facts, validated by `validateFacts` |
| aig_score | Whole number | From `scoreImpact` |
| aig_policytier, aig_tier | Choice | minimal, limited, high, prohibited_pending_review; `aig_tier` is never lower than `aig_policytier` |
| aig_status | Choice | SUBMITTED, ASSESSMENT_REVIEW_REQUIRED, NEEDS_PERSON, APPROVAL_PENDING, REFERRED_TO_COUNCIL, APPROVED_TO_BUILD, REJECTED, LIVE |
| aig_hardstopsjson | Multiline text | Codes and clauses |
| aig_requiredapprovers | Text | Comma-separated roles |
| aig_nextreview | Date only | Set at go-live from the tier |
| aig_golive | Date only | |

## aig_assessment

| Column | Type | Notes |
|---|---|---|
| aig_initiative | Lookup | |
| aig_modeltier | Choice | What the Impact Assessor recommended |
| aig_findingsjson | Multiline text | Supported findings with citations. Confidential: restricted to council roles and reviewers |
| aig_rejectedfindingsjson | Multiline text | Dropped findings and the reason |
| aig_flagsjson | Multiline text | Guard flags (`code`, `message`, `clause`) |
| aig_attempts | Whole number | 1 or 2 |

## aig_review

| Column | Type | Notes |
|---|---|---|
| aig_initiative | Lookup | |
| aig_type | Choice | privacy_impact_assessment, security_review, model_risk_review, legal_review, human_oversight_design, accessibility_review |
| aig_reason, aig_clause | Text | Why the code requires it |
| aig_reviewer | Lookup (User) | Set only through `assignReviewer` |
| aig_status | Choice | unassigned, assigned, changes_requested, complete |
| aig_assignedon, aig_completedon | Date and time | |

## aig_approval

| Column | Type | Notes |
|---|---|---|
| aig_initiative | Lookup | |
| aig_role | Choice | council_delegate, business_risk_owner, council_chair, council |
| aig_by | Lookup (User) | From the authenticated caller |
| aig_decision | Choice | approve, reject |
| aig_minutesref | Text (12) | Required for `council`, pattern `MIN-YYYY-NN` |
| aig_decidedon | Date and time | |

## aig_registerentry

| Column | Type | Notes |
|---|---|---|
| aig_initiative | Lookup | One per initiative |
| aig_systemname, aig_purpose, aig_modelsource | Text | From the accepted Register Steward draft |
| aig_monitoringplanjson | Multiline text | Measures, owner role, incident route, oversight check, stop procedure |
| aig_transparencynotice | Text (200) | |
| aig_agentidentitiesjson | Multiline text | Display name, platform, and the Entra Agent ID link status (`linked` or `pending`) |

## aig_event

Append-only. Create permission for the hub's service identity only; no update or delete for anyone.

| Column | Type | Notes |
|---|---|---|
| aig_initiative | Lookup | |
| aig_at | Date and time | |
| aig_type | Text (40) | submitted, assessed, reviewer_assigned, reviewer_refused, approval_refused, approved, approved_to_build, go_live_blocked, live, and others |
| aig_actor | Lookup (User) | Empty when the hub's code acted |
| aig_summary | Text (300) | Metadata only |

## Security roles

| Role | Can |
|---|---|
| AI Hub Submitter | Create initiatives; read their own |
| AI Hub Reviewer | Read initiatives where they are an assigned reviewer, including findings; update their own review row |
| AI Hub Approver | Read initiatives awaiting their role, including findings |
| AI Council Secretariat | Read all; confirm assessments; propose reviewers |
| AI Hub Service | Create and update through the hub API only |

Nobody, including system administrators in day-to-day use, edits `aig_tier`, `aig_status` or `aig_event` directly. Use column security and auditing to enforce and evidence that.

## Agent identities (preview)

`aig_agentidentitiesjson` records which agent identities belong to a registered system. Mapping these to Microsoft Entra Agent ID and the Agent 365 registry (both preview at the time of writing) lets the register show whether each agent has a governed identity. In this sample the link status is `linked` or `pending`; no live lookup is made.
