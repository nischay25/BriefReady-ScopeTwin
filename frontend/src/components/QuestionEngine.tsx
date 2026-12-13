import type { Brief } from '../brief.generated'
import { decisionWeight, MAX_DECISION_WEIGHT, QUESTION_BUDGET, rankQuestions, type DecisionWeights, type RankedQuestion } from '../questions'
import type { ScopeState } from '../scope'
import { CopyButton } from './CopyButton'

export function QuestionEngine({ brief, scope, weights, onWeight, clientDecisions }: {
  brief: Brief
  scope?: ScopeState
  weights: DecisionWeights
  onWeight: (id: string, weight: number | null) => void
  clientDecisions: number
}) {
  const { ranking, decisions } = rankQuestions(brief, weights, scope, brief.decisions.length)
  const descriptions = new Map(decisions.map((decision) => [decision.id, decision.description]))
  const requirements = new Map(brief.requirements.map((item) => [item.id, item.description]))
  const copy = ranking.map(({ prompt }, index) => `${index + 1}. ${prompt}`).join('\n')

  function renderQuestion(item: RankedQuestion, index: number) {
    return (
      <li key={item.id} className="ranked-question" data-blocking={item.blockerBonus > 0}>
        <span className="rank-badge" aria-hidden="true">{index + 1}</span>
        <div className="question-body">
          <div className="question-heading">
            <p className="requirement-title">{item.prompt}</p>
            <CopyButton label={`Copy question ${index + 1}`} text={item.prompt} />
          </div>
          <p className="question-meta">
            Adds {item.gain} importance points · {item.newlyCovered.length} newly covered {item.newlyCovered.length === 1 ? 'decision' : 'decisions'}
          </p>
          <ul className="resolves-list" aria-label="Resolves">
            {item.newlyCovered.map((id) => <li key={id}><span className="tag">Decision</span> {descriptions.get(id)}</li>)}
          </ul>
          {item.blockerBonus > 0 && (
            <p className="question-conditional">
              Priority boost +{item.blockerBonus}. The answer may unblock {item.blockedRequirements.length}{' '}
              {item.blockedRequirements.length === 1 ? 'requirement' : 'requirements'}.
              {' '}{item.blockedRequirements.map((id) => requirements.get(id)).join(' · ')}
            </p>
          )}
          {!!item.conditional.length && (
            <p className="question-conditional">
              May also affect: {item.conditional.map((id) => descriptions.get(id)).join('; ')}. These decisions contribute no points.
            </p>
          )}
        </div>
      </li>
    )
  }

  return (
    <section className="card panel-content questions-panel" aria-labelledby="questions-title">
      <header className="page-head questions-head">
        <div>
          <p className="eyebrow">Minimum question engine</p>
          <h2 id="questions-title" tabIndex={-1}>Clarification questions</h2>
          <p className="page-lede">
            Ranked by the importance of newly covered decisions and the work those decisions may unblock.
            The set stops when no question adds coverage.
          </p>
        </div>
        <CopyButton label="Copy questions" text={copy} disabled={!ranking.length} />
      </header>
      {clientDecisions > 0 && (
        <p key={`${clientDecisions}:${ranking.length}`} className="question-scope-update" role="status">
          {ranking.length} remaining {ranking.length === 1 ? 'question' : 'questions'} after {clientDecisions}{' '}
          client-confirmed {clientDecisions === 1 ? 'decision' : 'decisions'}.
        </p>
      )}
      {clientDecisions > 0 && <a className="question-records-link" href="#scope-twin">Review or revise recorded client decisions</a>}

      {decisions.length > 0 && (
        <details className="decision-weights">
          <summary>Adjust decision importance</summary>
          <div className="weight-grid">
            {decisions.map((decision) => {
              const weight = decisionWeight(decision.weight, Object.hasOwn(weights, decision.id) ? weights[decision.id] : undefined)
              const choices = Array.from(new Set([decision.weight, ...Array.from({ length: MAX_DECISION_WEIGHT }, (_, i) => i + 1)])).sort((a, b) => a - b)
              return (
                <label key={decision.id} className="weight-row">
                  <span>{decision.description}</span>
                  <select value={weight} onChange={(event) => {
                    const value = Number(event.target.value)
                    onWeight(decision.id, value === decision.weight ? null : value)
                  }}>
                    {choices.map((value) => <option key={value} value={value}>{value}{value === decision.weight ? ' (default)' : ''}</option>)}
                  </select>
                </label>
              )
            })}
          </div>
          <p className="muted weight-note">Changes rerank locally. No new request is sent to Gemini.</p>
        </details>
      )}

      {ranking.length ? (
        <>
          <ol className="questions-list">{ranking.slice(0, QUESTION_BUDGET).map(renderQuestion)}</ol>
          {ranking.length > QUESTION_BUDGET && (
            <details className="decision-weights">
              <summary>Show remaining questions</summary>
              <ol className="questions-list" start={QUESTION_BUDGET + 1}>
                {ranking.slice(QUESTION_BUDGET).map((item, index) => renderQuestion(item, index + QUESTION_BUDGET))}
              </ol>
            </details>
          )}
        </>
      ) : (
        <div className="empty-state">
          <h3>No clarification questions.</h3>
          <p>Every open decision is covered by a recorded answer, or the request is already specified.</p>
        </div>
      )}
    </section>
  )
}
