# Architecture

Last reviewed: December 2026.

The AI Governance Hub takes an AI initiative from a conversation in Microsoft 365 Copilot to a governed entry on the
AI system register. Agents ask questions, assess against policy and draft text. Code calculates the tier, decides
which reviews and approvers are needed, enforces separation of duties and holds the go-live gate. People review and
approve.

Everything in `src/` is tested without a model or a tenant. The agent definitions, flows and tables are the shape of a
deployment, not a deployment.

## Logical view

```mermaid
flowchart TB
    subgraph M365["Microsoft 365 (flow of work)"]
        da["AI Initiative Assistant<br/>declarative agent in Copilot and Teams"]
        cards["Teams Adaptive Cards<br/>assignment, review, approval, go-live"]
        mail["Outlook decision digest"]
        wiq["Work IQ grounding<br/>permission-trimmed"]
    end
    subgraph CS["Copilot Studio"]
        ic["Intake Coordinator agent"]
        flows["Agent flows"]
    end
    subgraph Hub["Hub API and core (code decides)"]
        api["Intake API<br/>Entra-authenticated"]
        core["Scoring, tier rules, hard stops"]
        guards["Fencing, schema, citation guard,<br/>leak check, outbound allow-list"]
        sod["Separation of duties"]
        gate["Go-live gate and re-review dates"]
    end
    subgraph Foundry["Microsoft Foundry Agent Service"]
        ia["Impact Assessor<br/>strict JSON"]
        rs["Register Steward<br/>strict JSON"]
        rw["Related work (optional)<br/>Work IQ tool, preview"]
    end
    search[("Azure AI Search<br/>contoso-ai-policies")]
    dv[("Dataverse<br/>aig_ tables")]
    reg["Register and dashboard"]

    da -->|submitInitiative| api
    da -.-> wiq
    api --> core
    api --> dv
    ic --> flows
    flows --> api
    flows --> ia
    ia --> search
    ia --> guards
    flows --> rs
    rs --> guards
    guards --> core
    core --> sod
    sod --> gate
    gate --> dv
    dv --> reg
    flows --> cards
    flows --> mail
    rw -.-> ic

    style ia fill:#0F6CBD,stroke:#0A4E8A,color:#fff
    style rs fill:#0F6CBD,stroke:#0A4E8A,color:#fff
    style rw fill:#0F6CBD,stroke:#0A4E8A,color:#fff
    style da fill:#0F6CBD,stroke:#0A4E8A,color:#fff
    style ic fill:#0F6CBD,stroke:#0A4E8A,color:#fff
    style core fill:#742774,stroke:#4A184A,color:#fff
    style guards fill:#742774,stroke:#4A184A,color:#fff
    style sod fill:#742774,stroke:#4A184A,color:#fff
    style gate fill:#742774,stroke:#4A184A,color:#fff
```

Blue is a model. Purple is code.

| Component | Where | Role |
|---|---|---|
| AI Initiative Assistant | `appPackage/` | Asks the intake questions, finds related work through Copilot's grounding, calls `submitInitiative` (with a confirmation), shows status. Cannot set a tier or approve |
| Intake Coordinator | `copilot-studio/` | Creates the Dataverse record through the hub API, runs the agent flows, posts the cards |
| Agent flows | `flows/` | Thin: each one calls a hub function and posts its result. No flow has its own decision logic |
| Impact Assessor | `foundry/impact-assessor.md` | Cited findings against the AI policy set, a recommended tier, suggested reviews |
| Register Steward | `foundry/register-steward.md` | Register entry and post-go-live monitoring plan |
| Related work (optional) | `foundry/related-work.md` | Finds related initiatives in Microsoft 365 for the secretariat through the Work IQ tool (preview at the time of writing) |
| Hub core | `src/` | Scoring, rules, guards, separation of duties, go-live gate, register, cards, digest |
| Policy set | `knowledge/` | Seven synthetic policies, AIP-01 to AIP-07, with numbered clauses |
| Tables | `dataverse/README.md` | Initiative, assessment, review, approval, register entry, event |

## Status machine

```mermaid
stateDiagram-v2
    [*] --> SUBMITTED
    SUBMITTED --> APPROVAL_PENDING: assessment accepted
    SUBMITTED --> ASSESSMENT_REVIEW_REQUIRED: document instructions or approval language
    SUBMITTED --> NEEDS_PERSON: prose or invalid output twice
    SUBMITTED --> REFERRED_TO_COUNCIL: hard stop
    ASSESSMENT_REVIEW_REQUIRED --> APPROVAL_PENDING: secretariat confirms
    NEEDS_PERSON --> [*]: a person assesses manually (not built here)
    REFERRED_TO_COUNCIL --> APPROVED_TO_BUILD: full council, minutes reference
    APPROVAL_PENDING --> APPROVED_TO_BUILD: every required approver
    APPROVAL_PENDING --> REJECTED: any approver rejects
    APPROVED_TO_BUILD --> LIVE: go-live gate passes
    LIVE --> [*]
```

