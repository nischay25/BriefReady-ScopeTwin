import type { Brief } from './brief.generated'
import { validatedRelationships } from './relationships'
import { selectedOption, type RecordedDecision } from './scope'
import type { Comparison, TwinOption } from './scope.generated'

const normalize = (text: string) => text.trim().toLowerCase().replace(/\s+/g, ' ')

export interface ScopeConflict {
  key: string
  message: string
}

interface DecisionOption {
  comparison: Comparison
  option: TwinOption
}

export function scopeConflicts(brief: Brief, records: RecordedDecision[], candidate?: DecisionOption): ScopeConflict[] {
  const accepted = records.flatMap((record) => {
    const option = selectedOption(record)
    return option && record.comparison.decision_id !== candidate?.comparison.decision_id
      ? [{ comparison: record.comparison, option }] : []
  })
  const relationships = validatedRelationships(brief).filter((link) => link.type === 'contradicts')
  const decisions = new Map(brief.decisions.map((decision) => [decision.id, decision.requirement_ids]))
  function check(left: DecisionOption, right: DecisionOption): ScopeConflict[] {
    const a = new Set(decisions.get(left.comparison.decision_id))
    const b = new Set(decisions.get(right.comparison.decision_id))
    const prefix = JSON.stringify([left.comparison.decision_id, right.comparison.decision_id])
    const names = `“${left.option.title}” and “${right.option.title}”`
    const overlap = [...a].some((id) => b.has(id))
    const linkedConflict = relationships.some((link) =>
      (a.has(link.source_requirement_id) && b.has(link.target_requirement_id)) ||
      (b.has(link.source_requirement_id) && a.has(link.target_requirement_id)))
    const warnings: ScopeConflict[] = []
    if (overlap || linkedConflict) warnings.push({
      key: prefix + ':requirements',
      message: overlap ? `${names} address overlapping requirements.` : `${names} address requirements already flagged as conflicting.`,
    })
    const components = new Map<string, Set<string>>()
    for (const item of left.option.technical_components) {
      const key = normalize(item.name)
      const responsibilities = components.get(key) ?? new Set<string>()
      responsibilities.add(normalize(item.responsibility))
      components.set(key, responsibilities)
    }
    const differing = new Map<string, string>()
    for (const item of right.option.technical_components) {
      const key = normalize(item.name)
      const previous = components.get(key)
      if (key && previous && !previous.has(normalize(item.responsibility))) differing.set(key, item.name)
    }
    if (differing.size) warnings.push({
      key: prefix + ':components',
      message: `${names} describe different responsibilities for ${[...differing.values()].join(', ')}.`,
    })
    return warnings
  }
  return candidate ? accepted.flatMap((record) => check(record, candidate))
    : accepted.flatMap((record, index) => accepted.slice(index + 1).flatMap((other) => check(record, other)))
}
