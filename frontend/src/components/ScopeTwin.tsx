import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { Brief } from '../brief.generated'
import { scopeConflicts } from '../scope-conflicts'
import { useSlowOperation } from '../use-slow-operation'
import { nextScopeDecision } from '../effective-scope'
import type { DecisionWeights } from '../questions'
import type { TwinOption } from '../scope.generated'
import { choices, optionId, recordedDecisions, replaceDecision, requestScope, selectedOption,
  type Choice, type RecordedDecision, type ScopeState } from '../scope'
import { Preview } from './Preview'
import { Textarea } from './ui/textarea'
import { useLanguage } from '../language-context'

function Option({ option, letter, recorded }: { option: TwinOption; letter: 'A' | 'B'; recorded?: RecordedDecision }) {
  const { t } = useLanguage()
  const selected = recorded?.choice === letter
  const rejected = !!recorded && !selected
  return (
    <article className="card twin-option" data-outcome={selected ? 'selected' : rejected ? 'rejected' : 'open'}>
      <header className="twin-option-head">
        <span className="twin-badge" aria-hidden="true">{letter}</span>
        <div>
          <p className="eyebrow">{t(selected ? 'Client-selected workflow' : rejected ? 'Rejected alternative' : 'Hypothetical interpretation')}</p>
          <h3>{option.title}</h3>
        </div>
      </header>

      <div className="twin-preview">
        <div className="preview-stack">
          {option.preview.map((component, index) => <Preview key={index} component={component} />)}
        </div>
      </div>

      <section className="twin-block" aria-label={t('Interpretation {x} user workflow', { x: letter })}>
        <h4>{t('User workflow')}</h4>
        <ol className="twin-steps">{option.workflow.map((step, index) => <li key={index}>{step}</li>)}</ol>
      </section>

      <section className="twin-block" aria-label={t('Interpretation {x} hypothetical deliverables', { x: letter })}>
        <h4>{t('Hypothetical deliverables')}</h4>
        <ul className="chip-list">{option.hypothetical_deliverables.map((item, index) => <li key={index}>{item}</li>)}</ul>
      </section>

      <details className="twin-details">
        <summary>{t('Features and technical components')}</summary>
        <div className="twin-details-body">
          <h4>{t('Hypothetical features')}</h4>
          <ul className="twin-list">{option.hypothetical_features.map((item, index) => <li key={index}>{item}</li>)}</ul>
          <h4>{t('Technical components')}</h4>
          <ul className="twin-components">
            {option.technical_components.map((item, index) => (
              <li key={index}><strong>{item.name}</strong> <span className="muted">{item.responsibility}</span></li>
            ))}
          </ul>
        </div>
      </details>

      <p className="hypothetical-note">{t(selected ? 'Only explicitly approved deliverables enter the checklist.'
        : rejected ? 'Excluded from active scope.' : 'Hypothetical only — this is not confirmed client scope.')}</p>
    </article>
  )
}

function TwinSkeleton() {
  return (
    <div className="twin-skeleton" aria-hidden="true">
      {[0, 1].map((card) => (
        <div className="skeleton-card" key={card}>
          <span className="skeleton sk-line sk-w30" />
          <span className="skeleton sk-line sk-w70" />
          <span className="skeleton sk-window" />
          <span className="skeleton sk-line sk-w90" />
          <span className="skeleton sk-line sk-w60" />
        </div>
      ))}
    </div>
  )
}

