# Copilot Studio: Intake Coordinator

The Intake Coordinator is a Copilot Studio agent that runs the process around an initiative. It does not decide anything: it calls the hub's code (here `src/hub.js`, in production an Azure Function or Dataverse plug-in exposing the same functions) and acts on the result.

| File | What it is |
|---|---|
| `agent-instructions.md` | Instructions for the agent (paste into the agent's Instructions field) |
| `topics/new-initiative.md` | Topic: an initiative arrives from the AI Initiative Assistant or a form |
| `topics/request-approval.md` | Topic: reviewers assigned, approval cards to the required approvers |
| `topics/go-live.md` | Topic: owner asks to go live; the gate decides |

The agent flows it calls are described in [`../flows/README.md`](../flows/README.md). The Dataverse tables are in [`../dataverse/README.md`](../dataverse/README.md).

## What it does

1. Receives a submission (from the intake API) and creates the `aig_initiative` row with the provisional tier the code calculated.
2. Calls the Foundry Impact Assessor with the facts and the fenced proposal documents, passes the output through the assessment guard, and writes the result, findings and flags to Dataverse.
3. Proposes reviewers from the reviewer pool. The council secretariat confirms; the separation-of-duties check runs on every assignment.
4. Posts Teams Adaptive Cards: reviewer assignment, review request, approval request (metadata only), go-live reminders. Every recipient goes through the outbound allow-list.
5. Calls the Register Steward after approval to draft the register entry and monitoring plan; the register guard accepts it or stops for a person.
6. Runs the go-live gate when the owner asks. Sends the weekly decision digest through the outbound guard.

## What it never does

- Changes a tier, removes a review, records an approval on someone's behalf, or moves an initiative to Live. Those happen only through the hub functions, which apply the rules.
- Puts assessment findings, document text or names of individuals on a card or in an email.

## Optional: Work IQ tool

A Foundry agent can be given the Work IQ tool (preview at the time of writing) to search Microsoft 365 content on behalf of a signed-in user, for example to find related initiatives for the council secretariat. It is defined, disabled by default, in `foundry/agents.json` as `related_work`. It only sees what the delegated user can see, and its output is never used to set a tier.

## Building it

Create the agent in Copilot Studio, paste `agent-instructions.md`, add the topics by hand (they are written as specifications, not exported YAML), add the agent flows, and connect the Dataverse tables. Nothing here has been imported into a live environment.
