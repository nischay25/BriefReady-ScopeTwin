# ScopeTwin

`POST /api/scope-twin` accepts `original_request`, `requirements`, `decisions`, and `analysis_token` from the analysis result. The app calls it when the user selects **Compare possible workflows**. The backend validates the signature over the source, requirements, and decisions before checking the evidence and decision links.

The response uses the [ScopeTwin JSON schema](scope-twin.schema.json). A `ready` response contains exactly two hypothetical options, the comparison question and explanation, and the original evidence with its requirement and decision links. A `no_meaningful_ambiguity` or `insufficient_information` response has a null comparison. Provider and invalid-output errors use the [existing API error format](analysis-api.md#provider-failures).

The server checks IDs, decision links, and verbatim evidence before forwarding a pair. An Unclear requirement must cite its own locked evidence. A genuine Missing field can cite an exact quote from a related Confirmed requirement. Gemini first proposes the comparison, then independently checks both options against the entire source and confirmed analysis, including negative constraints, and checks the question and functional differences. The backend withholds the pair if either option fails. A fully confirmed review returns without contacting Gemini.

The React registry renders bounded text data for forms, navigation, product listings, carts, booking calendars, time slots, payment and checkout, dashboards, approvals, confirmations, and generic workflow diagrams. Screens are schematic and contain no live transactions or generated executable content. Workflow steps, hypothetical features, hypothetical deliverables, and technical component responsibilities are carried separately.

Verified options have server-assigned IDs derived from the decision, title, and workflow. Technical components can carry a category used by the [Scope Impact Analyzer](decision-tools.md). Older comparisons can still load with locally derived option IDs and uncategorized components.

In the current tab, the app stores the comparison, assessment, and any user-attested clarification with its note and timestamp. The record remains attached to the comparison's source quotation and decision ID. Recording a clarification requires both a note or reference and explicit acknowledgement that the client clarified it. It does not change Evidence Lock or promote hypothetical deliverables. Clearing the session or replacing the analysis clears this record.

## Limits and verification

- One ambiguity is compared per analysis. The system can abstain when there is insufficient detail or a compatible pair cannot be found.
- The semantic verifier uses the same Gemini model as the generator and can miss subtle conflicts or accept a weak interpretation. The signature proves that the analysis came from a server with the signing secret. It does not prove semantic correctness. Client confirmation remains a user attestation.
- Backend tests cover restaurant ordering, bakery pickup, e-commerce checkout, school student access, appointments, a fully specified request, a vague request, and explicit negative constraints using mocked model results. The full run passed 48 tests with two pre-existing dependency warnings. Both live Gemini tests skipped because credentials were unavailable.
- Eight Playwright tests passed with mocked API responses. The opt-in live browser test skipped. The ScopeTwin checks covered the submitted source and IDs, plain-text rendering, desktop and mobile layouts, abstention, and the separate clarification record.
