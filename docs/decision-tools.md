# Scope impacts and question prioritization

See [Scope Change Analyzer](scope-changes.md) for the Round 3 version ledger,
technical inventory comparison, and criteria for reporting relative points.

Both modules compute results in the browser from the shared Brief and ScopeTwin contracts. They make no additional provider requests. The analysis review, evidence quotations, confirmed deliverables, and editable draft retain their existing data.

## Scope Impact Analyzer

The analyzer indexes each interpretation by component category and name after normalizing case and whitespace. The intersection contains common components. Components exclusive to A are removed from B, and components exclusive to B are added in B. Common entries show each option’s responsibility separately. Each impact carries the decision ID and both interpretation IDs.

| Component category | Relative points |
| --- | ---: |
| Frontend | 2 |
| Backend | 3 |
| Database & storage | 3 |
| Integrations | 4 |
| Deliverables | 1 |
| Testing | 2 |
| Responsibilities | 1 |
| Uncategorized | 1 |

An option’s score is the sum of its unique technical component weights. Existing hypothetical feature and deliverable descriptions are shown alongside technical entries and contribute zero extra points. The comparison identifies the entries that account for score differences. A score expresses relative component complexity and carries no time or cost estimate.

The view presents the result in three layers. A compact summary shows equal-width score cards with proportional bars, the delta, and counts of common, added and removed components. **What moves the score** lists the components whose weight creates the gap, largest first; when the totals match it states why (the same components, or differences that balance out). **Why this decision matters** restates the API's functional difference and the gap in plain language, with the clarification question and linked decision. The categorized table sits behind a disclosure, shows a count per category, aligns component points, tints changed rows, and becomes stacked cards below 720 px. Each score card links to its ScopeTwin interpretation, and the decision and question link to ScopeTwin and Client Questions. The bars replay once when the section becomes visible and are static under `prefers-reduced-motion`.

## Minimum Question Engine

Candidates come from API questions, the ScopeTwin comparison question, and neutral fallbacks for unresolved decisions without a direct candidate. Each question's direct decision links are eligible for coverage. Conditional links identify follow-on decisions the answer may affect. These receive no coverage points and never mark a decision resolved.

The engine merges identical normalized prompts only when their direct decision sets are identical. When legacy prompts share wording across different decision sets, it adds the relevant evidence or decision description. It repeatedly picks the question with the highest sum of weights for uncovered decisions it directly addresses and recomputes marginal coverage after each choice. Ties favor the specific ScopeTwin question, then API questions, then generated fallbacks, with question ID as a stable tie-break within each group. Questions with zero new coverage drop from the list. This greedy heuristic does not guarantee the smallest possible question set.

The UI displays the first five questions and lets users open the rest or copy the complete ranked list. Users can override a decision's default weight with a value from 1 to 10. Overrides persist in the current tab. A decision with a recorded resolution or a client-attested choice of A or B exits the open set. Preview selections and “Neither” leave the underlying question open.

## Limits

- The component comparison uses stated categories and normalized names. Synonyms can appear as separate entries, and omitted components carry no points. Older simulations may have uncategorized entries.
- Question coverage is based on explicit links. The current backend does not infer conditional links from client prose.
- Round 3 Phase 1 can propose evidence-linked prerequisite relationships in the existing verification call. The ranking engine follows validated prerequisite links, counts each eligible downstream requirement once, and adds up to three points per question. Points never count as decision coverage, duplicate paths earn no additional points, and links back into the same cycle receive no credit. Manual decision weights supersede the automatic boost for that decision. The Questions view explains the boost.
- Live Gemini verification is deferred. Mock provider data stays in automated tests.

## Development verification

Pytest passed 64 tests with two existing dependency warnings and two live Gemini skips. Playwright passed 15 tests in Edge, including six deterministic engine tests and the mocked browser workflows; the opt-in live browser test skipped. Frontend lint and the production build passed. The Scope Impact panel was inspected visually at 1440 px with the disclosure open and at 390 px with stacked rows; `document.scrollWidth` matched the 390 px viewport.
