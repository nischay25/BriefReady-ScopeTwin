import { useState } from 'react'
import type { Brief, Requirement } from '../brief.generated'
import type { ScopeState } from '../scope'
import { impactCategories } from '../impact'
import { compareScopeVersions, requirementChangeTypes, type ManualPair } from '../scope-change'
import { MAX_SCOPE_VERSIONS, normalizeScopeText, type ScopeVersion } from '../scope-versions'

const changeTone = {
  Added: 'confirmed', Removed: 'conflict', Modified: 'modified',
  'Uncertain match': 'unclear', Unchanged: 'neutral',
} as const

function RequirementSide({ item }: { item?: Requirement }) {
  if (!item) return <p className="muted">No paired requirement.</p>
  return (
    <>
      <p><strong>{item.description}</strong></p>
      <p className="tag" data-tone={item.status.toLowerCase()}>
        {item.status === 'Confirmed' ? 'Source verified' : item.status === 'Missing' ? 'Missing information' : 'Awaiting clarification'}
      </p>
      {item.review_candidate && <p className="muted">Unverified wording · {item.review_candidate}</p>}
      {item.evidence.length ? item.evidence.map(({ quote }, index) => <blockquote key={index}>{quote}</blockquote>) :
        <p className="muted">No source quotation available.</p>}
    </>
  )
}

