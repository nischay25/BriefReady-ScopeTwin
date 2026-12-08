# Development log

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
