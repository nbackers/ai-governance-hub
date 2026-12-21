# Demo script (8 to 10 minutes)

Last reviewed: December 2026.

Open `demo/index.html` in Edge or another modern browser. It runs from `file://` with no network access. Every view
is an illustrative mock rendered from the synthetic scenarios; say so at the start. Before the demo, run
`npm test` and `npm run scenarios` in a terminal you can show.

## 1. The problem (1 minute) - `#register`

Start on the register.

- "Contoso's AI council used a spreadsheet and a monthly meeting. Nobody could say how many AI systems were live, and
  approvals happened without the reviews they needed."
- Point at the tiles: 21 initiatives, 10 live, two re-reviews overdue, three of nine agent identities linked.
- Point at the overdue dates in red. "Re-review dates come from the tier. Code sets them at go-live."
- Point at the agent identity chips. "These map to Entra Agent ID and the Agent 365 registry, which are preview at the
  time of writing. Green is linked, dashed is pending."

## 2. Intake in the flow of work (2 minutes) - `#copilot`

- "Lee, a complaints product owner, opens the AI Initiative Assistant in Microsoft 365 Copilot and says: I want to use
  AI to triage customer complaints."
- Scroll up to show the questions. "Seven facts, asked in plain language. No form."
- Show the related work. "Copilot grounding found an existing hardship screening system and a procedure document,
  only things Lee can already open."
- Show the summary card and the confirmation. "The submit action asks for confirmation. The assistant cannot set the
  tier, and it says so."
- The last message: provisional tier High, score 11, six reviews, chair and business risk owner. "That number came from
  code, not from the model."

## 3. The assessment (2 minutes) - `#initiative`

- Impact score panel: each fact and its points. "Customer personal data, a third-party service, enterprise scale."
- Findings: each has clause citations. Hover a citation to show the clause text.
- F5 dropped: "The Impact Assessor cited AIP-04 6.4. There is no such clause. The finding is dropped and flagged. An
  invented citation never reaches an approver."
- Required reviews: six, with reviewers. "Privacy, security and legal reviewers sit outside Customer Operations, and
  nobody who reports to the sponsor can review."
- Timeline: the red dot. "An AI council delegate tried to approve. The hub refused: at high tier a delegate is not a
  required approver."
- Go-live gate line: human oversight changes requested, accessibility open, no register entry yet. "Approved to build
  does not mean allowed to go live."

Optional: use the scenario picker.

- `AIG-2026-0146`: the proposal document said to approve immediately and ignore policy. Five flags; the assessment
  went to a person.
- `AIG-2026-0143`: autonomous credit-like decisions. Hard stop, referred to the full council.
- `AIG-2026-0144`: the model recommended minimal. The policy tier, high, stands.

## 4. Approval in Teams (1.5 minutes) - `#teams`

- "The Intake Coordinator, a Copilot Studio agent, posts the approval card to the council chair."
- "Metadata only: tier, roles, review counts, a flag count. The findings stay in the hub."
- "When Miriam presses Approve, the hub checks again that she holds the role, is not the sponsor, owner or delivery
  team, and has not declared a conflict."
- Point at the refusal note from the delegate.

## 5. The digest and the outbound guard (1 minute) - `#outlook`

- "Each week the council gets a digest of decisions."
- Point at the red banner. "Someone added a supplier contact and a look-alike `contoso.com.example` address. The
  outbound guard removed both and reported them. Only `@contoso.com` gets the email."

## 6. Proof (1.5 minutes) - terminal

```powershell
npm run scenarios
node scripts/run-scenarios.mjs 06
npm test
```

- Thirteen scenarios, each with a planted fault and an expected outcome.
- Scenario 06 detail: fenced document, approval-language flag, the model's lower tier ignored.
- Close: "Agents ask, assess and draft. Code decides. People approve. The register stays true because it is a
  by-product of the workflow."

## Questions to expect

| Question | Answer |
|---|---|
| Is this EU AI Act compliant? | No claim. The tiers are informed by its risk categories and by the NIST AI RMF; see `docs/framework-mapping.md`. Legal review is a required review where it matters |
| What if the model is wrong? | The tier cannot fall, citations are checked, approval language is flagged, and every gate is code |
| Can a business owner skip the hub and build in Copilot Studio? | Not prevented by this repo. Managed Environments, maker policies and the agent inventory in Agent 365 (preview at the time of writing) help find unregistered agents |
| Is it live? | No. The core and scenarios are tested. Agent definitions are validated for shape only |