function VersionDiff({ baseline, revised }: { baseline: ScopeVersion; revised: ScopeVersion }) {
  const [pairs, setPairs] = useState<ManualPair[]>([])
  const diff = compareScopeVersions(baseline, revised, pairs)
  const addedOutput = new Set(diff.addedDeliverables.map(({ name }) => normalizeScopeText(name)))
  const expansion = diff.changes.filter((item) => item.after && !addedOutput.has(normalizeScopeText(item.after.description)) &&
    (item.type === 'Added' || (item.type === 'Modified' && item.before?.status !== 'Confirmed' && item.after.status === 'Confirmed')))
  const additionalWork = diff.technical?.rows.filter((item) => item.change !== 'Removed') ?? []
  const unchanged = diff.changes.filter((item) => item.type === 'Unchanged')

  function renderRequirement({ type, before, after, candidates, reasons }: typeof diff.changes[number]) {
    return (
      <article className="change-row requirement-comparison" data-tone={changeTone[type]} key={JSON.stringify([type, before?.id, after?.id])}>
        <div className="change-row-head">
          <span className="tag" data-tone={changeTone[type]}>{type}</span>
          <p className="muted">{reasons.join(' ')}</p>
        </div>
        <div className="change-columns">
          <div><p className="eyebrow">Baseline</p><RequirementSide item={before} /></div>
          <div>
            <p className="eyebrow">Revised</p>
            {candidates?.length && before ? (
              <>
                <ul className="change-candidates">
                  {candidates.map((item) => <li key={item.id}><RequirementSide item={item} /></li>)}
                </ul>
                <label className="change-field">Pair with {before.description} for this comparison
                  <select value="" onChange={(event) => {
                    const id = event.target.value
                    if (id) setPairs((previous) => [...previous, [before.id, id]])
                  }}>
                    <option value="">Leave match uncertain</option>
                    {candidates.map((item) => <option key={item.id} value={item.id}>{item.description} · {item.id}</option>)}
                  </select>
                </label>
              </>
            ) : <RequirementSide item={after} />}
          </div>
        </div>
      </article>
    )
  }

  return (
    <div className="scope-diff" aria-live="polite">
      <div className="stat-grid change-summary" aria-label="Requirement change counts">
        {requirementChangeTypes.map((type) => (
          <div className="stat" key={type} data-tone={changeTone[type]}>
            <span className="stat-value">{diff.changes.filter((item) => item.type === type).length}</span>
            <span className="stat-label">{type}</span>
          </div>
        ))}
      </div>
      {expansion.length + diff.addedDeliverables.length + diff.pending.length + additionalWork.length > 0 && (
        <section className="notice" data-tone="unclear" aria-labelledby="expansion-title">
          <h3 id="expansion-title">Potential scope expansion</h3>
          <p>Review these changes against the agreed baseline before committing to additional work.</p>
          <ul className="decision-list">
            {expansion.map(({ after }) => after && <li key={after.id}>
              <strong>{after.description}</strong> · {after.status === 'Confirmed'
                ? 'The revised source supports this requirement. Review whether it belongs in the agreed scope.'
                : 'This proposed requirement may add work and still needs clarification.'}
            </li>)}
            {diff.addedDeliverables.map(({ name, status }) => <li key={name}>
              <strong>{name}</strong> · {status}. Adds a deliverable outside the selected baseline.
            </li>)}
            {diff.pending.map((name) => <li key={name}>{name} · Proposed deliverable awaiting explicit approval.</li>)}
            {additionalWork.map(({ key, category, after, change }) => <li key={key}>
              <strong>{after?.name}</strong> · {impactCategories[category].label}. {change === 'Added'
                ? 'The revised workflow lists an additional component.' : 'This component has different implementation responsibilities.'}
            </li>)}
          </ul>
        </section>
      )}
      <section className="card panel-content" aria-labelledby="requirement-diff">
        <div className="card-head">
          <h3 id="requirement-diff">Requirements by version</h3>
          {pairs.length > 0 && <button className="button secondary" onClick={() => setPairs([])}>Clear manual pairings</button>}
        </div>
        <p className="muted">Match by stable ID or unique wording or evidence within the same requirement type. Manual pairings apply to this comparison only.</p>
        {diff.changes.length === 0 && <p className="muted">Neither version contains requirements.</p>}
        {diff.changes.filter((item) => item.type !== 'Unchanged').map(renderRequirement)}
        {unchanged.length > 0 && (
          <details className="decision-weights">
            <summary>{unchanged.length} unchanged {unchanged.length === 1 ? 'requirement' : 'requirements'}</summary>
            {unchanged.map(renderRequirement)}
          </details>
        )}
      </section>
      <section className="card panel-content" aria-labelledby="tech-diff">
        <h3 id="tech-diff">Technical changes and deliverables</h3>
        {diff.scoreAvailable && diff.technical ? (
          <p className="muted">Recorded technical scope · {diff.technical.baselinePoints} baseline points → {diff.technical.revisedPoints} revised points.
            {' '}Difference {diff.technical.revisedPoints - diff.technical.baselinePoints} relative points. Points cover the recorded components only.</p>
        ) : <p className="muted">Relative complexity unavailable. Both versions need comparable client-selected decisions and categorized component details.</p>}
        {diff.technical ? (
          diff.technical.rows.length ? (
            <ul className="change-list">
              {diff.technical.rows.map(({ key, change, category, before, after }) => (
                <li key={key} className="change-row">
                  <strong>{after?.name ?? before?.name}</strong>
                  <p className="muted">{change} · {impactCategories[category].label}</p>
                  <div className="change-columns">
                    <p>Baseline · {before?.responsibilities.join(', ') || 'Not in recorded inventory'}</p>
                    <p>Revised · {after?.responsibilities.join(', ') || 'Not in recorded inventory'}</p>
                  </div>
                </li>
              ))}
            </ul>
          ) : <p className="muted">No differences in the recorded component inventories.</p>
        ) : <p className="muted">Component comparison unavailable. At least one version has no recorded client-selected components.</p>}
        {!diff.scoreAvailable && diff.technical && <p className="muted">These inventory differences may reflect incomplete coverage.</p>}
        <ul className="decision-list">
          {diff.addedDeliverables.map(({ name, status }) => <li key={name}>Added deliverable · {name} · {status}</li>)}
          {diff.removedDeliverables.map(({ name }) => <li key={name}>Baseline deliverable absent from revised scope · {name}</li>)}
          {diff.pending.map((name) => <li key={name}>Proposed deliverable · {name} · Approval pending</li>)}
        </ul>
      </section>
      <section className="card panel-content" aria-labelledby="dependency-diff">
        <h3 id="dependency-diff">Relevant dependencies and prerequisites</h3>
        {!!diff.relationshipChanges.length && (
          <ul className="change-list" aria-label="Relationship changes">
            {diff.relationshipChanges.map(({ key, change, link, source, target }) => (
              <li key={key} className="change-row">
                <span className="tag" data-tone={change === 'Added' ? 'confirmed' : 'conflict'}>{change} link</span>
                <p><strong>{source}</strong> {link.type === 'contradicts'
                  ? link.certainty === 'potential' ? 'may conflict with' : 'conflicts with'
                  : 'requires'} <strong>{target}</strong></p>
                <blockquote>{link.source_evidence.quote}</blockquote>
                {link.target_evidence && <blockquote>{link.target_evidence.quote}</blockquote>}
              </li>
            ))}
          </ul>
        )}
        {diff.dependencies.length ? (
          <ul className="change-list">{diff.dependencies.map(({ link, source, target, version }, index) => (
            <li className="change-row" key={index}>
              <p><strong>{version}</strong> · {source} requires {target}{link.type === 'missing_prerequisite' ? ' (missing prerequisite)' : ''}.</p>
              <blockquote>{link.source_evidence.quote}</blockquote>
              {link.target_evidence && <blockquote>{link.target_evidence.quote}</blockquote>}
            </li>
          ))}</ul>
        ) : <p className="muted">No validated prerequisite links were recorded for these requirement changes.</p>}
      </section>
    </div>
  )
}

