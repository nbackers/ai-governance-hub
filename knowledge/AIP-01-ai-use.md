---
policy_id: AIP-01
title: AI use policy
owner: AI council chair
version: 2026.4 (synthetic)
---

# AIP-01 AI use policy

Synthetic policy for a fictional organisation. Not legal advice and not a template for compliance.

## 1 Purpose
1.1 Contoso uses AI where it helps people do their work, in proportion to the risk it brings. This policy applies
to every AI initiative: agents, copilots, models and automations that use AI, whether built, configured or bought.

## 2 Intake and inventory
2.1 Every AI initiative must be submitted to the AI Governance Hub before build starts, and must have an entry in the
AI system register before it goes live.
2.2 Each initiative has a named sponsor and a named business owner. The sponsor is accountable for the initiative;
the business owner runs it day to day.
2.3 The register records, for each AI system, its tier, owner, status, next review date, model source and the agent
identities linked to it.

## 3 Impact tier
3.1 The tier is worked out from the facts of the initiative, not from how it is described.
3.2 Points are scored as follows. Who is affected (the highest group): staff 1, customers 2, the public 3. Decisions
about individuals: informs 2, determines 4. Data: internal 1, confidential 2, personal 2, sensitive personal 4.
Autonomy: draft for a human 1, act with approval 2, act autonomously 4. A regulated domain (credit, insurance,
employment, health, education, essential services) 3. Model source: an external model 1, a third-party AI service 2.
Scale: department 1, enterprise 2, external users 3.
3.3 A score of 0 to 4 is minimal, 5 to 9 limited, and 10 or more high.
3.4 Whatever the score, an initiative is at least high where it makes or informs decisions about individuals in a
regulated domain, processes sensitive personal information, or acts autonomously on customers or the public.
3.5 An assessment, a reviewer or the council may raise the tier. Nothing lowers it except a change to the facts,
resubmitted and rescored.

## 4 Prohibited and referred uses
4.1 Contoso does not use AI for social scoring of people, inferring the emotions of staff in the workplace,
categorising people by sensitive traits from biometric data, untargeted collection of facial images, or techniques
that manipulate people against their interests.
4.2 An initiative showing any indicator in 4.1 is tiered prohibited-pending-review, is referred to the full AI council,
and must not be built while the referral is open.
4.3 An initiative that would act autonomously to determine outcomes for individuals in a regulated domain is referred
to the full AI council. A council delegate cannot approve it.

## 5 Reviews and approvals
5.1 Required reviews by tier. Limited: security review and human oversight design. High: privacy impact assessment,
security review, model risk review, legal review, human oversight design and accessibility review.
5.2 The facts add reviews at any tier: personal information needs a privacy impact assessment; an external model or
third-party AI service needs a security review and a legal review; decisions about individuals need a model risk
review and human oversight design; a regulated domain needs a legal review; customers or the public affected need an
accessibility review.
5.3 Approvers. Minimal: a council delegate. Limited: a council delegate and a business risk owner. High: the council
chair and a business risk owner. Prohibited-pending-review and referrals under 4.3: a decision of the full council,
recorded by the chair with a minutes reference.
5.4 Approval to build may be given once every required review has a reviewer assigned. Reviews may still be in
progress; their conditions must be met before go-live.

## 6 Separation of duties
6.1 The sponsor, business owner and submitter of an initiative cannot approve it or review it.
6.2 One person holds one role on an initiative. A person cannot both review and approve, approve in two roles, or
complete two different reviews.
6.3 A reviewer must be independent of the initiative: not in its delivery team, not reporting to its sponsor or
business owner, with no declared conflict, and, for privacy, security, model risk and legal reviews, not in the
initiative's business unit.

## 7 Go-live and re-review
7.1 An initiative cannot go live until it is approved, every required review is complete, its register entry exists
and its monitoring plan is accepted.
7.2 Re-review is due every 12 months for minimal, every 6 months for limited and every 3 months for high, and every
3 months for any system approved by the council after a referral. A material change triggers a re-review at once.
