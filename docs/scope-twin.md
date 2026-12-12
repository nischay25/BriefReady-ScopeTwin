# ScopeTwin

`POST /api/scope-twin` accepts `original_request`, `requirements`, `decisions`, and `analysis_token` from the analysis result. The app calls it when the user selects **Compare possible workflows**. The backend validates the signature over the source, requirements, and decisions before checking the evidence and decision links.

The response uses the [ScopeTwin JSON schema](scope-twin.schema.json). A `ready` response contains exactly two hypothetical options, the comparison question and explanation, and the original evidence with its requirement and decision links. A `no_meaningful_ambiguity` or `insufficient_information` response has a null comparison. Provider and invalid-output errors use the [existing API error format](analysis-api.md#provider-failures).

The server checks IDs, decision links, and verbatim evidence before forwarding a pair. An Unclear requirement must cite its own locked evidence. A genuine Missing field can cite an exact quote from a related Confirmed requirement. Gemini first proposes the comparison, then independently checks both options against the entire source and confirmed analysis, including negative constraints, and checks the question and functional differences. The backend withholds the pair if either option fails. A fully confirmed review returns without contacting Gemini.

The React registry renders bounded text data for forms, navigation, product listings, carts, booking calendars, time slots, payment and checkout, dashboards, approvals, confirmations, and generic workflow diagrams. Screens are schematic and contain no live transactions or generated executable content. Workflow steps, hypothetical features, hypothetical deliverables, and technical component responsibilities are carried separately.

Verified options have server-assigned IDs derived from the decision, title, and workflow. Technical components can carry a category used by the [Scope Impact Analyzer](decision-tools.md). Older comparisons can still load with locally derived option IDs and uncategorized components.

## Round 3 adaptive clarification

The browser stores client-attested decisions by decision ID with the original
comparison, the selected option ID, a note, an attestation timestamp and
explicitly approved deliverables. An A/B selection resolves the decision only
after the note and explicit client confirmation are recorded. **Neither**
rejects the alternatives and leaves the decision open. Revision and undo update
the active projection and reopen questions where appropriate. A legacy saved
clarification is restored with an empty list of separately approved deliverables.
Clearing the session or replacing the analysis clears these records.

The selected option updates previews, relative impact scores, the checklist
and the question queue locally. Items the client did not explicitly approve are
shown separately. The scope summary in Final Brief updates automatically when
its generated sections can be safely replaced. Edited scope that conflicts with
an update requires manual review and merge before copying.

The generator receives eligible evidence options for each decision link. An
Unclear requirement must use its own exact locked quote. A Missing requirement
may reference a quote from the shared confirmed-evidence list. If Gemini cites
a quote outside the selected link's options, the server allows one correction
attempt within the same 55-second comparison budget. The semantic verification
stage still runs on the corrected pair. Invalid decision links fail immediately.

The same endpoint accepts optional `excluded_decision_ids` and
`preferred_decision_id` for a follow-up. These filter the eligible decision
links after the existing handoff signature is validated. Unknown IDs and an
excluded preferred ID return 422. Leaving the fields out preserves the previous
behavior. A follow-up with no eligible links abstains without calling Gemini.
These fields do not authenticate a client decision or override any signed field.
Attestation notes and approved deliverables remain in the browser.

After recording an A/B decision, the browser can automatically request one
follow-up for the highest-ranked eligible open decision. Its result can be
opened separately. Failures leave applied scope in place, and undo or revision
cancels an in-flight comparison. ScopeTwin checks each proposed option against
client-attested selections for other decisions. It flags shared requirements,
validated contradiction links, and differently worded responsibilities for
the same named component. Recorded warnings also appear in Scope Impact and
the synchronized brief. The client still makes the decision. These checks use
existing analysis data and make no Gemini calls.

During a slow response, ScopeTwin explains that the backend or provider may
still be responding and lets the user stop waiting. Cancelling does not
guarantee that an already submitted request will stop at the provider.

## Limits and verification

- One ambiguity is compared per analysis. The system can abstain when there is insufficient detail or a compatible pair cannot be found.
- The semantic verifier uses the same Gemini model as the generator and can miss subtle conflicts or accept a weak interpretation. The signature proves that the analysis came from a server with the signing secret. It does not prove semantic correctness. Client confirmation remains a user attestation.
- Backend tests cover restaurant ordering, bakery pickup, e-commerce checkout, school student access, appointments, a fully specified request, a vague request, and explicit negative constraints using mocked model results. The full run passed 48 tests with two pre-existing dependency warnings. Both live Gemini tests skipped because credentials were unavailable.
- Eight Playwright tests passed with mocked API responses. The opt-in live browser test skipped. The ScopeTwin checks covered the submitted source and IDs, plain-text rendering, desktop and mobile layouts, abstention, and the separate clarification record.
