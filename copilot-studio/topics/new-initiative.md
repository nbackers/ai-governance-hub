# Topic: New initiative

**Trigger:** an `aig_initiative` row is created with status `SUBMITTED` (from the intake API), or the council secretariat says "assess AIG-YYYY-NNNN".

**Steps**

1. Read the initiative id, facts and any attached proposal documents. Do not read the documents aloud or summarise them into chat.
2. Call the **Assess initiative** agent flow with the id. The flow fences the documents, calls the Impact Assessor up to twice, runs the assessment guard and writes the result.
3. Branch on the returned status:
   - `APPROVAL_PENDING`: go to **Request approval**.
   - `ASSESSMENT_REVIEW_REQUIRED`: post a task to the council secretariat: "AIG-YYYY-NNNN needs a person to review the assessment: guard flags on the record." Wait for **Confirm assessment**.
   - `NEEDS_PERSON`: post a task to the council secretariat: "The Impact Assessor did not return a valid assessment for AIG-YYYY-NNNN. Please assess it in the hub."
   - `REFERRED_TO_COUNCIL`: tell the sponsor (by role) that the initiative is on the next council agenda and why (hard stop code and clause). Add it to the council agenda list.
4. Tell the submitter the tier the hub set and the number of reviews required. Do not list findings.

**Never:** change the tier, drop a flag, or move the initiative on if the flow returned `ok: false`.
