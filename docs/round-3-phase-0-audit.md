# Round 3 Phase 0 audit and implementation plan

Team Omni · CodeAstra India 2026 · Audit performed December 12, 2026 IST  
Submission deadline December 14, 2026 at 11:59 PM IST.

## Baseline and provenance

- Audited local `main` and checked the remote directly. Both point to `8d9f5964ed84c10e4375dad20661e61e6b0d8723`. No tracked changes were present at audit start.
- The published root commit `4ceb867` includes the Codex and Freebuff working-tree snapshot. Subsequent commits record hosting and Gemini reliability changes. The repository does not show a separate Freebuff commit history or support file-by-file attribution. The December 8 publication date is distinct from the earlier work dates recorded in the development log.
- An existing, empty, untracked file named `README.md#configure-gemini` was left intact. Exclude it from future commits unless the team identifies a purpose for it.
- Read the project instructions, README, assistance and development logs, API and decision-tool docs, generated schemas, source, tests and deployment configuration. Treat implementation and current test results as authoritative where historical docs differ.

## Current architecture and reuse

| Area | Audited behavior and reusable code |
| --- | --- |
| Intake and API | React/Vite and FastAPI keep the pasted request separate from the editable draft. `api.ts` posts relative URLs. Vite proxies locally and Vercel rewrites to the Oregon Render backend in production. Render Free has a cold start. `/api/health` tests the process only. |
| Evidence Lock | `analysis.py` uses one Gemini extraction call and a second verification call when eligible candidates exist. Exact evidence checks precede semantic review. `lock_requirement` owns classification. IDs derive from the normalized result, evidence and status. Only confirmed deliverable requirements feed the checklist. |
| Decision contract | `schemas.py` exposes a Brief containing requirements, decisions, questions and deliverables. Decision links point to requirement IDs. Question links distinguish direct and optional conditional coverage. The current backend creates one decision and question per non-confirmed requirement with default weight 1. ScopeTwin uses its separate result schema, while the legacy Brief interpretations array is currently empty. |
| Trust boundary | `handoff.py` signs the exact source, requirements and decisions. `analyze_api.py` checks the token before ScopeTwin. Questions, deliverables, locally recorded answers and future version records are outside that signature. The token is an integrity check, not user authentication. |
| ScopeTwin | `scope_twin.py` chooses one eligible unresolved decision, validates IDs and exact evidence, then verifies the two proposed workflows against the original source and constraints. `Preview.tsx` renders an allowlisted set of plain-text surfaces. Preserve validation, abstention and the existing views. |
| Scope Impact | `impact.ts` matches components by normalized name and category, computes weighted totals and reports common, added or removed entries. Responsibilities are displayed separately per side, but a changed responsibility on a shared component remains classified as common. Reuse the category model, normalization and row presentation. |
| Questions | `questions.ts` greedily covers unresolved decisions by marginal weight, deduplicates and uses stable tie-breaking. Conditional links are displayed and earn zero coverage. `QuestionEngine.tsx` supports user weight overrides. Reuse the ranking loop. |
| Workspace and UI | `App.tsx` owns one workspace object, request lifecycle and stale-response guards. `Results.tsx` swaps six mounted sections by hash and `WorkspaceNav.tsx` provides navigation. `workspace.ts` restores tab-scoped Session Storage with runtime guards and stores the draft, checks, scope and weights. No database, accounts or durable project history exist. |

## What clarification does today

1. ScopeTwin asks for a note and explicit acknowledgement that the client clarified the decision. A tentative choice, including a preview selection without acknowledging it, does not resolve anything.
2. The workspace persists a single comparison, selection and attested note with timestamp. Its decision is inferred from the accompanying comparison. A later recorded answer can replace it.
3. A verified-by-user A/B choice removes that comparison's decision from question ranking immediately. Neither leaves it open. The original analysis, two previews, impact comparison and confirmed checklist remain unchanged.
4. The final brief receives the latest clarification and ranked questions only after **Update brief from review**. Successful re-analysis replaces the active review and checklist and clears prior scope state. The app warns before replacing an edited draft. Reloading the same tab restores the current workspace.

