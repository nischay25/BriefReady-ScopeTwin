import type { ReactNode } from 'react'
import type { Brief, Requirement, RequirementStatus, ReviewReason } from '../brief.generated'
import type { DecisionWeights } from '../questions'
import type { ScopeState } from '../scope'
import { confirmedDeliverables } from '../workspace'
import type { WorkspaceSection } from '../workspace-navigation'
import { CopyButton } from './CopyButton'
import { QuestionEngine } from './QuestionEngine'
import { ScopeImpact } from './ScopeImpact'
import { Textarea } from './ui/textarea'
import { WorkspaceNav } from './WorkspaceNav'

const groups: RequirementStatus[] = ['Confirmed', 'Unclear', 'Missing']

const groupDescriptions: Record<RequirementStatus, string> = {
  Confirmed: 'Supported by a verbatim quotation from the request.',
  Unclear: 'Stated, but vague, conditional or contradictory. Needs a decision.',
  Missing: 'Consequential information the request does not contain.',
}

const reasons: Record<ReviewReason, string> = {
  ambiguity: 'Needs clarification',
  contradiction: 'Conflicting wording',
  invalid_quote: 'Invalid quotation',
  missing: 'Details absent from request',
  uncertain: 'Evidence uncertain',
  unsupported: 'Unsupported by evidence',
}

const kindLabels: Record<string, string> = {
  deliverable: 'Deliverable',
  feature: 'Feature',
  constraint: 'Constraint',
  deadline: 'Deadline',
  responsibility: 'Responsibility',
}

function RequirementItem({ item }: { item: Requirement }) {
  return (
    <li className="requirement" data-status={item.status.toLowerCase()}>
      <div className="requirement-head">
        <p className="requirement-title">{item.description}</p>
        {(item.kind || item.review_reason) && (
          <div className="requirement-tags">
            {item.kind && <span className="tag">{kindLabels[item.kind] ?? item.kind}</span>}
            {item.review_reason && (
              <span className="tag" data-tone={item.status.toLowerCase()}>{reasons[item.review_reason]}</span>
            )}
          </div>
        )}
      </div>
      {item.review_candidate && (
        <p className="unverified"><strong>Unverified candidate</strong> {item.review_candidate}</p>
      )}
      {item.evidence.length > 0 && (
        <div className="evidence">
          <p className="evidence-label" aria-hidden="true">Source</p>
          {item.evidence.map(({ quote }, index) => <blockquote key={index}>{quote}</blockquote>)}
        </div>
      )}
    </li>
  )
}

interface ResultsProps {
  section: WorkspaceSection
  brief: Brief
  draft: string
  generatedDraft: string
  checkedIds: string[]
  requestChanged: boolean
  onToggle: (id: string, checked: boolean) => void
  onEdit: (draft: string) => void
  scopeTwin: ReactNode
  draftBusy: boolean
  onSync: () => void
  scope?: ScopeState
  weights: DecisionWeights
  onWeight: (id: string, weight: number | null) => void
}

