import type { Brief } from './brief.generated'
import { compareImpacts } from './impact'
import { rankQuestions, unresolvedDecisions, type DecisionWeights } from './questions'
import { recordedDecisions, selectedOption, type ScopeState } from './scope'
import { scopeConflicts } from './scope-conflicts'

const keyFor = (name: string) => name.trim().toLowerCase().replace(/\s+/g, ' ')

export function sourceDeliverables(brief: Brief) {
  const confirmed = new Set(brief.requirements.filter((item) => item.status === 'Confirmed').map((item) => item.id))
  return brief.deliverables.filter((item) =>
    item.requirement_ids.length > 0 && item.requirement_ids.every((id) => confirmed.has(id)))
}

export function effectiveScope(brief: Brief, scope?: ScopeState) {
  const records = recordedDecisions(scope)
  const accepted = records.flatMap((record) => {
    const option = selectedOption(record)
    if (!option) return []
    const { totals } = compareImpacts(record.comparison)
    return [{ record, option, points: totals[record.choice === 'A' ? 'a' : 'b'] }]
  })
  const source = sourceDeliverables(brief)
  const seen = new Set(source.map((item) => keyFor(item.description)))
  const approved = new Map<string, { id: string; description: string }>()
  const pending = new Map<string, string>()
  for (const { record, option } of accepted) {
    for (const description of option.hypothetical_deliverables) {
      const key = keyFor(description)
      if (!key || seen.has(key)) continue
      if (record.approvedDeliverables.includes(description)) {
        approved.set(key, { id: `client-deliverable:${key}`, description })
      } else {
        pending.set(key, description)
      }
    }
  }
  return {
    records, accepted, source, approved: [...approved.values()], conflicts: scopeConflicts(brief, records),
    pending: [...pending].filter(([key]) => !approved.has(key)).map(([, name]) => name),
    open: unresolvedDecisions(brief, scope),
  }
}

export function nextScopeDecision(brief: Brief, scope: ScopeState, weights: DecisionWeights) {
  const { ranking } = rankQuestions(brief, weights, scope, brief.decisions.length)
  const requirements = new Map(brief.requirements.map((item) => [item.id, item]))
  const eligible = new Set(unresolvedDecisions(brief, scope).filter((item) =>
    item.requirement_ids.some((id) => {
      const req = requirements.get(id)
      return req?.status === 'Unclear' || (req?.status === 'Missing' && req.review_reason === 'missing' && !req.review_candidate)
    }),
  ).map((item) => item.id))
  return ranking.flatMap((item) => item.newlyCovered).find((id) => eligible.has(id))
}
