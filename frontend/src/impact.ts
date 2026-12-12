import type { Comparison, TechnicalComponent } from './scope.generated'

export const impactCategories = {
  frontend: { label: 'Frontend', weight: 2 },
  backend: { label: 'Backend', weight: 3 },
  storage: { label: 'Database & storage', weight: 3 },
  integration: { label: 'Integrations', weight: 4 },
  deliverable: { label: 'Deliverables', weight: 1 },
  testing: { label: 'Testing', weight: 2 },
  responsibility: { label: 'Responsibilities', weight: 1 },
  unspecified: { label: 'Uncategorized components', weight: 1 },
} as const

export type ImpactCategory = keyof typeof impactCategories

function validCategory(category: TechnicalComponent['category']): ImpactCategory {
  return category && Object.hasOwn(impactCategories, category) ? category : 'unspecified'
}

const normalize = (name: string) => name.trim().toLowerCase().replace(/\s+/g, ' ')

interface ComponentEntry {
  name: string
  responsibilities: string[]
  points: number
}

export interface ImpactRow {
  id: string
  decisionId: string
  interpretationIds: readonly [string, string]
  category: ImpactCategory
  change: 'common' | 'added' | 'removed'
  left?: ComponentEntry
  right?: ComponentEntry
}

export interface ScoreDriver {
  name: string
  category: ImpactCategory
  side: 'A' | 'B'
  points: number
}

/** Components whose weight actually moves the total, largest first. */
export function scoreDrivers(impacts: ImpactRow[]): ScoreDriver[] {
  return impacts.flatMap((item) => {
    const left = item.left?.points ?? 0
    const right = item.right?.points ?? 0
    if (left === right) return []
    const side: ScoreDriver['side'] = right > left ? 'B' : 'A'
    const entry = side === 'B' ? item.right : item.left
    return entry ? [{ name: entry.name, category: item.category, side, points: Math.abs(right - left) }] : []
  }).sort((a, b) => b.points - a.points || a.name.localeCompare(b.name))
}

function componentIndex(option: {
  technical_components: readonly TechnicalComponent[]
  hypothetical_features: readonly string[]
  hypothetical_deliverables: readonly string[]
}, category: ImpactCategory) {
  const entries = new Map<string, ComponentEntry>()
  const add = (name: string, responsibility: string, points: number) => {
    const key = normalize(name)
    if (!key) return
    const entry = entries.get(key) ?? { name: name.trim(), responsibilities: [], points: 0 }
    if (responsibility && !entry.responsibilities.some((item) => normalize(item) === normalize(responsibility))) {
      entry.responsibilities.push(responsibility)
    }
    entry.points = Math.max(entry.points, points)
    entries.set(key, entry)
  }
  for (const component of option.technical_components) {
    if (validCategory(component.category) === category) {
      add(component.name, component.responsibility, impactCategories[category].weight)
    }
  }
  // Display existing feature and deliverable descriptions without scoring them twice.
  const scopeItems = category === 'frontend' ? option.hypothetical_features
    : category === 'deliverable' ? option.hypothetical_deliverables : []
  scopeItems.forEach((item) => add(item, '', 0))
  return entries
}

export function compareTechnicalInventories(baseline: TechnicalComponent[], revised: TechnicalComponent[]) {
  let baselinePoints = 0
  let revisedPoints = 0
  const rows = (Object.keys(impactCategories) as ImpactCategory[]).flatMap((category) => {
    const left = componentIndex({ technical_components: baseline, hypothetical_features: [], hypothetical_deliverables: [] }, category)
    const right = componentIndex({ technical_components: revised, hypothetical_features: [], hypothetical_deliverables: [] }, category)
    const keys = [...new Set([...left.keys(), ...right.keys()])].sort()
    const responsibilities = (entry: ComponentEntry) => entry.responsibilities.map(normalize).sort().join('\n')
    return keys.flatMap((key) => {
      const before = left.get(key)
      const after = right.get(key)
      baselinePoints += before?.points ?? 0
      revisedPoints += after?.points ?? 0
      if (before && after && responsibilities(before) === responsibilities(after)) return []
      return [{ key: `${category}:${key}`, category, before, after,
        change: !before ? 'Added' as const : !after ? 'Removed' as const : 'Changed responsibilities' as const }]
    })
  })
  return { rows, baselinePoints, revisedPoints }
}

export function compareImpacts(pair: Comparison) {
  const [optionA, optionB] = pair.options
  const interpretationIds = [optionA.id || `${pair.decision_id}:A`, optionB.id || `${pair.decision_id}:B`] as const
  const impacts: ImpactRow[] = (Object.keys(impactCategories) as ImpactCategory[]).flatMap((category) => {
    const a = componentIndex(optionA, category)
    const b = componentIndex(optionB, category)
    // Each map has one entry per normalized key. Their union yields common and side-only entries.
    const keys = new Set([...a.keys(), ...b.keys()])
    return [...keys].sort().map((key) => {
      const left = a.get(key)
      const right = b.get(key)
      const change: 'common' | 'added' | 'removed' = left && right ? 'common' : right ? 'added' : 'removed'
      return {
        id: JSON.stringify([pair.decision_id, ...interpretationIds, category, key]),
        decisionId: pair.decision_id, interpretationIds, category, change, left, right,
      }
    })
  })
  const totals = impacts.reduce((totals, item) => ({
    a: totals.a + (item.left?.points ?? 0),
    b: totals.b + (item.right?.points ?? 0),
  }), { a: 0, b: 0 })
  return { impacts, totals, delta: totals.b - totals.a, interpretationIds }
}
