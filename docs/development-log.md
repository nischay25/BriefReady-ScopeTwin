# Development log

## Round 3 — Multilingual workspace

Saved local checkpoint `685b8f7`. Interface and AI output language are
independent browser preferences. Interface switching leaves the active
analysis, draft, decisions and saved versions intact. A new output language
requires explicit confirmation before replacing an existing analysis.
Regional UI wording uses local dictionaries with English fallback.

FastAPI accepts an optional language on analysis, resolves automatic
selection by script, and binds non-English output language to the signed
ScopeTwin handoff. The provider uses the existing extraction, verification
and comparison calls. Source text and evidence remain Unicode-exact. The
server can add a separate source-language clarification prompt from verified
quotes without another provider call. Scope comparison flags translated
wording for review when a reliable evidence match exists.

This iteration retains the existing design system and adds a language menu,
regional font fallbacks, and the impact step in the intake illustration.

Verification returned 80 backend passes and two opt-in live skips. The
complete frontend run returned 31 passes and one opt-in live skip. A
subsequent targeted scope-change run returned five passes, including the
new cross-language comparison guard. Lint and production build passed.

Live Hindi, Tamil and Telugu outputs contained confirmed text in the
requested script with verbatim evidence. The Telugu browser flow also
returned a ready ScopeTwin comparison, applied a client confirmation,
showed active impact and restored the saved version after refresh. The
English output check on Telugu source preserved exact quotes and exposed
a source-language question, but did not meet the confirmed English prose
check. A second English-output check on Hindi source also did not meet
the evidence and confirmed prose checks. No production validation was run.

## Round 3 — Final design refinement

Created local checkpoint `e6a6fa0` before editing. Added an SVG explanation
of how a client request becomes agreed scope, an overview recommendation
based on real workspace state, expandable source evidence, a compact
ScopeTwin preview mode, semantic revision panels, and a constrained brief
editing surface. The capture journey used mocked analysis, visited the
dependency map, recorded a ScopeTwin decision, and saved and displayed the
scope comparison. Backend and API behavior were unchanged.

## Round 3 — Client workspace polish

Added a shared status strip for open decisions, saved versions and pending
brief reconciliation. The links follow the existing workspace navigation.
Narrow layouts reveal the selected navigation item. Motion responds to actual
analysis, saved version, and graph selection state using CSS and the existing
reduced-motion rule. No new rendering dependency or Gemini calls were added.

## Round 3 — Submission workflow validation

Added expandable downstream paths to Relationships. The path uses the
shortest validated route, shows the client evidence for every step, and
excludes conflicts from dependency traversal. The existing cycle warnings
remain visible. Opening a path uses no additional Gemini requests.

One live synthetic workshop request returned HTTP 200 for analysis and
ScopeTwin. The browser verified the recorded clarification, active impact,
updated questions and brief, scope preview without saving, saved version
comparison after refresh, and the 375px layout. Gemini returned two validated
links that did not form a two-hop path. The exact two-hop path is tested
with a deterministic browser fixture. No production verification was run.

Verification returned 76 backend passes and two opt-in skips. The mocked
frontend run returned 29 passes and one opt-in skip. The new evidence-path
test passed on rerun after correcting its locator. Lint and the production
build passed.

## Round 3 — Relationship explorer and scope review

December 13, 2026 IST. Added a dedicated relationship workspace inspired by the
parallel ZIP implementation. The explorer reads the existing evidence-validated
analysis, distinguishes direct links from possible downstream effects, and
surfaces a relevant open question from the existing ranking. Scope Changes can
preview the current workspace against a saved baseline without saving it and
shows added and removed evidence-linked relationships after requirement matching.
The same signed analysis and browser session remain in use, with no new Gemini
requests or API endpoints for these views.

Verification returned 76 backend passes with 2 opt-in live skips. Edge
reported 28 passes and one opt-in live skip on the full run. One existing
assertion matched the same question in two views. After scoping it to
Client Questions, that test passed on rerun. Lint and production build
passed, and port 5173 served the new component and proxied backend health.

Added an interactive network overview after reviewing the ZIP demo recording.
The overview uses evidence-linked requirements, highlights downstream work,
and offers a conflict filter. The selected-requirement view retains the
readable one-hop diagram and source evidence. Exploring either view is local
and does not regenerate the analysis.

## Round 3 Phase 4 — Integration and recovery

December 12, 2026 IST. ScopeTwin checks proposed and recorded alternatives
against other client-attested decisions. It uses shared requirements,
validated contradiction links and differing responsibilities for components
with the same normalized name. The warnings appear in ScopeTwin, Scope Impact
and the synchronized brief. They prompt client review and leave prior
attestations, source evidence and signed analysis intact. The checks run
locally with no provider calls.

