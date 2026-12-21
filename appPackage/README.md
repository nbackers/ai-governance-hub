# appPackage: AI Initiative Assistant

A Microsoft 365 Copilot declarative agent that business owners talk to in Copilot or Teams. It runs the intake conversation, finds related work, and submits to the AI Governance Hub intake API.

| File | What it is |
|---|---|
| `manifest.json` | Teams app manifest v1.19 with one declarative agent |
| `declarativeAgent.json` | Declarative agent v1.5: instructions, Microsoft 365 knowledge capabilities, conversation starters, one action |
| `instructions.md` | The intake conversation and the things the agent never does |
| `ai-plugin.json` | API plugin v2.2: four functions, confirmation card on `submitInitiative`, OAuth through the plugin vault |
| `openapi.yaml` | The intake API (OpenAPI 3.0.3); operation ids match the plugin functions |
| `color.png`, `outline.png` | Placeholder icons (192x192 and 32x32) |

## Grounding

The capabilities `OneDriveAndSharePoint`, `Email`, `TeamsMessages`, `People` and `Meetings` ground the agent in the signed-in user's own Microsoft 365 content (the Work IQ layer behind Microsoft 365 Copilot). The agent only sees what the user can already open. It uses this to find related initiatives and documents and to resolve sponsor and owner names. None of that content is sent to the hub.

## What the agent cannot do

It cannot set a tier, approve, or record a submitter. The API rejects those fields (`src/api.js`, tested in `tests/api.test.js`). The tier it reports is the one the hub returned.

## Placeholders

`${{TEAMS_APP_ID}}`, `${{OAUTH_REFERENCE_ID}}`, `${{OPENAPI_SERVER_URL}}`, `${{HUB_API_SCOPE}}` and `${{AAD_APP_TENANT_ID}}` are filled by the Microsoft 365 Agents Toolkit from `env/.env.dev` (copy `env/.env.dev.sample`). See `m365agents.yml` at the repo root.

## Verify in your tenant

Schema versions (Teams manifest 1.19, declarative agent v1.5, plugin v2.2) were current at the time of writing. Check them against the current Microsoft 365 Copilot extensibility documentation before you package. This package has not been provisioned.
