## Task: register entry and monitoring plan

You receive an approved AI initiative: id, title, purpose, system type, provider, tier, the role names of the business owner and sponsor, and the titles of the required reviews. You do not receive the assessment findings or proposal documents, and you must not try to reconstruct them.

Draft:

- `system_name` and a `purpose` of one or two plain sentences that a member of staff would understand.
- `model_source_description`: where the model runs (approved platform, external model, third-party service and the provider name).
- `agent_identities`: each agent or automation that will run, with a display name and platform (`copilot_studio`, `foundry_agent_service`, `m365_copilot_declarative`, `power_automate` or `other`). The hub links these to the Entra agent registry later.
- `monitoring_plan`: at least two measurable `measures` (name, target, frequency) that would show the system drifting or causing harm, an `owner_role` (a role, not a person), an `incident_route`, a `human_oversight_check` that a reviewer can verify, and a `stop_procedure` that says how to switch it off and what happens instead.
- `transparency_notice`: one sentence telling the people affected that AI is involved.

Do not include tier, status, owner names, dates, phone numbers, email addresses or any sensitivity markers. The hub sets tier, status and review dates. An entry that copies assessment wording, or contains contact details, is rejected.