function ClientDecision({ state, recorded, onChoose, onRecord, onUndo }: {
  state: ScopeState
  recorded?: RecordedDecision
  onChoose: (choice: Choice) => void
  onRecord: (record: RecordedDecision) => void
  onUndo: () => void
}) {
  const { t } = useLanguage()
  const [note, setNote] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [approvals, setApprovals] = useState<string[]>([])
  const [editing, setEditing] = useState(false)
  const submitted = useRef<string | null>(null)
  const comparison = state.result.comparison!
  const proposed = state.choice === 'A' || state.choice === 'B'
    ? [...new Set(comparison.options[state.choice === 'A' ? 0 : 1].hypothetical_deliverables)] : []

  function choose(choice: Choice) {
    onChoose(choice)
    setNote('')
    setConfirmed(false)
    setApprovals([])
  }

  function record(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!confirmed || !note.trim() || !state.choice || state.choice === 'clarify') return
    if (recorded && !editing) return
    const choice = state.choice
    const approvedDeliverables = approvals.filter((item) => proposed.includes(item))
    const submission = JSON.stringify([choice, note.trim(), [...approvedDeliverables].sort()])
    if (submitted.current === submission) return
    submitted.current = submission
    onRecord({
      comparison, choice, note: note.trim(), recordedAt: new Date().toISOString(),
      optionId: choice === 'neither' ? undefined : optionId(comparison, choice),
      approvedDeliverables,
    })
    setNote('')
    setConfirmed(false)
    setApprovals([])
    setEditing(false)
  }

  return (
    <form className="card panel-content twin-decision" onSubmit={record}>
      <div className="card-head">
        <div>
          <p className="eyebrow">{t('Client check')}</p>
          <h3 id="client-clarification" tabIndex={-1}>{t('Record the client’s decision')}</h3>
        </div>
      </div>
      {(!recorded || editing) && <><fieldset>
        <legend className="field-label">{t('Your assessment')}</legend>
        <div className="twin-choices">{(Object.keys(choices) as Choice[]).map((choice) => (
          <label className="twin-choice" key={choice}>
            <input type="radio" name="twin-choice" checked={state.choice === choice} onChange={() => choose(choice)} />
            {t(choices[choice])}
          </label>
        ))}</div>
      </fieldset>
      {state.choice && state.choice !== 'clarify' && (
        <>
          <label className="field-label" htmlFor="clarification-note">{t('Client clarification or reference')}</label>
          <Textarea
            id="clarification-note"
            value={note}
            maxLength={1000}
            placeholder={t('What the client said, and where it was recorded…')}
            onChange={(event) => setNote(event.target.value)}
          />
          <label className="twin-choice twin-confirm-choice">
            <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} />
            {t('The client explicitly clarified this decision.')}
          </label>
          {proposed.length > 0 && (
            <fieldset className="deliverable-approvals">
              <legend>{t('Deliverables explicitly approved by the client')}</legend>
              {proposed.map((item) => (
                <label className="twin-choice" key={item}>
                  <input type="checkbox" checked={approvals.includes(item)} onChange={(event) => {
                    const checked = event.target.checked
                    setApprovals((current) => checked ? [...new Set([...current, item])] : current.filter((name) => name !== item))
                  }} />
                  {item}
                </label>
              ))}
            </fieldset>
          )}
          <button className="button secondary" disabled={!confirmed || !note.trim()} type="submit">
            {t('Record client clarification')}
          </button>
        </>
      )}</>}
      {recorded && (
        <div className="notice recorded-notice" key={recorded.recordedAt}>
          <div role="status">
          <strong>{t('Client clarification recorded')}</strong>
          <p>{t(choices[recorded.choice])}</p>
          {recorded.optionId && <p>{t('Active scope, deliverables and remaining questions updated.')}</p>}
          </div>
          <p className="twin-note">{recorded.note}</p>
          <time dateTime={recorded.recordedAt}>{new Date(recorded.recordedAt).toLocaleString()}</time>
          <p>{t('This record is linked to the decision and source above. Unchecked deliverables stay outside the active checklist.')}</p>
          <div className="action-stack">
            <button className="button secondary" type="button" onClick={() => {
              if (editing) {
                setEditing(false)
                setConfirmed(false)
                return
              }
              onChoose(recorded.choice)
              submitted.current = null
              setNote(recorded.note)
              setApprovals(recorded.approvedDeliverables)
              setConfirmed(false)
              setEditing(true)
            }}>{t(editing ? 'Cancel revision' : 'Revise clarification')}</button>
            <button className="button secondary" type="button" onClick={() => {
              setNote('')
              submitted.current = null
              setApprovals([])
              setConfirmed(false)
              setEditing(false)
              onUndo()
            }}>{t('Undo clarification')}</button>
          </div>
        </div>
      )}
    </form>
  )
}

