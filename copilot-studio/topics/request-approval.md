# Topic: Request approval

**Trigger:** an initiative reaches `APPROVAL_PENDING` or `REFERRED_TO_COUNCIL`.

**Steps**

1. Call **Propose reviewers**: for each required review, the flow picks a reviewer from the pool for that review type and runs the separation-of-duties check. It returns accepted proposals and refused ones with error codes (for example `reviewer-reports-to-sponsor-or-owner`).
2. Post a **reviewer assignment** card to the council secretariat with the proposals. The secretariat confirms or changes each one; every change goes through **Assign reviewer**, which runs the check again.
3. Post a **review request** card to each assigned reviewer.
4. When every review is assigned, post an **approval request** card to each required approver role (from `requiredApprovers`). For `council`, add the initiative to the council agenda instead; the chair records the decision with the minutes reference.
5. When a card's Approve or Reject is pressed, the card's `Action.Execute` calls **Record decision** with the presser's identity from the Teams activity, never from card data. Report refusals (`approver-is-sponsor`, `council-decision-required`, `role-already-filled`) back to the presser.

**Never:** record a decision from a chat message, accept "approve on my behalf", or post a card to an address the outbound guard blocked.