## Sequence: intake to approval

```mermaid
sequenceDiagram
    autonumber
    actor Owner as Business owner
    participant DA as AI Initiative Assistant
    participant API as Hub API
    participant IC as Intake Coordinator
    participant IA as Impact Assessor
    participant Core as Hub core
    participant Sec as Council secretariat
    actor Appr as Approver

    Owner->>DA: I want to use AI to triage customer complaints
    DA->>Owner: Intake questions and related work found through grounding
    Owner->>DA: Confirms the summary
    DA->>API: submitInitiative with facts (caller from the Entra token)
    API->>Core: Score facts and set provisional tier
    API-->>DA: Reference and provisional tier
    API->>IC: New initiative event
    IC->>Core: Fence uploaded proposal documents
    IC->>IA: Initiative, policy tier and fenced documents
    IA-->>IC: Strict JSON findings with citations
    IC->>Core: Schema check, citation guard, raise-only tier, approval-language scan
    Core-->>IC: Tier, required reviews, approvers, flags, status
    IC->>Sec: Reviewer assignment card
    Sec->>Core: Assign reviewers (conflict check)
    IC->>Appr: Approval card with metadata only
    Appr->>Core: Approve or reject (separation of duties)
    Core-->>IC: Approved to build, or refused with a reason
    IC->>Owner: Go-live checklist reminder
```

## Sequence: go-live

```mermaid
sequenceDiagram
    autonumber
    actor Owner as Business owner
    participant IC as Intake Coordinator
    participant RS as Register Steward
    participant Core as Hub core
    participant Reg as Register

    Owner->>IC: Ready to go live
    IC->>RS: Approved initiative (no findings, no documents)
    RS-->>IC: Register entry and monitoring plan as JSON
    IC->>Core: Schema check and leak check
    Core-->>IC: Draft accepted, or a person drafts it
    IC->>Core: goLive request from the owner
    Core->>Core: Every review complete, monitoring plan present, referral decided
    Core-->>IC: Live with next review date, or blockers listed
    Core->>Reg: Register row with tier, status, owner role and next review
```

## Identity and trust

```mermaid
flowchart LR
    user["Signed-in user<br/>Entra ID"] -->|"delegated, OAuth"| da["Declarative agent"]
    da -->|"bearer token, hub API scope"| api["Hub API"]
    ic["Intake Coordinator"] -->|"connection, service identity"| api
    api -->|"managed identity"| dv[("Dataverse")]
    flows["Agent flows"] -->|"managed identity"| foundry["Foundry project"]
    foundry -->|"project connection, read only"| search[("AI Search policy index")]
    rw["Related work agent"] -->|"on behalf of the secretariat member"| wiq["Work IQ"]
    agents["Agents"] -.->|"agent identities, preview"| entra["Entra Agent ID and Agent 365 registry"]

    subgraph untrusted["Untrusted"]
        docs["Uploaded proposal documents"]
        out["Model output"]
    end
    docs -->|"fenced and scanned"| api
    out -->|"schema, citations, leaks"| api
```

Trust rules:

1. The submitter, reviewer and approver are always the authenticated caller. A `submittedBy` field in a submission
   body is rejected by the API, never trusted, and flows pass the person who pressed the card button, not a name typed
   into chat.
2. Proposal documents and model output are untrusted. Documents are fenced and scanned before any model sees them.
   Output is parsed against a strict schema, then checked for citations, approval language and leaks.
3. Agents have no tool that approves, assigns, sends email or changes status. Those are hub functions, called by
   flows with the person's identity, and checked by code every time.
4. Work IQ grounding returns only what the signed-in person can already open. The hub never uses it to set a tier.
5. Every outbound card and email passes the allow-list (`@contoso.com` by default) in `src/outbound.js`.

## Data that leaves the hub

| Channel | Carries | Does not carry |
|---|---|---|
| Teams cards | Reference, title, business unit, tier, role names, review counts, flag count, hub link | Findings, citations, document text, reviewer notes, names of reviewers |
| Outlook digest | Reference, title, tier, decision, deciding role, next review | Findings, rationale, documents |
| Register | System name, purpose, owner role, tier, status, model source, agent identities, monitoring plan, next review | Findings or document text (the leak check rejects copied wording) |

## Where to go next

- How this fits into a wider agent platform: [agentic-reference-architecture](https://github.com/nbackers/agentic-reference-architecture).
- The same pattern for a supplier process, pro-code on Foundry: [foundry-supplier-onboarding](https://github.com/nbackers/foundry-supplier-onboarding).
- The same pattern in Microsoft 365 with Work IQ: [workiq-supplier-onboarding](https://github.com/nbackers/workiq-supplier-onboarding).