export function ScopeTwin({ brief, state, weights, onChange }: {
  brief: Brief; state?: ScopeState; weights: DecisionWeights
  onChange: (update: (scope?: ScopeState) => ScopeState, scopeChanged?: boolean) => void
}) {
  const { t } = useLanguage()
  const [loading, setLoading] = useState(false)
  const [compactPreview, setCompactPreview] = useState(false)
  const slow = useSlowOperation(loading)
  const [error, setError] = useState('')
  const controller = useRef<AbortController | null>(null)
  useEffect(() => () => controller.current?.abort(), [brief])

  function cancelComparison() {
    controller.current?.abort()
    controller.current = null
    setLoading(false)
    setError('')
  }

  async function compare(followUp?: ScopeState) {
    if (controller.current && !controller.current.signal.aborted) return
    const preferred = followUp ? nextScopeDecision(brief, followUp, weights) : undefined
    if (followUp && !preferred) return
    const active = new AbortController()
    controller.current = active
    setLoading(true)
    setError('')
    try {
      const result = await requestScope(brief, AbortSignal.any([active.signal, AbortSignal.timeout(65_000)]),
        followUp && preferred ? {
          preferred_decision_id: preferred,
          excluded_decision_ids: recordedDecisions(followUp).filter((item) => item.choice !== 'neither')
            .map((item) => item.comparison.decision_id),
        } : undefined)
      if (!active.signal.aborted) {
        if (followUp && !result.comparison) {
          setError('No meaningful follow-up simulation was available. Your recorded choices are still applied.')
        } else {
          onChange((current) => followUp && current ? { ...current, nextResult: result } : { result })
        }
      }
    } catch (failure) {
      if (!active.signal.aborted) setError(failure instanceof Error ? failure.message : 'ScopeTwin could not compare workflows.')
    } finally {
      if (controller.current === active) {
        controller.current = null
        setLoading(false)
      }
    }
  }

  const pair = state?.result.comparison
  const records = recordedDecisions(state)
  const recorded = records.find((item) => item.comparison.decision_id === pair?.decision_id)
  const conflicts = scopeConflicts(brief, records)
  const optionWarnings = pair && !recorded ? pair.options.flatMap((option, index) =>
    scopeConflicts(brief, records, { comparison: pair, option }).map((warning) => ({
      key: `${index}:${warning.key}`, message: `Option ${index === 0 ? 'A' : 'B'} · ${warning.message}`,
    }))) : []
  const pendingFollowUp = state?.nextResult
  const canFollowUp = !!(state && records.some((item) => item.choice !== 'neither') &&
    nextScopeDecision(brief, state, weights))

  function recordClarification(record: RecordedDecision) {
    if (!state || !pair) return
    if (recorded?.choice === record.choice && recorded.note === record.note &&
        recorded.approvedDeliverables.length === record.approvedDeliverables.length &&
        record.approvedDeliverables.every((item) => recorded.approvedDeliverables.includes(item))) return
    cancelComparison()
    const id = pair.decision_id
    const next = replaceDecision(state, id, record)
    const send = record.choice !== 'neither' && !state.attemptedFollowUps?.includes(id) &&
      !!nextScopeDecision(brief, next, weights)
    if (send) next.attemptedFollowUps = [...(state.attemptedFollowUps ?? []), id]
    onChange(() => next, true)
    if (send) void compare(next)
  }
  const linkedDecision = pair ? brief.decisions.find((decision) => decision.id === pair.decision_id) : undefined
  return (
    <section className="scope-twin" aria-labelledby="scope-twin">
      <header className="twin-hero">
        <div className="twin-hero-copy">
          <p className="eyebrow">{t('Interpretation comparison')}</p>
          <h2 id="scope-twin" tabIndex={-1}>{t('ScopeTwin')}</h2>
          <p className="page-lede">
            {t('Compare how two interpretations change the workflow. Record the client’s choice to update active scope.')}
          </p>
        </div>
        {!state && (
          <button className="button primary twin-cta" type="button" disabled={loading} onClick={() => void compare()}>
            {t(loading ? 'Comparing workflows…' : error ? 'Retry comparison' : 'Compare possible workflows')}
          </button>
        )}
        {pair && <button className="button secondary twin-cta" type="button"
          onClick={() => document.getElementById('client-clarification')?.focus()}>
          {t(recorded ? 'Review client clarification' : 'Record a client decision')}
        </button>}
      </header>
      {(conflicts.length > 0 || optionWarnings.length > 0) && (
        <aside className="notice" aria-label="Possible scope conflicts">
          <strong>{t('Possible scope conflicts · review with the client')}</strong>
          <p>{t('Check whether these choices can coexist before committing to the affected work.')}</p>
          <ul className="decision-list">{[...conflicts, ...optionWarnings].map((warning) =>
            <li key={warning.key}>{warning.message}</li>)}</ul>
        </aside>
      )}
      {pendingFollowUp?.comparison && (
        <div className="notice" role="status">
          <p>{t('Comparison ready for the next open decision. Your accepted outcomes are saved.')}</p>
          <button className="button secondary" type="button" onClick={() => onChange((current) => ({
            ...(current ?? state!), result: pendingFollowUp, nextResult: undefined, choice: undefined, clarification: undefined,
          }))}>{t('Review next comparison')}</button>
        </div>
      )}
      {records.some((item) => item.comparison.decision_id !== pair?.decision_id) && (
        <div className="twin-actions">
          {records.filter((item) => item.comparison.decision_id !== pair?.decision_id).map((item) => (
            <button key={item.comparison.decision_id} className="button secondary" type="button" onClick={() =>
              onChange((current) => ({
                ...(current ?? state!), result: { status: 'ready', comparison: item.comparison }, choice: item.choice,
                nextResult: current?.nextResult ?? (current?.result.comparison &&
                  !records.some((entry) => entry.comparison.decision_id === current.result.comparison?.decision_id)
                  ? current.result : undefined),
              }))
            }>{t('Review recorded decision · {title}', { title: selectedOption(item)?.title ?? item.comparison.question })}</button>
          ))}
        </div>
      )}

      {loading && (
        <div className="twin-loading">
          <div className="loading-head" role="status" aria-live="polite">
            <span className="spinner" aria-hidden="true" />
            <div>
              <p className="loading-title">{t('Building two workflow simulations…')}</p>
              <p className="muted loading-note">{t('Checking possible interpretations against the locked evidence, then verifying that each option preserves the confirmed scope.')}</p>
              {slow && <p className="muted loading-note">{t('The backend may be waking up, or Gemini may be taking longer than usual. You can stop waiting and retry.')}</p>}
            </div>
          </div>
          {!state && <TwinSkeleton />}
          <button className="button secondary" type="button" onClick={cancelComparison}>{t('Cancel comparison')}</button>
        </div>
      )}

      {error && (
        <div className="error-notice" role="alert">
          <div>
            <strong>{t('ScopeTwin could not compare these workflows')}</strong>
            <p>{error}</p>
            <p className="muted">{t('Your analysis and recorded decisions are preserved.')}</p>
          </div>
        </div>
      )}
      {state && canFollowUp && !pendingFollowUp && !loading && (
        <button className="button secondary" type="button" onClick={() => void compare(state)}>
          {t(error ? 'Retry follow-up comparison' : 'Compare next open decision')}
        </button>
      )}

      {!state && !loading && (
        <div className="empty-state twin-empty">
          <div className="empty-steps" aria-hidden="true">
            <span>A</span><span className="empty-link" /><span>B</span>
          </div>
          <h3>{t('No simulation yet')}</h3>
          <p>
            {t('ScopeTwin picks the most consequential unresolved decision and turns it into two compatible workflows. You will see each workflow, its hypothetical deliverables, and the technical components it changes.')}
          </p>
        </div>
      )}

      {state?.result.status === 'no_meaningful_ambiguity' && (
        <p className="notice">{t('No meaningful simulation is necessary for this review.')}</p>
      )}
      {state?.result.status === 'insufficient_information' && (
        <p className="notice">{t('There is not enough evidence for two compatible interpretations. Clarify the request first.')}</p>
      )}

      {state && pair && (
        <>
          <div className="card panel-content twin-evidence">
            <div className="twin-evidence-grid">
              <figure className="evidence-figure">
                <figcaption>{t('Ambiguous wording')}</figcaption>
                <blockquote>{pair.evidence.quote}</blockquote>
                {linkedDecision && (
                  <p className="evidence-decision">
                    <span className="eyebrow">{t('Linked decision')}</span>
                    {linkedDecision.description}
                  </p>
                )}
              </figure>
              <dl className="twin-facts">
                <div><dt>{t('Why it matters')}</dt><dd>{pair.uncertainty}</dd></div>
                <div><dt>{t('What changes')}</dt><dd>{pair.functional_difference}</dd></div>
                <div><dt>{t('Ask the client')}</dt><dd>{pair.question}</dd></div>
              </dl>
            </div>
          </div>

          <div className="twin-comparison-toolbar" role="group" aria-label={t('Preview layout')}>
            <span className="muted">{t('Preview width')}</span>
            <button type="button" className="button secondary small" aria-pressed={!compactPreview}
              onClick={() => setCompactPreview(false)}>{t('Wide')}</button>
            <button type="button" className="button secondary small" aria-pressed={compactPreview}
              onClick={() => setCompactPreview(true)}>{t('Compact')}</button>
          </div>
          <div className="twin-grid" data-compact={compactPreview}>
            <Option letter="A" option={pair.options[0]} recorded={recorded} />
            <Option letter="B" option={pair.options[1]} recorded={recorded} />
          </div>

          <div className="twin-actions">
            <a href="#scope-impact-title" className="button secondary">{t('Compare scope impact')}</a>
          </div>

          <ClientDecision key={pair.decision_id} state={state} recorded={recorded}
            onChoose={(choice) => onChange((current) => ({ ...(current ?? state), choice }))}
            onRecord={recordClarification}
            onUndo={() => {
              cancelComparison()
              onChange((current) => ({ ...replaceDecision(current ?? state, pair.decision_id), choice: undefined }), true)
            }}
          />
        </>
      )}
    </section>
  )
}
