# BriefReady design system

## Identity and layout

The language menu uses two native selects with independent saved
preferences. The document language follows the interface setting. Indic
script fallbacks use available Noto fonts, Nirmala UI and platform fonts,
with a more generous line height. The application continues to display
the client's exact source evidence separately from translated analysis.

The multilingual pass changed the raw production bundle from 336.51 to
361.39 kB JavaScript and from 59.68 to 60.92 kB CSS. The final build reported
105.81 kB JavaScript and 13.17 kB CSS compressed with gzip. Dictionaries
ship locally and language switching makes no API requests.

The BriefReady mark shows two paths converging. The intake illustration uses
the same idea to explain how a request becomes an agreed scope. Both are SVG.
Geist is self-hosted, with Inter and system fallbacks.

| Token | Value | Use |
| --- | --- | --- |
| Canvas | `#F8F9F6` | Intake and workspace background |
| Surface | `#FFFFFF` | Forms, evidence and comparisons |
| Forest | `#245648` | Primary actions, selection and confirmed states |
| Charcoal | `#202420` | Main text |
| Muted | `#5D6861` | Supporting text |
| Border | `#E2E7E2` | Section dividers and card boundaries |
| Amber | `#745011` | Clarification and missing prerequisites |
| Red | `#8B2E26` | Conflicts, removals and errors |
| Blue | `#365A69` | Modified items in a comparison |

Spacing follows 4, 8, 12, 16, 24 and 32px tokens. Corners use 4, 8 and
12px tokens. Shadows are reserved for subtle separation. Desktop keeps
navigation beside the selected section. Compact screens use a separate
scrollable navigation strip, and ScopeTwin stacks alternatives at narrow widths.

## Workflow

Overview recommends the next action from current state. It prioritizes
brief reconciliation, then comparisons or questions for open decisions,
then preserving a baseline or reviewing the brief. Counts come from the
existing analysis, evidence validation and effective scope.

Source quotations can collapse and start open. Native buttons, links and
disclosures preserve keyboard behavior. Relationship colors are paired
with labels and distinct connectors. Wide and Compact in ScopeTwin change
presentation of the same generated preview. Comparison colors distinguish
added, removed and modified requirements alongside text labels.

## Motion and feedback

The interface uses 150ms micro-interactions, 220ms component transitions,
280ms page transitions and 340ms emphasis for important reveals. Motion
uses the shared easing curve and the global reduced-motion override.
Loading feedback remains indeterminate until the API returns. A recorded
clarification updates the option emphasis, questions, scope and draft from
real state. Manual edits and merge review use the existing safeguards.

## Local checks

Computed contrast ratios on the canvas are 14.89:1 for charcoal text,
5.49:1 for muted text, 7.95:1 for forest, 6.86:1 for amber and 7.90:1
for red. These are checks of the listed foreground/background pairs.
Browser inspection used Edge at 1440, 768, 375 and 320px. All eight
workspace sections stayed within the document width at the three smaller
sizes. Desktop arrow-key navigation, sidebar collapse, and reduced motion
were checked. This is a focused accessibility review.

| Production asset | Before | After |
| --- | ---: | ---: |
| JavaScript | 332.32 kB | 336.27 kB |
| CSS | 55.98 kB | 59.68 kB |

The production build uses the same React stack and font asset. The change
adds no animation, charting or 3D dependency.

Three single-run, cache-disabled Edge samples against local Vite measured
DOM ready at 432ms (1440px), 271ms (1024px), and 285ms (375px). First
contentful paint was captured at 496ms and 504ms in the two smaller samples.
The 1440px observation ended before first contentful paint was reported.
Observed initial layout shift was 0 in each sample. These are local timing
samples and are separate from deployed performance and Lighthouse scores.

## Review perspectives

- Product design: a single next-action button leads the overview. Evidence,
  previews and version comparisons use the same surface and spacing rules.
- Client: the intake illustration shows where a decision is needed. Quotations
  remain visible on first review, and relationship labels explain direction.
- Developer: technical details remain expandable, with actual component
  responsibilities and relative complexity available in Scope Impact.
- Judge: the walkthrough starts at intake and connects relationship evidence
  to comparison, recorded clarification and saved scope changes without a
  second landing or demo-only product flow.
