import type { CSSProperties } from 'react'
import type { Decision } from '../brief.generated'
import type { Comparison } from '../scope.generated'
import { compareImpacts, impactCategories, scoreDrivers, type ImpactCategory } from '../impact'
import type { RecordedDecision } from '../scope'

const changeLabels = { common: 'Common', added: 'Added in B', removed: 'Removed from B' }

function ScoreCard({ letter, title, total, max }: {
  letter: string
  title: string
  total: number
  max: number
}) {
  const width = total > 0 ? Math.max(4, Math.round((total / max) * 100)) : 0
  return (
    <article className="impact-score" style={{ '--bar-width': `${width}%` } as CSSProperties}>
      <div className="impact-score-head">
        <span className="twin-badge" aria-hidden="true">{letter}</span>
        <p className="impact-score-label">{title}</p>
        <p className="impact-score-value"><strong>{total}</strong> relative {total === 1 ? 'point' : 'points'}</p>
      </div>
      <span className="impact-bar" aria-hidden="true"><span className="impact-bar-fill" /></span>
      <a className="impact-score-link" href="#scope-twin">
        View interpretation {letter} in ScopeTwin<span aria-hidden="true"> →</span>
      </a>
    </article>
  )
}

export function ScopeImpact({ comparison, decision, active, recorded }: {
  comparison: Comparison
  decision?: Decision
  active: boolean
  recorded?: RecordedDecision
}) {
  const { impacts, totals, delta } = compareImpacts(comparison)
  const max = Math.max(totals.a, totals.b, 1)
  const optionA = comparison.options[0]
  const optionB = comparison.options[1]
  const added = impacts.filter((item) => item.change === 'added').length
  const removed = impacts.filter((item) => item.change === 'removed').length
  const common = impacts.length - added - removed
  const drivers = scoreDrivers(impacts)
  const addedPoints = impacts.reduce((sum, item) => sum + (item.change === 'added' ? item.right?.points ?? 0 : 0), 0)
  const removedPoints = impacts.reduce((sum, item) => sum + (item.change === 'removed' ? item.left?.points ?? 0 : 0), 0)
  const categoriesUsed = (Object.keys(impactCategories) as ImpactCategory[])
    .filter((category) => impacts.some((item) => item.category === category)).length
  const heavier = delta > 0 ? 'B' : 'A'
  const heavierTitle = delta > 0 ? optionB.title : optionA.title
  const lighterTitle = delta > 0 ? optionA.title : optionB.title
  const equalReason = added + removed === 0
    ? 'They list the same scored components.'
    : addedPoints === removedPoints
      ? 'The components unique to each side carry the same weight.'
      : 'The gains and losses balance out to the same total.'

  return (
    <section className="card panel-content impact-panel" aria-labelledby="scope-impact-title">
      <header className="page-head">
        <p className="eyebrow">Technical comparison</p>
        <h2 id="scope-impact-title" tabIndex={-1}>Scope Impact Analyzer</h2>
        <p className="page-lede">
          Relative complexity from the technical components listed for these hypothetical
          interpretations. Points are an estimate, not a client commitment.
        </p>
      </header>

      <div className="impact-summary" key={active ? 'in-view' : 'idle'}>
        <ScoreCard letter="A" title={optionA.title} total={totals.a} max={max} />
        <ScoreCard letter="B" title={optionB.title} total={totals.b} max={max} />
      </div>

      <p className="impact-delta" role="status">
        {recorded && recorded.choice !== 'neither'
          ? `Interpretation ${recorded.choice} is active. Its components are listed in Active technical scope below.`
          : delta === 0
          ? `Both interpretations total ${totals.a} relative ${totals.a === 1 ? 'point' : 'points'}. ${equalReason}`
          : `Interpretation ${heavier} carries ${Math.abs(delta)} more relative ${Math.abs(delta) === 1 ? 'point' : 'points'} than interpretation ${heavier === 'B' ? 'A' : 'B'}.`}
      </p>

      {delta !== 0 && drivers.length > 0 && (
        <div className="impact-drivers">
          <p className="impact-driver-head">What moves the score</p>
          <ul>
            {drivers.slice(0, 4).map((driver) => (
              <li key={`${driver.category}:${driver.name}:${driver.side}`}>
                <span className="impact-driver-name">{driver.name}</span>
                <span className="impact-driver-category">{impactCategories[driver.category].label}</span>
                <span className="impact-driver-points">
                  {driver.side === 'B' ? `+${driver.points} added to B` : `−${driver.points} kept only in A`}
                </span>
              </li>
            ))}
          </ul>
          {drivers.length > 4 && (
            <p className="muted impact-driver-more">
              {drivers.length - 4} smaller {drivers.length - 4 === 1 ? 'difference is' : 'differences are'} itemised in the detailed table.
            </p>
          )}
        </div>
      )}

      <section className="impact-why" aria-labelledby="impact-why-title">
        <p className="eyebrow">In plain language</p>
        <h3 id="impact-why-title">Why this decision matters</h3>
        <p>{comparison.functional_difference}</p>
        <p>
          {delta === 0
            ? `Either reading needs about the same technical work (${totals.a} relative ${totals.a === 1 ? 'point' : 'points'}), so the choice changes what the client receives rather than the size of the build.`
            : `${heavierTitle} needs ${Math.abs(delta)} more relative ${Math.abs(delta) === 1 ? 'point' : 'points'} of technical work than ${lighterTitle} (${Math.max(totals.a, totals.b)} against ${Math.min(totals.a, totals.b)}). The difference comes from components only one reading lists; the rest of the build is shared.`}
        </p>
        <div className="impact-why-question">
          <p className="impact-why-label">{recorded && recorded.choice !== 'neither' ? 'Original clarification question' : 'Ask before building either'}</p>
          <p>
            {comparison.question}{' '}
            {(!recorded || recorded.choice === 'neither') && <a href="#questions-title">See it in the ranked questions</a>}
          </p>
        </div>
        {decision && (
          <p className="impact-why-decision">
            Linked decision: {decision.description}{' '}
            <a href="#scope-twin">Revisit the interpretations</a>
          </p>
        )}
      </section>

      <div className="impact-key" aria-label="Change legend">
        <span className="tag" data-tone="confirmed"><span className="impact-swatch" data-change="common" aria-hidden="true" />Common {common}</span>
        <span className="tag" data-tone="unclear"><span className="impact-swatch" data-change="added" aria-hidden="true" />Added in B {added}</span>
        <span className="tag" data-tone="missing"><span className="impact-swatch" data-change="removed" aria-hidden="true" />Removed from B {removed}</span>
      </div>

      <details className="impact-details">
        <summary>
          <span>Detailed component comparison</span>
          <span className="impact-details-meta">{impacts.length} components · {categoriesUsed} categories</span>
        </summary>
        <div className="impact-details-body">
          <p className="impact-method">
            Each scored row contributes its category weight once; description-only rows carry no
            points. Scores reflect listed components only. No weight is adjusted by hand, and no
            time or cost is implied.
          </p>

          {impacts.length > 0 && (
            <div className="table-scroll">
              <table className="impact-table">
                <caption className="sr-only">Technical components and relative complexity by interpretation</caption>
                <thead>
                  <tr>
                    <th scope="col">Change</th>
                    <th scope="col">
                      <span className="impact-col-label">Interpretation A</span>
                      <span className="impact-col-title" aria-hidden="true">{optionA.title}</span>
                    </th>
                    <th scope="col">
                      <span className="impact-col-label">Interpretation B</span>
                      <span className="impact-col-title" aria-hidden="true">{optionB.title}</span>
                    </th>
                  </tr>
                </thead>
                {(Object.keys(impactCategories) as ImpactCategory[]).map((category) => {
                  const rows = impacts.filter((item) => item.category === category)
                  return rows.length > 0 && (
                    <tbody key={category}>
                      <tr className="impact-category">
                        <th scope="rowgroup" colSpan={3}>
                          {impactCategories[category].label}
                          <span className="impact-category-count">{rows.length}</span>
                        </th>
                      </tr>
                      {rows.map(({ id, left, right, change }) => (
                        <tr key={id} data-change={change}>
                          <th scope="row">
                            <span className="change-label" data-change={change}>{changeLabels[change]}</span>
                          </th>
                          {[left, right].map((entry, index) => (
                            <td key={index} data-label={`Interpretation ${index === 0 ? 'A' : 'B'}`}>
                              {entry ? (
                                <>
                                  <p className="impact-component">
                                    <strong>{entry.name}</strong>
                                    <span className="impact-points">
                                      {entry.points} {entry.points === 1 ? 'point' : 'points'}
                                    </span>
                                  </p>
                                  {entry.responsibilities.map((description) => (
                                    <p className="impact-responsibility" key={description}>{description}</p>
                                  ))}
                                </>
                              ) : <span className="muted impact-absent">Not listed</span>}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  )
                })}
              </table>
            </div>
          )}
        </div>
      </details>
    </section>
  )
}