Analysis, comparison and health checks now give slow-start feedback. Users
can stop waiting for model-backed requests. Plain gateway timeouts offer a
retry path and leave draft and scope data intact. If stored analysis becomes
unreadable, the browser can recover readable request text, draft and versions.
Unreadable JSON is preserved until the user clears it or a new analysis
succeeds. An invalid active comparison can fall back to a separately stored
valid client decision.

The backend was started safely on port 8000. The browser page and the health
endpoint through Vite on port 5173 returned HTTP 200. This workspace now uses
a persistent local signing secret in its Git-ignored environment file.
Results signed with the old temporary secret require a fresh analysis before
requesting a new comparison. Existing browser drafts, attestations and
versions remain readable.

The local live Edge journey used one synthetic venue booking request.
`POST /api/analyze` returned HTTP 200 with four requirements and one decision.
`POST /api/scope-twin` returned HTTP 200 and a ready pair with the exact quote
attached to its owning requirement. Explicitly recording option A updated
the preview, technical impact, deliverables, question queue and draft. The
baseline and revised scope comparison survived refresh. The journey verified
a desktop viewport and a 375px mobile viewport. The live analysis returned
no validated relationship and had no second eligible decision. The mocked
regressions exercise dependency-aware updates and follow-up behavior, and
the earlier signed follow-up below verifies that endpoint with live Gemini.

| Verification | Observed result |
| --- | --- |
| Full backend Pytest suite | 76 passed, 2 opt-in live tests skipped, 2 dependency deprecation warnings. |
| Full frontend Edge coverage across two runs | Per-test output recorded 29 passes and 1 opt-in live skip. The first run passed 14 tests before a new assertion matched two alerts and the runner stalled. The remaining 16 tests ran after narrowing that assertion. The runner hung during shutdown and was stopped after it reported the last test result. |
| Frontend lint and production build | Both passed. |
| Live Gemini in Edge | One synthetic journey passed from signed analysis and evidence-linked comparison through clarification, adaptive scope and version comparison. |

Warnings are heuristic. Distinct responsibilities can be compatible, while
different wording can conceal a real conflict. Provider latency and
deployment cold-start behavior remain outside local verification.

## Round 3 Phase 4 — ScopeTwin evidence reliability

A live diagnostic run returned schema-valid JSON and an exact source quote,
but the quote belonged to a Confirmed requirement while the targeted Unclear
requirement had its own locked evidence. That mismatch reproduced
`invalid_model_output`. This diagnoses the observed failure. The earlier
Phase 2 failure did not retain its raw provider response.

ScopeTwin now supplies eligible evidence options with each decision link and
checks exact membership before semantic verification. It allows one correction
attempt for a mismatched locked quote, within a 55-second comparison budget.
Invalid decision links still fail immediately. A shared confirmed-evidence
list avoids repeating the same quotes for each missing requirement.

Verification was limited to two cases at the user's request. The mocked
signed follow-up regression passed without Gemini calls. The live follow-up
used a pre-signed synthetic brief, returned HTTP 200 and produced two options
with the exact locked evidence for the requested second decision. It did not
run a separate Gemini analysis or initial comparison. One earlier Render
health sample took 22.67 seconds, and the immediate second sample took 0.40
seconds. This is consistent with a cold start but does not prove one.

The integration work above follows this focused evidence verification.

## Round 3 Phase 3 — Scope Change Analyzer

December 12, 2026 IST. Added an immutable, bounded Session Storage version ledger
and a dedicated Scope Changes view. Baseline capture is explicit. Subsequent
successful analyses append or reuse a version, and users can save a clarified
snapshot separately. The browser preserves the original baseline, filters bad
stored entries and compares structured versions without model calls.

- Deterministic matching uses stable IDs first, followed by mutually unique
  normalized wording or evidence within a requirement type. Uncertain matches
  stay visible with optional manual comparison pairing.
- The technical diff reuses Scope Impact component indexing and category weights.
  It shows changed responsibilities, affected deliverables, and existing
  evidence-linked dependencies. Complexity points require comparable recorded
  data on both sides. Warnings distinguish source-backed additions and client
  approvals from pending work.
- The initial build exposed overly narrow generated tuple types in the shared
  component index. The index now accepts read-only arrays. One test fixture
  accidentally mutated its source array and was corrected. A subsequent browser
  run hit a one-off timeout in the existing relationship test during page load.