export function Results({
  section, brief, draft, generatedDraft, checkedIds, requestChanged, onToggle, onEdit,
  scopeTwin, scope, weights, onWeight, draftBusy, onSync,
}: ResultsProps) {
  const deliverables = confirmedDeliverables(brief)
  const unresolvedDeliverables = brief.requirements.filter(
    (item) => item.kind === 'deliverable' && item.status !== 'Confirmed',
  )
  const edited = draft !== generatedDraft
  const draftForCopy = edited ? `User-edited draft • Review additions against the source.\n\n${draft}` : draft
  const requirements = groups.map((status) => ({
    status, items: brief.requirements.filter((item) => item.status === status),
  }))
  const counts = Object.fromEntries(requirements.map(({ status, items }) => [status, items.length])) as
    Record<RequirementStatus, number>
  const comparison = scope?.result.comparison
  const checkedDeliverables = deliverables.filter(({ id }) => checkedIds.includes(id)).length

  return (
    <div className="workspace-layout">
      <WorkspaceNav
        section={section}
        brief={brief}
        checkedIds={checkedIds}
        deliverableIds={deliverables.map(({ id }) => id)}
      />
      <div className="workspace-main">
        {requestChanged && (
          <p className="notice stale-review" role="status">
            This review reflects the last analyzed request. Analyze the current request to update it.
          </p>
        )}

        <section className="workspace-view" hidden={section !== 'overview'} aria-labelledby="overview">
          <header className="page-head">
            <p className="eyebrow">Analysis</p>
            <h2 id="overview" tabIndex={-1}>Project overview</h2>
            <p className="page-lede">
              What the client confirmed, what is still open, and the work this review produced.
            </p>
          </header>

          <div className="stat-grid">
            <div className="stat" data-tone="confirmed">
              <span className="stat-value">{counts.Confirmed}</span>
              <span className="stat-label">Confirmed</span>
              <span className="stat-note">with quotations</span>
            </div>
            <div className="stat" data-tone="unclear">
              <span className="stat-value">{counts.Unclear}</span>
              <span className="stat-label">Unclear</span>
              <span className="stat-note">need a decision</span>
            </div>
            <div className="stat" data-tone="missing">
              <span className="stat-value">{counts.Missing}</span>
              <span className="stat-label">Missing</span>
              <span className="stat-note">absent from request</span>
            </div>
            <div className="stat" data-tone="neutral">
              <span className="stat-value">{checkedDeliverables}/{deliverables.length}</span>
              <span className="stat-label">Deliverables done</span>
              <span className="stat-note">checklist progress</span>
            </div>
          </div>

          <div className="overview-grid">
            <div className="overview-stack">
              <section className="card feature-card" aria-labelledby="compare-workflows">
                <p className="eyebrow">Flagship simulation</p>
                <h3 id="compare-workflows">Compare possible workflows</h3>
                <p className="muted">
                  Explore how an open decision changes what you would build. Both readings stay
                  hypothetical until the client confirms one.
                </p>
                <a className="button primary view-link" href="#scope-twin">Open ScopeTwin</a>
              </section>

              <section className="card panel-content" aria-labelledby="open-decisions">
                <div className="card-head">
                  <h3 id="open-decisions">Open decisions</h3>
                  <span className="muted">{brief.decisions.length} to confirm</span>
                </div>
                {brief.decisions.length ? (
                  <ul className="decision-list">
                    {brief.decisions.slice(0, 4).map((decision) => (
                      <li key={decision.id}>{decision.description}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="empty-inline">No open decisions. The request is fully specified.</p>
                )}
                <a className="button secondary view-link" href="#questions-title">Review client questions</a>
              </section>
            </div>

            <section className="card panel-content checklist-card" aria-labelledby="deliverables-title">
              <div className="card-head">
                <h3 id="deliverables-title">Deliverables checklist</h3>
                <span className="muted">{checkedDeliverables}/{deliverables.length} complete</span>
              </div>
              {deliverables.length ? (
                <ul className="checklist">
                  {deliverables.map(({ id, description }) => (
                    <li key={id}>
                      <label className={checkedIds.includes(id) ? 'checked' : undefined}>
                        <input
                          type="checkbox"
                          checked={checkedIds.includes(id)}
                          onChange={(event) => onToggle(id, event.target.checked)}
                        />
                        <span>{description}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              ) : <p className="empty-inline">No confirmed deliverables.</p>}
              {unresolvedDeliverables.length > 0 && (
                <div className="unresolved-deliverables">
                  <h4>Unresolved deliverables</h4>
                  <ul>{unresolvedDeliverables.map(({ id, description }) => <li key={id}>{description}</li>)}</ul>
                  <p className="muted">These stay off the checklist until the client confirms them.</p>
                </div>
              )}
            </section>
          </div>
        </section>

        <section className="workspace-view" hidden={section !== 'review'} aria-labelledby="review">
          <header className="page-head">
            <p className="eyebrow">Source review</p>
            <h2 id="review" tabIndex={-1}>Review requirements</h2>
            <p className="page-lede">
              Each classification is checked against the original wording. Quotations are verified
              verbatim on the server, so unsupported claims are surfaced instead of confirmed.
            </p>
          </header>

          <div className="requirement-summary">
            {requirements.map(({ status, items }) => (
              <p key={status} data-tone={status.toLowerCase()}>
                <strong>{items.length}</strong> {status}
              </p>
            ))}
            <p className="requirement-summary-total"><strong>{brief.requirements.length}</strong> total</p>
          </div>

          <div className="review-grid">
            <section className="card panel-content source-panel" aria-labelledby="source-title">
              <div className="card-head">
                <h3 id="source-title">Original request</h3>
                <span className="tag">Verbatim</span>
              </div>
              <pre className="source-text">{brief.original_request}</pre>
            </section>

            <section className="card panel-content" aria-label="Requirement classifications">
              {requirements.map(({ status, items }) => (
                <section className="requirement-group" key={status} aria-labelledby={`status-${status}`}>
                  <h3 className={`group-heading ${status.toLowerCase()}`} id={`status-${status}`}>
                    <span className="status-dot" aria-hidden="true" />
                    {status} <span className="count">{items.length}</span>
                  </h3>
                  <p className="group-note">{groupDescriptions[status]}</p>
                  {items.length
                    ? <ul className="requirement-list">{items.map((item) => <RequirementItem key={item.id} item={item} />)}</ul>
                    : <p className="muted group-empty">No {status.toLowerCase()} requirements.</p>}
                </section>
              ))}
            </section>
          </div>
        </section>

        <div className="workspace-view" hidden={section !== 'scope-twin'}>{scopeTwin}</div>

        <div className="workspace-view" hidden={section !== 'scope-impact-title'}>
          {comparison ? (
            <ScopeImpact
              comparison={comparison}
              active={section === 'scope-impact-title'}
              decision={brief.decisions.find((item) => item.id === comparison.decision_id)}
            />
          ) : (
            <section className="card panel-content" aria-labelledby="scope-impact-title">
              <header className="page-head">
                <p className="eyebrow">Technical comparison</p>
                <h2 id="scope-impact-title" tabIndex={-1}>Scope Impact Analyzer</h2>
              </header>
              <div className="empty-state">
                <h3>No comparison to score yet</h3>
                <p>
                  {scope
                    ? 'This analysis has no comparison to score.'
                    : 'Generate a ScopeTwin comparison to see which components change and how they affect relative complexity.'}
                </p>
                <a className="button secondary" href="#scope-twin">Open ScopeTwin</a>
              </div>
            </section>
          )}
        </div>

        <div className="workspace-view" hidden={section !== 'questions-title'}>
          <QuestionEngine brief={brief} scope={scope} weights={weights} onWeight={onWeight} />
        </div>

        <div className="workspace-view" hidden={section !== 'brief'}>
          <div className="brief-layout">
            <section className="card panel-content brief-editor" aria-labelledby="brief">
              <div className="card-head draft-heading">
                <div>
                  <p className="eyebrow">Final deliverable</p>
                  <h2 id="brief" tabIndex={-1}>Project brief</h2>
                </div>
                {edited && <span className="tag" data-tone="unclear">Edited draft</span>}
              </div>
              <label className="field-label" htmlFor="draft">Editable draft</label>
              <p className="muted draft-help" id="draft-help">
                Your edits stay in this draft. Review source quotations in Requirements.
              </p>
              <Textarea
                id="draft"
                className="draft-input"
                aria-describedby="draft-help"
                value={draft}
                readOnly={draftBusy}
                onChange={(event) => onEdit(event.target.value)}
              />
            </section>

            <aside className="card panel-content brief-actions" aria-label="Brief actions">
              <h3>Export and share</h3>
              <p className="muted">
                Copy the current draft exactly as written. Edited drafts are labelled so reviewers
                can check additions against the source.
              </p>
              <div className="action-stack">
                <CopyButton label="Copy brief" text={draftForCopy} disabled={!draft.trim()} primary />
                <button className="button secondary" type="button" disabled={draftBusy} onClick={onSync}>
                  Update brief from review
                </button>
                <button
                  className="button secondary"
                  type="button"
                  disabled={!edited || draftBusy}
                  onClick={() => onEdit(generatedDraft)}
                >
                  Reset draft
                </button>
              </div>
              <div className="brief-note">
                <p className="eyebrow">Included sections</p>
                <ul>
                  <li>Confirmed requirements with source quotations</li>
                  <li>Confirmed deliverables</li>
                  <li>Open decisions and clarifications</li>
                  <li>Prioritized clarification questions</li>
                </ul>
              </div>
            </aside>
          </div>
        </div>
      </div>
    </div>
  )
}
