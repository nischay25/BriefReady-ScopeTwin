import { useState, type ReactNode } from 'react'
import type { Brief, Requirement, RequirementStatus, ReviewReason } from '../brief.generated'
import type { DecisionWeights } from '../questions'
import type { ScopeState } from '../scope'
import type { ScopeVersion } from '../scope-versions'
import type { effectiveScope } from '../effective-scope'
import type { WorkspaceSection } from '../workspace-navigation'
import { CopyButton } from './CopyButton'
import { QuestionEngine } from './QuestionEngine'
import { RequirementRelationships } from './RequirementRelationships'
import { RelationshipExplorer } from './RelationshipExplorer'
import { ScopeImpact } from './ScopeImpact'
import { ScopeChanges } from './ScopeChanges'
import { Textarea } from './ui/textarea'
import { WorkspaceNav } from './WorkspaceNav'
import { validatedRelationships } from '../relationships'
import { useLanguage } from '../language-context'
import { languages } from '../languages'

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
  const { t } = useLanguage()
  return (
    <li className="requirement" data-status={item.status.toLowerCase()}>
      <div className="requirement-head">
        <p className="requirement-title">{item.description}</p>
        {(item.kind || item.review_reason) && (
          <div className="requirement-tags">
            {item.kind && <span className="tag">{t(kindLabels[item.kind] ?? item.kind)}</span>}
            {item.review_reason && (
              <span className="tag" data-tone={item.status.toLowerCase()}>{t(reasons[item.review_reason])}</span>
            )}
          </div>
        )}
      </div>
      {item.review_candidate && (
        <p className="unverified"><strong>{t('Unverified candidate')}</strong> {item.review_candidate}</p>
      )}
      {item.evidence.length > 0 && (
        <details className="evidence requirement-evidence" open>
          <summary className="evidence-label">{t('Source evidence')}</summary>
          {item.evidence.map(({ quote }, index) => <blockquote key={index}>{quote}</blockquote>)}
        </details>
      )}
    </li>
  )
}

interface ResultsProps {
  section: WorkspaceSection
  brief: Brief
  draft: string
  generatedDraft: string
  effective: ReturnType<typeof effectiveScope>
  checkedIds: string[]
  requestChanged: boolean
  onToggle: (id: string, checked: boolean) => void
  onEdit: (draft: string) => void
  scopeTwin: ReactNode
  draftBusy: boolean
  onSync: (reviewed?: boolean) => void
  onReset: () => void
  mergeRequired: boolean
  reviewScope?: string
  scope?: ScopeState
  weights: DecisionWeights
  scopeVersions: readonly ScopeVersion[]
  scopeCurrentVersion?: number
  scopeVersionNotice?: string
  storageBlocked: boolean
  onSaveScope: () => void
  onWeight: (id: string, weight: number | null) => void
}

