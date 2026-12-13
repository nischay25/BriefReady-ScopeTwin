import { useState } from 'react'
import type { Brief } from '../brief.generated'
import { dependencyIndex, downstreamPaths, validatedRelationships } from '../relationships'
import { rankQuestions, type DecisionWeights } from '../questions'
import type { ScopeState } from '../scope'
import { RelationshipNetwork } from './RelationshipNetwork'
import { useLanguage } from '../language-context'

export function RelationshipExplorer({ brief, scope, weights }: {
  brief: Brief; scope?: ScopeState; weights: DecisionWeights
}) {
  const { t } = useLanguage()
  const [selection, setSelection] = useState('')
  const [view, setView] = useState<'all' | 'focused'>('all')
  const [conflictsOnly, setConflictsOnly] = useState(false)
  const links = validatedRelationships(brief)
  const connected = new Set(links.flatMap((link) => [link.source_requirement_id, link.target_requirement_id]))
  const selectable = brief.requirements.filter(({ id }) => connected.has(id))
  const selected = selectable.find(({ id }) => id === selection) ?? selectable[0]
  const { cyclic, downstream } = dependencyIndex(links)
  const touching = links.filter((link) => link.source_requirement_id === selected?.id || link.target_requirement_id === selected?.id)
  const direct = new Set(touching.flatMap((link) => link.type !== 'contradicts' && link.target_requirement_id === selected?.id
    ? [link.source_requirement_id] : []))
  const indirect = selected ? downstream(selected.id).filter((id) => !direct.has(id)) : []
  const paths = downstreamPaths(links, selected?.id ?? '')
  const labels = new Map(selectable.map(({ id, description }) => [id, description]))
  const relevant = new Set([selected?.id, ...direct, ...indirect,
    ...touching.flatMap((link) => [link.source_requirement_id, link.target_requirement_id])])
  const open = new Set(brief.decisions.filter((decision) => decision.requirement_ids.some((id) => relevant.has(id))).map(({ id }) => id))
  const question = selected && rankQuestions(brief, weights, scope, brief.decisions.length).ranking
    .find((item) => item.newlyCovered.some((id) => open.has(id)))
  const conflicts = links.filter((link) => link.type === 'contradicts').length
  const visibleLinks = conflictsOnly && conflicts ? links.filter((link) => link.type === 'contradicts') : links
  const visibleIds = new Set(visibleLinks.flatMap((link) => [link.source_requirement_id, link.target_requirement_id]))

  return (
    <section aria-labelledby="relationships-title">
      <header className="page-head">
        <h2 id="relationships-title" tabIndex={-1}>{t('Requirement Relationships')}</h2>
        <p className="page-lede">{t('See what needs to happen first, what might be affected by a change, and what to ask the client.')}</p>
      </header>
      {!selected ? <div className="empty-state">
        <h3>{t('No relationships to review')}</h3>
        <p>{t('No links between separate requirements passed the evidence checks. You can still review individual requirements and open questions.')}</p>
        <a href="#review">{t('Review requirements')}</a>
      </div> : (
        <section className="card panel-content relationship-explorer" aria-labelledby="dependency-map">
          <h3 id="dependency-map">{t('Dependency map')}</h3>
          <p className="muted">{t(links.length - conflicts === 1 ? '{n} dependency or prerequisite' : '{n} dependencies or prerequisites', { n: links.length - conflicts })} · {conflicts ? t('{n} to review for conflicts', { n: conflicts }) : t('No conflicts detected in this analysis.')}</p>
          <label className="change-field">{t('Choose a requirement')}
            <select value={selected.id} onChange={(event) => setSelection(event.target.value)}>
              {selectable.map(({ id, description }) => <option key={id} value={id}>{description}</option>)}
            </select>
          </label>
          <div className="relationship-map-toolbar" role="group" aria-label={t('Map controls')}>
            <button type="button" className="button secondary small" aria-pressed={view === 'all'} onClick={() => setView('all')}>{t('All connections')}</button>
            <button type="button" className="button secondary small" aria-pressed={view === 'focused'} onClick={() => setView('focused')}>{t('Selected requirement')}</button>
            {view === 'all' && conflicts > 0 && <button type="button" className="button secondary small" aria-pressed={conflictsOnly}
              onClick={() => {
                if (!conflictsOnly && !touching.some((link) => link.type === 'contradicts')) {
                  setSelection(links.find((link) => link.type === 'contradicts')!.source_requirement_id)
                }
                setConflictsOnly((active) => !active)
              }}>{t('Conflicts only')}</button>}
          </div>
          {view === 'all' ? (
            <>
              <RelationshipNetwork requirements={selectable.filter(({ id }) => visibleIds.has(id))}
                links={visibleLinks} selectedId={selected.id} affectedIds={new Set([selected.id, ...direct, ...indirect])}
                onSelect={setSelection} />
              <ul className="relationship-legend" aria-label={t('How to read the graph')}>
                <li><span data-kind="dependency" aria-hidden="true">→</span><div><strong>{t('Depends on')}</strong><p>{t('The arrow points to the requirement that needs to happen first.')}</p></div></li>
                <li><span data-kind="missing" aria-hidden="true">⇢</span><div><strong>{t('Missing prerequisite')}</strong><p>{t('The dotted amber arrow points to information the team needs before it can proceed.')}</p></div></li>
                <li><span data-kind="conflict" aria-hidden="true">┄</span><div><strong>{t('Conflict')}</strong><p>{t('The dashed red line connects requirements that may disagree. Select a card to see the evidence.')}</p></div></li>
                <li><span data-kind="affected" aria-hidden="true">■</span><div><strong>{t('Could be affected')}</strong><p>{t('Green-tinted cards show work that could change if the selected requirement changes.')}</p></div></li>
              </ul>
            </>
          ) : (
          <div className="dependency-diagram" role="group" aria-label={t('Visual dependency graph')}>
            <div className="dependency-diagram-center">
              <span className="eyebrow">{t('Selected requirement')}</span>
              <strong>{selected.description}</strong>
            </div>
            <ul className="dependency-diagram-links">
              {touching.map((link) => {
                const outgoing = link.source_requirement_id === selected.id
                const other = selectable.find(({ id }) => id === (outgoing ? link.target_requirement_id : link.source_requirement_id))!
                const conflict = link.type === 'contradicts'
                const text = conflict ? (link.certainty === 'potential' ? 'May conflict with' : 'Conflicts with')
                  : outgoing ? (link.type === 'missing_prerequisite' ? 'Needs missing information' : 'Depends on')
                    : 'Depends on the selected requirement'
                return (
                  <li key={JSON.stringify([link.type, link.source_requirement_id, link.target_requirement_id])}
                    data-conflict={conflict}>
                    <span className="dependency-connector">
                      <span aria-hidden="true">{conflict ? '↔' : outgoing ? '↓' : '↑'}</span> {t(text)}
                    </span>
                    <button className="button secondary dependency-node" type="button"
                      onClick={() => setSelection(other.id)}>{other.description}</button>
                  </li>
                )
              })}
            </ul>
          </div>
          )}
          <h4>{t('Source evidence')}</h4>
          <div className="relationship-focus">
            <span className="tag">{t(selected.status)}</span>
            <h4>{selected.description}</h4>
            {selected.evidence.map(({ quote }, i) => <blockquote key={i}>{quote}</blockquote>)}
          </div>
          {cyclic.has(selected.id) && <p className="notice">{t('Some steps depend on each other. Ask which can start first.')}</p>}
          <ul className="relationship-list" aria-label={t('Direct relationships')}>
            {touching.map((link) => {
              const fromSelected = link.source_requirement_id === selected.id
              const other = selectable.find(({ id }) => id === (fromSelected ? link.target_requirement_id : link.source_requirement_id))!
              const label = link.type === 'contradicts'
                ? link.certainty === 'potential' ? 'May conflict with' : 'Conflicts with'
                : fromSelected ? link.type === 'missing_prerequisite' ? 'Needs missing information about' : 'Needs first'
                  : 'Could affect'
              const evidence = fromSelected ? link.target_evidence : link.source_evidence
              return <li key={JSON.stringify([link.type, link.source_requirement_id, link.target_requirement_id])}>
                <p className="muted">{t(label)}</p>
                <button className="button secondary" type="button" onClick={() => setSelection(other.id)}>{other.description}</button>
                {evidence && <blockquote>{evidence.quote}</blockquote>}
              </li>
            })}
          </ul>
          {!!indirect.length && <div>
            <h4>{t('Why other work could be affected')}</h4>
            <p className="muted">{t('Follow one evidence-linked path to each indirectly affected requirement.')}</p>
            {indirect.map((id) => {
              const path = paths.get(id)
              if (!path?.length) return null
              return <details key={id} className="decision-weights">
                <summary>{labels.get(id)}</summary>
                <p>{[selected.description, ...path.map((link) => labels.get(link.source_requirement_id))].join(' → ')}</p>
                <ol className="decision-list">{path.map((link) => (
                  <li key={link.source_requirement_id}>
                    {labels.get(link.source_requirement_id)} {t(link.type === 'missing_prerequisite' ? 'needs missing information about' : 'depends on')} {labels.get(link.target_requirement_id)}.
                    <blockquote>{link.source_evidence.quote}</blockquote>
                    {link.target_evidence && link.target_evidence.quote !== link.source_evidence.quote && <blockquote>{link.target_evidence.quote}</blockquote>}
                  </li>
                ))}</ol>
              </details>
            })}
          </div>}
          <aside className="notice">
            <strong>{t(question ? 'Ask the client next' : 'Client questions')}</strong>
            {question && <p>{question.prompt}</p>}
            <a href="#questions-title">{t('Review client questions')}</a>
          </aside>
          <p className="muted">{t('Links use evidence from the request. Review them with the client before changing the scope.')}</p>
        </section>
      )}
    </section>
  )
}
