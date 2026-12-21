# Agent flows and cards

Agent flows (Power Automate flows called from the Intake Coordinator in Copilot Studio) wrap the hub functions. Each flow calls the hub API, which runs the code in `src/`. The flow never applies a rule itself.

| Flow | Calls | Guards that run | Output |
|---|---|---|---|
| Assess initiative | `assess` | fencing, schema with one retry, citation guard, raise-only tier, approval-language scan | status, flags |
| Confirm assessment | `confirmAssessment` | council secretariat role, not an interested party | status |
| Propose reviewers / Assign reviewer | `assignReviewer` | role, sponsor/owner/submitter/delivery team, reporting line, business unit independence, declared conflicts, one person one role | assignment or error codes |
| Complete review | `completeReview` | only the assigned reviewer | review status |
| Record decision | `decide` | required role, council referral, minutes reference, separation of duties, every review assigned | status |
| Draft register entry | `attachRegisterDraft` | schema with one retry, initiative id, leak check | register entry or needs a person |
| Go live | `goLive` | go-live gate | status, next review date |
| Post card | `buildCard`, `prepareTeamsPost` | field allow-list, leak check, outbound allow-list | Teams post or refusal |
| Weekly digest | `digestRows`, `buildDigest` | digest field allow-list, leak check, outbound allow-list | Outlook email to allowed recipients; blocked list to the secretariat |
| Re-review reminders | register query | none (read only) | go-live reminder card to owners with reviews due in 30 days |

## Cards (`cards/`)

Adaptive Card 1.5 templates with `${field}` placeholders. `src/cards.js` holds the allow-list of fields for each card; a test fails if a template uses a field off the list.

| Card | Sent to | Fields |
|---|---|---|
| `reviewer-assignment.json` | council secretariat | id, title, business unit, tier, review type, due by, hub link |
| `review-request.json` | assigned reviewer | same |
| `approval-request.json` | each required approver | id, title, business unit, system type, tier, approver role, sponsor role, reviews summary, flags summary, hub link |
| `go-live-reminder.json` | business owner | id, title, tier, open items, hub link |

Approve, Reject, Assign and Complete use `Action.Execute` with verbs `aig.approve`, `aig.reject`, `aig.assignReviewer` and `aig.completeReview`. Card data carries only the initiative id. The hub takes the person from the authenticated Teams activity, so forwarding a card does not forward the right to act on it.

## Outbound guard

Every flow that sends anything calls `guardRecipients` first. Only `@contoso.com` is allowed by default (exact domain, no subdomains, no look-alikes). Blocked recipients are listed to the council secretariat and never receive anything. Scenario 10 shows a digest addressed to `relationship.manager@fabrikam.example` and `ai-council@contoso.com.example`; both are blocked.

## Not built

The flows are described, not exported. Build them in your environment and keep each one a thin wrapper over the API.