## Gaps and technical debt

| Priority | Finding and implication |
| --- | --- |
| P0 | Gemini availability and latency can interrupt a live demo. ScopeTwin uses two sequential structured calls once a pair is proposed, each with an outer 26-second deadline. Prior public analysis passed while ScopeTwin timed out. The current audit records health separately from inference. Reuse the accepted comparison locally and budget any follow-up request. |
| P0 | Re-analysis discards the prior structured review. Current content-derived IDs can change when the wording, quote or status changes. Version comparison needs one-to-one matching across snapshots with a conservative unmatched path. |
| P0 | Contradictions currently surface per candidate through a review reason. No requirement-to-requirement edges, missing prerequisite links or inferred decision dependencies exist. A plausible quotation alone does not prove a relationship. |
| P1 | Client clarification is mutable and coupled to the active comparison. A decision-keyed record needs a revision ID and stable option reference. Keep attested clarification separate from source-verified requirements and avoid interpreting a note as new accepted scope. |
| P1 | Editing the generated suffix then syncing can append another summary because the old suffix only gets replaced when it matches exactly at the end. Keep edited text intact and put the effective scope summary in a separate generated region or view. |
| P1 | Client restore guards validate shapes and some links, but do not cover every server invariant. An expanded session format needs reference checks, size limits, legacy-state migration and graceful storage-quota handling. Current tab-scoped state is not durable backup. |
| P1 | Some unresolved rows share generic wording, making title-only matching unsafe. Component category/name matching misses synonyms. Automatic matching and impact inference need uncertainty labels. |
| P2 | The analysis docs still list a 12-second transport timeout; `gemini.py` uses 18 seconds and distinguishes region errors. README has a two-backtick closing fence in its local setup example. Existing public model-route limits are process-local and depend on the proxy's client address handling. The two baseline dependency deprecation warnings are separate maintenance work. |

## Proposed shared design

Keep each signed Brief and its original request immutable. Reference it using a local revision ID. Add bounded, revision-scoped clarification records keyed by decision ID and reference an option by ID, with the chosen option snapshot or archived pair available for rendering. Store an attested timestamp and note. Derive the effective workspace from one state transition. Keep evidence-verified requirements, client-attested scope applied from a chosen projection, and hypothetical alternatives distinct in state and display. Preserve editable brief text independently.

Add optional relationship data to Brief. Keep existing IDs and response fields readable by the current frontend. Use existing analysis verification for relationship candidates, plus deterministic checks and an empty graph when isolated relationship data fails validation. Keep the first iteration in Session Storage and use the current UI, preview registry and impact components. No new runtime infrastructure or package dependencies are required.

## Improvement 1 — Adaptive ScopeTwin

**Approach.** On an attested A/B choice, immediately render the selected workflow and reuse the existing component comparison to show its delta against the alternative. Update the client's effective deliverables and remaining ranked questions in the same transaction. Keep newly implied deliverables labeled as projected until explicitly accepted and preserve source-verified checklist entries. Archive the original pair and attach the current outcome to its decision. For another eligible open decision, automatically queue at most one normal ScopeTwin request after the local update, excluding resolved decision IDs. Keep the previous accepted outcome usable on provider failure and expose a retry. Cancel or ignore stale responses after revision change, clear or a newer clarification. No provider call is needed for the accepted result or when no eligible decisions remain.

**Planned files.**

- Frontend `frontend/src/App.tsx`, `workspace.ts`, `scope.ts`, `questions.ts`, `components/ScopeTwin.tsx`, `components/ScopeImpact.tsx`, `components/Results.tsx`, and `components/WorkspaceNav.tsx`; reuse `components/Preview.tsx` and `impact.ts`.
- Backend `backend/app/analyze_api.py` and `scope_twin.py` for the optional follow-up filter. Validate IDs against the verified brief and restrict eligible links after signature verification. Treat exclusion as a simulation filter, not server verification of what the client said; never write browser decisions into the signed analysis.
- Tests `backend/tests/test_scope_twin.py`, `frontend/tests/scope.spec.ts`, `frontend/tests/engines.spec.ts`, `frontend/tests/workflow.spec.ts`.