- Backend suite returned 76 passed, 2 opt-in skipped and 2 existing warnings.
  The final Edge Playwright suite returned 26 passed and 1 opt-in live test
  skipped. Frontend lint and the production build passed.
  A manual browser walkthrough used two live Gemini analyses, saved versions 1
  and 2, displayed scope expansion and the missing complexity explanation, and
  restored the baseline and revised selection on refresh.

The Phase 4 reliability issues remain open. No push or deployment was performed.

## Round 3 Phase 2 — Adaptive ScopeTwin

December 12, 2026 IST. Phase 2 reuses the Phase 1 dependency-aware ranking,
existing ScopeTwin preview registry and existing relative complexity weights.

- The app stores a client-attested decision record next to the signed analysis.
  It contains the comparison, option reference, note, timestamp and explicitly
  approved deliverables. The effective scope derives selected previews, active
  components, approved and pending deliverables, and open questions. Revision
  and undo run the same update path. Checklist progress for unrelated items is
  preserved, and active deliverable labels are deduplicated.
- The signed ScopeTwin endpoint accepts an optional exclusion list and preferred
  decision ID. The browser uses ranked eligible decisions for at most one
  automatic follow-up per recorded A/B decision in the active analysis. It
  retains the accepted pair and ignores stale responses after the relevant state
  changes. Saved records and any available follow-up restore in the same tab.
- The brief updates managed text when the old section is intact. Editing a
  managed section or retaining a withdrawn scope label can require review and
  merge before export. The application preserves manual content and can flag
  known wording changes, while users remain responsible for reviewing paraphrases.
- The first browser run found two ambiguous test locators across mounted views.
  Assertions now target the correct regions. A health probe during backend
  restart briefly returned 502, then both direct and proxied checks returned 200.

| Verification | Actual result |
| --- | --- |
| Backend Pytest | 76 passed, 2 live opt-in tests skipped in the default run, 2 existing dependency warnings. |
| Frontend Playwright in Edge | 22 passed, 1 opt-in live browser test skipped. Includes A/B revision, undo, reload, stale responses, and draft merge protection. |
| Frontend lint and production build | Passed. |
| Local Vite and FastAPI | Page and proxy health both returned HTTP 200. |
| Live Gemini through Vite | Analysis returned 200 on both attempts. The first initial comparison returned 502 `invalid_model_output`. The retry returned 200 with two options, then the targeted follow-up returned 502 `invalid_model_output`. |

The live provider did not complete the full adaptive sequence. The signed
follow-up, invalid IDs, provider failure handling and stale-response protection
are covered by regression tests. No push or deploy was performed.

## Round 3 Phase 1 — Requirement Dependency and Contradiction Engine

December 12, 2026 IST. Based on the [Phase 0 audit](round-3-phase-0-audit.md).

- Extended the existing Gemini verification response with up to 24 typed relationship candidates. There is no additional provider call. The backend maps candidate indexes to locked requirement IDs, rejects missing or invalid endpoints and unowned evidence, canonicalizes symmetric contradictions, and collapses duplicate links. A missing prerequisite links to a genuine Missing item without inventing a quotation for it.
- Supported contradictions move conflicting requirements to Unclear and remove conflicting deliverables from the confirmed checklist. Potential conflicts preserve the underlying classifications. Both create open, evidence-linked decisions. Neither resolves a conflict automatically. Missing prerequisites reuse the missing item's existing decision.
- Added the **Dependencies and conflicts** panel under Requirements and explanations in Client Questions. The ranking algorithm traverses reverse prerequisite links with visited sets. It gives one point per distinct downstream requirement newly credited, up to three per question. Work in the same dependency cycle does not add points to another member of that cycle. Manual weights replace automatic boosts for the affected decisions. Downstream and conditional links never count as directly resolved.
- Preserved tab-scoped workspace data, the original request verbatim and the existing ScopeTwin signature. The relationship list is optional for older analysis results. ScopeTwin accepts the bounded additional decisions from the enriched brief, and still verifies the same signed fields.
- The first backend run reported 11 failures because adding API cases exhausted the rate limiter shared by test clients. Isolating the new regression suite's test peer corrected the interference without changing runtime rate limits.

| Verification | Actual result |
| --- | --- |
| Backend defaults | 75 passed, 2 live tests skipped, 2 existing dependency deprecation warnings. |
| Frontend Playwright in Edge | 18 passed, 1 opt-in live browser test skipped. Includes relationship display, cycles, deduplication, priority, legacy empty state and preserving the review after a failed API request. |
| Frontend lint and production build | Both passed. |
| Opt-in backend live Gemini tests | Live analysis and live ScopeTwin both passed. |
| Updated local site through Vite | Page and proxied health HTTP 200. A live synthetic report brief returned HTTP 200 with four requirements, one decision and an evidence-linked missing prerequisite. Its quotes were checked against the original request and their owning requirements. |