export function Results({
  section, brief, draft, generatedDraft, checkedIds, requestChanged, onToggle, onEdit,
  scopeTwin, scope, weights, onWeight, draftBusy, onSync, onReset, effective, mergeRequired, reviewScope,
  scopeVersions, scopeCurrentVersion, scopeVersionNotice, storageBlocked, onSaveScope,
}: ResultsProps) {
  const { t, ui } = useLanguage()
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const deliverables = [...effective.source.map((item) => ({ ...item, attested: false })),
    ...effective.approved.map((item) => ({ ...item, attested: true }))]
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
  const selected = effective.records.find((item) => item.comparison.decision_id === comparison?.decision_id)
  const checkedDeliverables = deliverables.filter(({ id }) => checkedIds.includes(id)).length
  const relationships = validatedRelationships(brief)
  const conflicts = relationships.filter((link) => link.type === 'contradicts').length
  const nextAction = mergeRequired ? ['#brief', 'Review changes before sharing', 'Reconcile the latest scope with your edited brief.']
    : effective.open.length && !scope ? ['#scope-twin', 'Compare an open decision', 'See how different client answers change what the team would build.']
    : effective.open.length ? ['#questions-title', 'Review the remaining questions', 'Start with the answers that can clarify the most work.']
    : !scopeVersions.length && (counts.Confirmed || effective.accepted.length) ? ['#scope-changes', 'Save the current scope', 'Keep a baseline so revisions are easy to compare.']
    : ['#brief', 'Review the project brief', 'Check the source and your edits before sharing.']

  return (
    <div className="workspace-layout" data-sidebar-collapsed={sidebarCollapsed}>
      <WorkspaceNav
        section={section}
        brief={brief}
        checkedIds={checkedIds}
        deliverableIds={deliverables.map(({ id }) => id)}
        collapsed={sidebarCollapsed}
        onToggle={() => setSidebarCollapsed((collapsed) => !collapsed)}
      />
      <div className="workspace-main">
        <div className="workspace-context" role="group" aria-label={t('Project status')}>
          <a className="workspace-context-home" href="#overview">{t('Project workspace')}</a>
          <div className="workspace-context-links">
            {brief.output_language && brief.output_language !== ui && <span>
              {t('AI output language')} · <span lang={brief.output_language}>{languages[brief.output_language]}</span>
            </span>}
            <a href="#questions-title">{t(effective.open.length === 1 ? '{n} open decision' : '{n} open decisions', { n: effective.open.length })}</a>
            <a href="#scope-changes">{t(scopeVersions.length === 1 ? '{n} saved version' : '{n} saved versions', { n: scopeVersions.length })}</a>
            {mergeRequired && section !== 'brief' && <a className="workspace-context-review" href="#brief">{t('Review brief update')}</a>}
          </div>
        </div>
        {brief.output_language && brief.output_language !== ui && (
          <div className="notice language-mismatch" role="status">
            <p>{t('This brief was generated in {language}. Analyze the request again to update it to {current}.', {
              language: languages[brief.output_language], current: languages[ui],
            })}</p>
            <a href="#request">{t('Update language')}</a>
          </div>
        )}
        {requestChanged && (
          <p className="notice stale-review" role="status">
            {t('This review reflects the last analyzed request. Analyze the current request to update it.')}
          </p>
        )}

        <section className="workspace-view" hidden={section !== 'overview'} aria-labelledby="overview">
          <header className="page-head">
            <p className="eyebrow">{t('Analysis')}</p>
            <h2 id="overview" tabIndex={-1}>{t('Project overview')}</h2>
            <p className="page-lede">
              {t('What the client confirmed, what is still open, and the work this review produced.')}
            </p>
          </header>

          <div className="stat-grid">
            <div className="stat" data-tone="confirmed">
              <span className="stat-value">{counts.Confirmed}</span>
              <span className="stat-label">{t('Confirmed')}</span>
              <span className="stat-note">{t('with quotations')}</span>
            </div>
            <div className="stat" data-tone="unclear">
              <span className="stat-value">{counts.Unclear}</span>
              <span className="stat-label">{t('Unclear')}</span>
              <span className="stat-note">{t('need a decision')}</span>
            </div>
            <div className="stat" data-tone="missing">
              <span className="stat-value">{counts.Missing}</span>
              <span className="stat-label">{t('Missing')}</span>
              <span className="stat-note">{t('absent from request')}</span>
            </div>
            <div className="stat" data-tone="neutral">
              <span className="stat-value">{checkedDeliverables}/{deliverables.length}</span>
              <span className="stat-label">{t('Deliverables done')}</span>
              <span className="stat-note">{t('checklist progress')}</span>
            </div>
          </div>

          <section className="overview-next" aria-labelledby="overview-next-title">
            <div>
              <p className="eyebrow">{t('Suggested next step')}</p>
              <h3 id="overview-next-title">{t(nextAction[1])}</h3>
              <p className="muted">{t(nextAction[2])}</p>
            </div>
            <a className="button primary" href={nextAction[0]}>{t('Go to next step')} <span aria-hidden="true">→</span></a>
          </section>
          <div className="overview-links" aria-label={t('Evidence and scope summary')} role="group">
            <a href="#relationships-title">{t('{n} dependency or prerequisite links', { n: relationships.length - conflicts })}</a>
            <a href="#relationships-title">{t('{n} conflicts to review', { n: conflicts })}</a>
            <a href="#deliverables-title">{t('{n} confirmed deliverables', { n: deliverables.length })}</a>
          </div>

          <div className="overview-grid">
            <div className="overview-stack">
              <section className="card feature-card" aria-labelledby="compare-workflows">
                <p className="eyebrow">{t('Flagship simulation')}</p>
              <h3 id="compare-workflows">{t('Compare possible workflows')}</h3>
                <p className="muted">
                  {t('Explore how an open decision changes what you would build. Both readings stay hypothetical until the client confirms one.')}
                </p>
                <a className="button secondary view-link" href="#scope-twin">{t('Open ScopeTwin')}</a>
              </section>

              <section className="card panel-content" aria-labelledby="open-decisions">
                <div className="card-head">
                  <h3 id="open-decisions">{t('Open decisions')}</h3>
                  <span className="muted">{t('{n} to confirm', { n: effective.open.length })}</span>
                </div>
                {effective.open.length ? (
                  <ul className="decision-list">
                    {effective.open.slice(0, 4).map((decision) => (
                      <li key={decision.id}>{decision.description}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="empty-inline">{t('No open decisions in this review.')}</p>
                )}
                <a className="button secondary view-link" href="#questions-title">{t('Review client questions')}</a>
                {effective.accepted.length > 0 && (
                  <div className="unresolved-deliverables">
                    <h4>{t('Client-confirmed decisions')}</h4>
                    <ul>{effective.accepted.map(({ record, option }) => <li key={record.comparison.decision_id}>{option.title}</li>)}</ul>
                  </div>
                )}
              </section>
            </div>

            <section className="card panel-content checklist-card" aria-labelledby="deliverables-title">
              <div className="card-head">
                <h3 id="deliverables-title">{t('Deliverables checklist')}</h3>
                <span className="muted">{t('{n}/{m} complete', { n: checkedDeliverables, m: deliverables.length })}</span>
              </div>
              {deliverables.length ? (
                <ul className="checklist">
                  {deliverables.map(({ id, description, attested }) => (
                    <li key={id} data-client-approved={attested || undefined}>
                      <label className={checkedIds.includes(id) ? 'checked' : undefined}>
                        <input
                          type="checkbox"
                          checked={checkedIds.includes(id)}
                          onChange={(event) => onToggle(id, event.target.checked)}
                        />
                        <span>{description}</span>
                        {attested && <small className="tag" aria-hidden="true">{t('Client-confirmed')}</small>}
                      </label>
                    </li>
                  ))}
                </ul>
              ) : <p className="empty-inline">{t('No confirmed deliverables.')}</p>}
              {effective.pending.length > 0 && (
                <div className="unresolved-deliverables">
                  <h4>{t('Deliverables awaiting item approval')}</h4>
                  <ul>{effective.pending.map((description) => <li key={description}>{description}</li>)}</ul>
                </div>
              )}
              {unresolvedDeliverables.length > 0 && (
                <div className="unresolved-deliverables">
                  <h4>{t('Unresolved deliverables')}</h4>
                  <ul>{unresolvedDeliverables.map(({ id, description }) => <li key={id}>{description}</li>)}</ul>
                  <p className="muted">{t('These stay off the checklist until the client confirms them.')}</p>
                </div>
              )}
            </section>
          </div>
        </section>

        <section className="workspace-view" hidden={section !== 'review'} aria-labelledby="review">
          <header className="page-head">
            <p className="eyebrow">{t('Source review')}</p>
            <h2 id="review" tabIndex={-1}>{t('Review requirements')}</h2>
            <p className="page-lede">
              {t('Each classification is checked against the original wording. Quotations are verified verbatim on the server, so unsupported claims are surfaced instead of confirmed.')}
            </p>
          </header>

          <div className="requirement-summary">
            {requirements.map(({ status, items }) => (
              <p key={status} data-tone={status.toLowerCase()}>
                <strong>{items.length}</strong> {t(status)}
              </p>
            ))}
            <p className="requirement-summary-total">{t('{n} total', { n: brief.requirements.length })}</p>
          </div>

          <div className="review-grid">
            <section className="card panel-content source-panel" aria-labelledby="source-title">
              <div className="card-head">
                <h3 id="source-title">{t('Original request')}</h3>
                <span className="tag">{t('Verbatim')}</span>
              </div>
              <pre className="source-text" lang={brief.source_language}>{brief.original_request}</pre>
            </section>

            <section className="card panel-content" aria-label={t('Requirement classifications')}>
              {requirements.map(({ status, items }) => (
                <section className="requirement-group" key={status} aria-labelledby={`status-${status}`}>
                  <h3 className={`group-heading ${status.toLowerCase()}`} id={`status-${status}`}>
                    <span className="status-dot" aria-hidden="true" />
                    {t(status)} <span className="count">{items.length}</span>
                  </h3>
                  <p className="group-note">{t(groupDescriptions[status])}</p>
                  {items.length
                    ? <ul className="requirement-list">{items.map((item) => <RequirementItem key={item.id} item={item} />)}</ul>
                    : <p className="muted group-empty">{t(`No ${status.toLowerCase()} requirements.`)}</p>}
                </section>
              ))}
            </section>
          </div>
          <a className="button secondary" href="#relationships-title">{t('Explore relationships')}</a>
          <RequirementRelationships brief={brief} />
        </section>

        <div className="workspace-view" hidden={section !== 'relationships-title'}>
          <RelationshipExplorer brief={brief} scope={scope} weights={weights} />
        </div>
        <div className="workspace-view" hidden={section !== 'scope-twin'}>{scopeTwin}</div>

        <div className="workspace-view" hidden={section !== 'scope-impact-title'}>
          {comparison ? (
            <ScopeImpact
              comparison={comparison}
              active={section === 'scope-impact-title'}
              decision={brief.decisions.find((item) => item.id === comparison.decision_id)}
              recorded={selected}
            />
          ) : (
            <section className="card panel-content" aria-labelledby="scope-impact-title">
              <header className="page-head">
                <p className="eyebrow">{t('Technical comparison')}</p>
                <h2 id="scope-impact-title" tabIndex={-1}>{t('Scope Impact Analyzer')}</h2>
              </header>
              <div className="empty-state">
                <h3>{t('No comparison to score yet')}</h3>
                <p>
                  {t(scope
                    ? 'This analysis has no comparison to score.'
                    : 'Generate a ScopeTwin comparison to see which components change and how they affect relative complexity.')}
                </p>
                <a className="button secondary" href="#scope-twin">{t('Open ScopeTwin')}</a>
              </div>
            </section>
          )}
          {effective.accepted.length > 0 && (
            <section className="card panel-content adaptive-impact" aria-labelledby="accepted-impact">
              <h3 id="accepted-impact">{t('Active technical scope')}</h3>
              {effective.conflicts.length > 0 && <aside className="notice" aria-label={t('Possible scope conflicts')}>
                <strong>{t('Review possible conflicts with the client')}</strong>
                <ul className="decision-list">{effective.conflicts.map(({ key, message }) => <li key={key}>{message}</li>)}</ul>
              </aside>}
              {effective.accepted.map(({ record, option, points }) => (
                <div className="unresolved-deliverables active-impact-record" key={record.optionId}>
                  <h4>{option.title}</h4>
                  <p>{t(points === 1 ? '{n} relative point for this decision.' : '{n} relative points for this decision.', { n: points })}</p>
                  <p className="muted">{t('Linked decision: {name}', { name: brief.decisions.find((item) => item.id === record.comparison.decision_id)?.description ?? '' })}</p>
                  <ul>{option.technical_components.map(({ name, responsibility }, index) => (
                    <li key={index}><strong>{name}</strong> · {responsibility}</li>
                  ))}</ul>
                </div>
              ))}
            </section>
          )}
        </div>

        <div className="workspace-view" hidden={section !== 'scope-changes'}>
          <ScopeChanges versions={scopeVersions} brief={brief} scope={scope} currentVersion={scopeCurrentVersion} notice={scopeVersionNotice} storageBlocked={storageBlocked}
            saveDisabled={draftBusy} onSave={onSaveScope} />
        </div>

        <div className="workspace-view" hidden={section !== 'questions-title'}>
          <QuestionEngine brief={brief} scope={scope} weights={weights} onWeight={onWeight}
            clientDecisions={effective.accepted.length} />
        </div>

        <div className="workspace-view" hidden={section !== 'brief'}>
            <section className="card brief-editor" aria-labelledby="brief">
              <div className="card-head draft-heading panel-content">
                <div>
                  <p className="eyebrow">{t('Final deliverable')}</p>
                  <h2 id="brief" tabIndex={-1}>{t('Project brief')}</h2>
                </div>
                {edited && <span className="tag" data-tone="unclear">{t('Edited draft')}</span>}
              </div>
              <div className="brief-toolbar" role="group" aria-label={t('Brief actions')}>
                <CopyButton label={t('Copy brief')} text={draftForCopy} disabled={!draft.trim() || mergeRequired} primary />
                <button className="button secondary" type="button" disabled={draftBusy || mergeRequired} onClick={() => onSync()}>
                  {t('Update brief from review')}
                </button>
                <button
                  className="button secondary"
                  type="button"
                  disabled={(!edited && !mergeRequired) || draftBusy}
                  onClick={onReset}
                >
                  {t('Reset draft')}
                </button>
              </div>
              {mergeRequired && (
                <div className="notice merge-notice" data-tone="unclear" role="status">
                  <strong>{t('Review and merge scope changes')}</strong>
                  <p>{t('Keep your notes in the editor. Remove outdated scope wording before applying the latest generated summary.')}</p>
                  <pre className="source-text">{reviewScope}</pre>
                  <button className="button secondary" type="button" disabled={draftBusy} onClick={() => onSync(true)}>
                    {t('I reviewed my draft · Merge latest scope')}
                  </button>
                </div>
              )}
              <div className="brief-writing panel-content">
                <label className="field-label" htmlFor="draft">{t('Editable draft')}</label>
                <p className="muted draft-help" id="draft-help">
                  {t('Edits are saved in this tab and identified in the export.')}
                </p>
                <Textarea id="draft" lang={brief.output_language} className="draft-input" aria-describedby="draft-help" value={draft}
                  readOnly={draftBusy} onChange={(event) => onEdit(event.target.value)} />
              </div>
            </section>
        </div>
      </div>
    </div>
  )
}