**Acceptance.** A fixture with at least two decisions updates the preview, component delta, effective deliverables and question list on A/B without waiting for Gemini. A follow-up never selects the resolved decision, and a 502 or timeout leaves the previous accepted outcome readable. Neither and unattested choices do not resolve scope. A same-tab reload restores the outcome, and a stale response cannot replace a newer revision. The original signed payload and user-edited brief remain unchanged.

## Improvement 2 — Requirement Dependency and Contradiction Engine

**Approach.** Add typed `requires`, `contradicts` and `missing_prerequisite` links with evidence references. Use optional bounded indexed candidates inside the existing verification response, then map validated candidates to final requirement IDs. Require exact, supporting quotations for contradictions and links, retain an anchored missing prerequisite as an explicit gap, and never create evidence for the missing information. Reuse existing conflicting evidence when available. Validate endpoints, uniqueness and quote ownership, canonicalize symmetric contradictions, reject self-loops and keep prerequisite cycles visible for human review without counting them twice. Keep base classification when no reliable relationship can be established. Existing reviewed conflicts remain open and surface both sides. Give directly resolving blockers a bounded bonus from distinct unresolved downstream decisions; conditional links keep zero direct coverage, and manual weights take precedence. Explain each boost.

**Planned files.**

- Backend `backend/app/schemas.py`, `analysis.py` and new `requirement_graph.py`. Extend `backend/tests/test_analysis.py` and add `backend/tests/test_requirement_graph.py`. Export both contracts using `backend/export_schema.py` and regenerate `docs/brief.schema.json` and `frontend/src/brief.generated.ts`; ScopeTwin artifacts change only if their contract changes. No new endpoint.
- Frontend `frontend/src/api.ts`, `questions.ts`, `components/Results.tsx`, `components/QuestionEngine.tsx`, `frontend/tests/engines.spec.ts` and `frontend/tests/workflow.spec.ts`.

**Acceptance.** A test corpus contains direct dependency, conflicting quotes, a missing prerequisite, a cycle, and an unrelated pair. The first three are visible with grounded provenance; the cycle terminates with an explicit review hint and the unrelated pair is excluded. Invalid IDs or quotes cannot enter the graph. A blocker ranks above an equally weighted independent question, and resolving it recalculates ranking without closing downstream decisions. Repeat the same fixture to verify stable ordering. Analysis still uses at most two provider calls; verify structured output size with a live synthetic smoke test when available.

Before signing the enriched brief, attach each validated conflict or missing prerequisite to an actionable decision. If it already has a matching open decision, reuse it. An unresolved verified conflict must keep conflicting deliverables out of the confirmed checklist. Relationship candidates that fail validation leave the original Evidence Lock result intact.

## Improvement 3 — Scope Change Analyzer

**Approach.** Capture a bounded set of immutable, dated revisions in the current tab. Save on successful re-analysis and when the user explicitly saves a clarified baseline; avoid snapshots on every keystroke. Compare revisions with a pure function. First match exact IDs, then match a unique normalized requirement kind and evidence or textual anchor. Treat ambiguous matches as added/removed with an option to pair those entries for the comparison. Mark matched changes in wording, status, kind or substantive evidence as modified. Compare structured accepted components using existing normalization and surface responsibility changes even when component weights match. For unmodeled changes, show a labeled suggested area or “technical impact not assessed.” Separate edited draft text from the structural diff. Require no Gemini call to inspect or compare stored versions.

**Planned files.**