Relationship discovery remains a structured model judgment, so an authentic quotation does not prove the relationship and the model can miss or misread links. Contradiction, duplicate and cycle regressions are deterministic fixtures. No push or deployment was performed.

## Phase 9 — Scope Impact Analyzer refinement

December 7, 2026

Scope: the existing Scope Impact Analyzer view only. `compareImpacts`, its category weights
and the API contract were not changed, and the backend was not touched. No result is
hardcoded and no time or cost estimate was added. No new dependencies.

### Summary and explanation

- The two interpretations are now equal-width score cards above the detail, with proportional
  bars, a delta sentence, and counts for common, added and removed components. The bars replay
  a 400 ms scale animation whenever the section becomes visible and stay static under
  `prefers-reduced-motion`.
- "What moves the score" lists the components whose weight produces the gap, largest first,
  and explains why the totals match when they are equal.
- "Why this decision matters" restates the API's functional difference, explains the gap
  without requiring the table, and shows the clarification question. It links to the ranked
  questions, and the linked decision links back to ScopeTwin.
- Each score card links to the matching interpretation in ScopeTwin.

### Detailed comparison

- The table sits in a disclosure, closed by default, with component and category counts in its
  summary and the scoring method stated above it.
- Categories cover frontend, backend, database & storage, integrations, deliverables, testing
  and responsibilities; categories with no rows are omitted.
- Component names and points align on one line, change labels are tinted chips, changed rows
  carry a subtle tint, and the table stacks into labelled cards below 720 px.
- The column headings keep the accessible names "Interpretation A" and "Interpretation B"
  while showing each option title beneath.

### Files modified

- `frontend/src/components/ScopeImpact.tsx` — summary, score drivers, plain-language section,
  links, disclosure and responsive table markup.
- `frontend/src/impact.ts` — display order and labels; new `scoreDrivers` helper. The scoring
  algorithm itself is unchanged.
- `frontend/src/components/Results.tsx` — passes the active section and the linked decision.
- `frontend/src/index.css` — summary, rationale, disclosure and stacked-table styles.
- `frontend/tests/scope.spec.ts` — expands the disclosure before the table assertions.
- `docs/decision-tools.md`, `docs/ai-assistance.md`, `docs/development-log.md`, `README.md`.

### Verification

- `oxlint` — 0 warnings; `tsc -b && vite build` — passed.
- Mocked Playwright — 15 passed, 1 skipped (live Gemini).
- Pytest — 64 passed, 2 skipped, 2 pre-existing dependency warnings.
- Visual check at 1440 px with the disclosure open and at 390 px with stacked rows;
  `document.scrollWidth` equalled 390 at the 390 px viewport.

### Remaining issues

- The clarification link opens the ranked question list, not one individual question anchor.
- Category assignment still comes from the provider; unlabelled components fall under
  "Uncategorized components".
- The panel has no export or print view.

## Phase 8 — Competition-ready product polish

December 7, 2026

Scope: UI/UX structure, response presentation, spacing and alignment, workspace navigation,
reading experience and loading experience. The backend, prompts, API contracts, Evidence Lock
validation, handoff signature and rate limits were not changed. No new dependencies.

### Interface structure

- Intake is now a separate screen: one aligned column (headline, description, request form,
  then a three-item "What you get" note row). It is hidden as soon as an analysis exists.
  The header, main content and footer share the same column width on both the intake screen
  and the workspace, so their edges line up at every viewport.
- The analysis workspace has a persistent sidebar with six labelled sections — Overview,
  Requirements, ScopeTwin, Scope Impact, Client Questions, Final Brief. Each item has a
  consistent line icon, a short caption, an active marker and a hover state.
- The sidebar also reports confirmed / unclear / missing counts and deliverable progress, so the
  review state is visible from every section.
- Sections are shown one at a time with the `hidden` attribute instead of being unmounted. The
  analysis, checklist ticks, draft text, decision weights, ScopeTwin choice and clarification
  note all survive section changes. No network request is triggered by navigation.
- Arrow keys (Up/Down/Left/Right, Home/End) move focus between sidebar links. Mobile and tablet
  layouts turn the sidebar into a sticky, horizontally scrollable section bar.

### ScopeTwin (flagship)

- Hero header explains that both interpretations are hypothetical.
- The ambiguous wording, why it matters, what changes and the question to ask are presented as a
  labelled fact list, joined by the linked decision description.