const dateLabel = (value: string) => new Date(value).toLocaleString()

export function ScopeChanges({ versions, brief, scope, currentVersion, notice, saveDisabled, storageBlocked, onSave }: {
  versions: readonly ScopeVersion[]
  brief: Brief
  scope?: ScopeState
  currentVersion?: number
  notice?: string
  saveDisabled: boolean
  storageBlocked: boolean
  onSave: () => void
}) {
  const [baselineNumber, setBaseline] = useState<number>()
  const [revisedNumber, setRevised] = useState<number>()
  const [preview, setPreview] = useState(false)
  const baseline = versions.find((v) => v.number === baselineNumber) ?? versions[0]
  const revised = versions.find((v) => v.number === revisedNumber) ?? (versions.length > 1
    ? versions.find((v) => v.number === currentVersion) ?? versions.at(-1) : undefined)
  const comparison = preview ? { brief, scope, number: 0, savedAt: '' } : revised
  return (
    <section className="scope-changes" aria-labelledby="scope-changes">
      <header className="page-head">
        <p className="eyebrow">Version review</p>
        <h2 id="scope-changes" tabIndex={-1}>Scope Changes</h2>
        <p className="muted">Compare a saved baseline with revised client requirements before agreeing to more work.</p>
      </header>
      <section className="card panel-content" aria-labelledby="version-history">
        <div className="card-head version-head">
          <h3 id="version-history">Version history</h3>
          {baseline && <button className="button secondary" type="button" aria-pressed={preview}
            onClick={() => setPreview((current) => !current)}>
            {preview ? 'Return to saved versions' : 'Preview current scope'}
          </button>}
          <button className="button primary" disabled={saveDisabled} type="button" onClick={onSave}>
            {versions.length ? 'Save current scope version' : 'Save confirmed baseline'}
          </button>
        </div>
        <p className="muted">Saved in this browser tab. Up to {MAX_SCOPE_VERSIONS} versions are retained, with the original baseline kept.</p>
        {notice && <p className="notice" role="status">{notice}</p>}
        {storageBlocked && <p className="notice" role="alert">Session Storage could not save the latest changes. Keep this tab open to retain the current workspace.</p>}
        {baseline ? (
          <>
            <ol className="version-timeline">{versions.map((v) => <li key={v.number} data-current={v.number === currentVersion}>
              <strong>Version {v.number}{v.number === 1 ? ' · Original baseline' : ''}</strong>
              <time dateTime={v.savedAt}>{dateLabel(v.savedAt)}</time>
            </li>)}</ol>
            <div className="change-columns">
              <label className="change-field">Baseline version
                <select value={baseline.number} onChange={(event) => setBaseline(Number(event.target.value))}>
                  {versions.map((v) => <option key={v.number} value={v.number}>Version {v.number}</option>)}
                </select>
              </label>
              <label className="change-field">Revised version
                <select value={revised?.number ?? ''} disabled={preview} onChange={(event) => setRevised(Number(event.target.value))}>
                  {!revised && <option disabled value="">Save or choose a revised version</option>}
                  {versions.map((v) => <option key={v.number} value={v.number}>Version {v.number}</option>)}
                </select>
              </label>
            </div>
            {preview ? <p className="notice" role="status">Previewing the current workspace against the selected baseline. Save the current scope to keep it as a version.</p>
              : !revised && <p className="muted">Preview your current scope or save a revised version to compare changes.</p>}
          </>
        ) : <p className="empty-inline">No baseline saved. Save your current confirmed scope to start tracking changes.</p>}
      </section>
      {baseline && comparison && <VersionDiff key={`${baseline.number}:${comparison.number}`} baseline={baseline} revised={comparison} />}
    </section>
  )
}
