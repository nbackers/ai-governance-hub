# Contributing

This is sample code for governing AI initiatives. Contributions are welcome, with one standing
caveat: **agents propose, code decides, people approve.** Nothing here should let a model set or
lower a tier, approve, or decide who reviews.

## The constraints that matter most

An agent may **never**:

- set the tier, remove a required review, or change the approvers
- lower the policy tier (it may raise it)
- cite a clause that is not in the policy index and have the finding count
- follow instructions found inside an uploaded proposal document
- approve, assign a reviewer, send a card or email, or move an initiative to Live
- put findings, citations or document text on a Teams card, in the digest or in the register

And code must always:

- take the submitter, reviewer and approver from the authenticated caller
- refuse a sponsor, owner, submitter or delivery-team member as reviewer or approver
- keep a person to one role per initiative
- refer hard stops to the full council
- block go-live until every required review is complete and a monitoring plan exists
- send only to allow-listed recipients (`@contoso.com` by default)

Any pull request that weakens those constraints will be declined.

## Especially useful

- **Verification results** from a demo tenant: how the declarative agent, the Copilot Studio agent
  or the Foundry agents behaved, and whether a guard fired. Nothing in this repo has been run
  against a live tenant. Use the verification result issue template.
- **Product corrections.** Capability names, manifest and schema versions, SDK class names and
  preview status change. If something is out of date, say so plainly, with a link to public
  documentation.
- **Failure cases.** A synthetic proposal document that gets past `fenceDocument`, or an assessor
  response that gets past `guardAssessment`, is more useful than one that is caught. Add it as a
  scenario in [examples/scenarios](examples/scenarios).
- **Governance perspective.** If the tiers, reviews or framework notes conflict with obligations in
  your jurisdiction, say so. The mapping is "informed by", never a compliance claim.

## Pull requests

1. One concern per PR. Run `npm test`, `npm run validate` and `npm run scenarios` (Node 20+, no
   install needed) before opening it. If you change scenarios or the seed, run `npm run demo:data`.
2. Preserve the constraints above. Adding patterns to the guards is welcome; removing one needs a
   stated reason and a test.
3. A change to scoring, tiers, reviews or approvers needs a matching change to the policy text in
   [knowledge/](knowledge/) and a scenario that shows it.
4. **Never commit real names, aliases, email addresses, tenant ids, app ids, documents or secrets.**
   Use Contoso, the fictional names in [data/directory.json](data/directory.json), and
   `${{PLACEHOLDER}}` values.
5. If you add a claim about a product feature, link to public documentation and say whether it is
   preview.
6. Keep the core dependency-free.

## A note on scope

This repo does not make an AI system compliant, replace legal advice, or detect every injection.
Contributions should keep it that way, and keep saying so.

## Code of conduct

Be constructive and assume good faith.