- The two interpretations are equal-width cards in a two-column grid, stacking below 900 px.
  Each card declares its assumptions, shows its workflow, hypothetical deliverables, features and
  technical components in a collapsed disclosure, and notes that it is not confirmed scope.
- Previews were rebuilt as miniature software windows: browser chrome, app bar and a distinct
  layout per surface kind (form fields, navigation, catalogue cards, cart rows, calendar cells,
  time slots, checkout steps, dashboard rows, approval queue with pending pills, confirmation
  check). All item text is a direct text node, so labels are exposed once and remain plain text.
- Loading now shows two skeleton option cards plus an indeterminate status line. The loading copy
  describes the two real backend steps and never displays a fabricated percentage.

### Response presentation

- Overview leads with counts and checklist progress, then the ScopeTwin call to action, open
  decisions and deliverables. Empty states explain what will appear.
- Requirements keep the original request beside the classifications; each group has a short
  definition, evidence quotations are visually separated with a "Source" label, and unsupported
  claims stay visible as warnings instead of being promoted.
- Clarification questions show their rank, the newly covered decisions and conditional links,
  so each question is tied to the decision it resolves. Weight changes rerank locally.
- The Scope Impact Analyzer adds bars proportional to the computed totals, a delta sentence, a
  change key and the existing comparison table.
- The final brief pairs the editor with an action panel and the list of sections it contains.

### Loading, motion and accessibility

- Skeleton placeholders, an animated checkbox, animated copy feedback, an indeterminate stage
  indicator with preserved input, disabled submit while a request is running, and actionable
  API error text with a retry label.
- Motion uses opacity and transform only, 150–250 ms for micro-interactions and 250–400 ms for
  section changes. Section reveals use a CSS animation that restarts when a view becomes
  visible, without remounting or delaying content. `prefers-reduced-motion: reduce` disables all
  animations and transitions.
- Focus is moved to the active section heading, the sidebar exposes `aria-current`, form fields
  keep labels and descriptions, and status changes use live regions.

### Spacing and design system

- Spacing tokens on a 4 px scale (4/8/12/16/24/32) replace ad-hoc values; shared tokens cover
  colour, radius, shadow and easing.
- Typography uses Georgia for editorial headings and the system UI font for body text, with
  larger minimum label sizes and tabular numerals for counts.
- Colours remain warm ivory `#F5F3ED`, charcoal `#252525`, forest `#245648` and stone `#E6E3DA`.
  Borders are thin, shadows restrained, and there are no gradients beyond decorative preview
  thumbnails, no glass effects and no continuous background animation.

### Files modified

- `frontend/src/index.css` — rewritten design system, workspace shell, previews, motion.
- `frontend/src/App.tsx` — intake layout, skeletons, error presentation, shell.
- `frontend/src/components/Results.tsx` — section restructure and empty states.
- `frontend/src/components/ScopeTwin.tsx` — flagship layout, facts list, empty and loading states.
- `frontend/src/components/Preview.tsx` — miniature app window registry.
- `frontend/src/components/ScopeImpact.tsx` — value bars, delta, comparison table.
- `frontend/src/components/QuestionEngine.tsx` — ranked question cards and weight details.
- `frontend/src/components/CopyButton.tsx` — animated copy feedback.
- `frontend/src/components/WorkspaceNav.tsx` — new persistent navigation.
- `docs/development-log.md`, `docs/ai-assistance.md`, `README.md`.

### Verification

- Backend: `pytest` — 64 passed, 2 skipped (live tests opt-in), 2 pre-existing dependency warnings.
- Mocked Playwright suite — 15 passed, 1 skipped (live Gemini test).
- Frontend: `oxlint` — 0 warnings; `tsc -b && vite build` — passed.
- Layout checks: the existing browser tests assert the 1440 px two-column review layout, the
  320 px stacked layout, and `document.scrollWidth === 320`.
- Live Gemini: the live browser test through Vite and FastAPI passed, including verbatim evidence
  and the generated draft. The live backend analysis and ScopeTwin tests passed on retry after an
  upstream `502 model_unavailable` period.
- Visual inspection in the Local browser at 1440 px and 540 px: intake, overview and ScopeTwin
  render without clipping or horizontal overflow. The Scope Impact, Client Questions and Final
  Brief views were verified by the browser tests but were not visually inspected after the final
  CSS changes.

### Remaining issues

- There is no accessibility audit tooling in the project; reduced-motion and contrast were
  reviewed manually and by CSS inspection, not measured.
- Animation frame rate was not profiled on low-powered hardware.
- Long ScopeTwin comparisons make the view tall; the disclosures reduce this but no internal
  pagination was added.