- Frontend `frontend/src/workspace.ts` for history, limits and migration, `App.tsx` for capture, new `frontend/src/scope-change.ts` and `frontend/src/components/ScopeChanges.tsx` for comparison and rendering. Integrate in the existing **Final Brief** view via `components/Results.tsx` and reuse `impact.ts`. Add `frontend/tests/scope-change.spec.ts` and extend `frontend/tests/workflow.spec.ts`.
- No new backend endpoint or data store. Use the existing Brief schema plus local revision envelopes. For all features update `README.md`, `docs/analysis-api.md`, `docs/decision-tools.md`, `docs/scope-twin.md`, `docs/development-log.md` and `docs/ai-assistance.md` where behavior changes. Only add necessary styling to existing components.

**Acceptance.** Compare fixtures containing one clear addition, removal and modification and assert exact counts and evidence. Reordering existing items produces no change. Duplicate candidate matches are flagged instead of paired silently. The diff shows an affected component and a responsibility change, distinguishes unknown effects and does not claim cost or time. Verify legacy-session restore, history reload, a bounded cap with a preserved baseline, expected retention after failed re-analysis, unchanged draft and checklist where applicable, and Clear Session removing all local revisions. Switching versions issues zero model requests.

## Sequence, risks and release gates

| Target, IST | Work and exit gate |
| --- | --- |
| Dec 12 | Record baseline. Agree on the optional relationship fields, the local revision envelope and the clarification reducer. Add representative fixtures before changing flows. |
| Dec 13 morning | Implement Evidence Lock relationship extension and blocker ranking. Validate graph references, reject unsupported links and confirm the original two-call budget. |
| Dec 13 afternoon | Implement local adaptive updates and one bounded follow-up simulation. Demonstrate A/B, neither, no remaining decision, retry and stale-response cases. |
| Dec 14 morning | Add revision capture and structured comparison in Final Brief. Verify baseline selection, reload, ambiguous matches and related component impacts. |
| Dec 14 afternoon and evening | Run full backend and frontend suites, lint, production build and mobile smoke checks. Rehearse one synthetic end-to-end example backed by actual recorded results if live Gemini fails. Leave time before 11:59 PM IST for submission. No release actions are in this audit. |

The dependency order is contracts and provenance first, adaptive state next, version capture and diff after the state shape settles. The deterministic diff can be developed against fixtures after the envelope is agreed. High risks are provider timeouts, semantic false positives, mistaken cross-version matching, session quota and state loss. Mitigate with forecasted call budgets, exact evidence and conservative links, explicit uncertain matches, bounded history, and failure tests. Freeze scope before polish. Defer collaboration, database persistence, generalized graph visualization, parallel model agents and automated fuzzy matching.

Keep work based on the existing history and use normal commits with genuine timestamps. Record actual changes, commands and tests in a dated Round 3 development-log section and credit Codex and Freebuff accurately. The stated deadline is known; confirm the official start boundary from the organizers before labeling earlier work as Round 3. Keep release approval separate because pushing to GitHub `main` can trigger hosting automation.

## Verification on December 12, 2026

| Check | Observed result |
| --- | --- |
| Backend Pytest under Python 3.11.9 | 64 passed, 2 skipped opt-in live Gemini tests, 2 dependency deprecation warnings. |
| Frontend Playwright in Edge | 15 passed, 1 skipped opt-in live Gemini test. Includes deterministic scoring and ranking and mocked browser workflows. |
| Frontend lint | Passed without lint warnings. |
| Frontend production build under Node 24.12.0 | Passed. Vite transformed 30 modules. |
| GitHub comparison | Local tracked baseline matches remote `main` at `8d9f596`. |
| Public website and hosting | Vercel page HTTP 200 in 1.21 s. Vercel-proxied health HTTP 200 in 53.22 s. Direct Oregon health checked afterward returned HTTP 200 in 0.63 s. The timing is consistent with a cold start but does not prove one. This audit did not run live Gemini inference. |

Phase 0 added this planning report only. Application source, deployment settings and Git history were left intact. Nothing was pushed or deployed.
