import type { Requirement } from './brief.generated'
import { effectiveScope } from './effective-scope'
import { compareTechnicalInventories, impactCategories } from './impact'
import { validatedRelationships } from './relationships'
import { normalizeScopeText as normalize, type ScopeVersion } from './scope-versions'

export const requirementChangeTypes = ['Added', 'Removed', 'Modified', 'Unchanged', 'Uncertain match'] as const
type ChangeType = typeof requirementChangeTypes[number]
export type ManualPair = readonly [baselineId: string, revisedId: string]

interface Change {
  type: ChangeType
  before?: Requirement
  after?: Requirement
  candidates?: Requirement[]
  reasons: string[]
}

const quotes = (r: Requirement) => [...new Set(r.evidence.map((item) => normalize(item.quote)))].sort()

function possibleMatch(a: Requirement, b: Requirement) {
  if ((a.kind ?? null) !== (b.kind ?? null)) return false
  if (quotes(a).some((quote) => quotes(b).includes(quote))) return true
  if (a.review_candidate || b.review_candidate) {
    return normalize(a.description) === normalize(b.description) &&
      normalize(a.review_candidate ?? '') === normalize(b.review_candidate ?? '')
  }
  const text = normalize(a.description)
  return text === normalize(b.description) && !/^confirm the .+ details$/.test(text)
}

export function compareRequirements(before: Requirement[], after: Requirement[], manual: ManualPair[] = [], crossLanguage = false) {
  const changes: Change[] = []
  const left = new Map(before.map((r) => [r.id, r]))
  const right = new Map(after.map((r) => [r.id, r]))
  function pair(a: Requirement, b: Requirement, reviewed = false) {
    left.delete(a.id)
    right.delete(b.id)
    const reasons: string[] = []
    if (crossLanguage && !reviewed && (normalize(a.description) !== normalize(b.description) ||
        normalize(a.review_candidate ?? '') !== normalize(b.review_candidate ?? ''))) {
      changes.push({ type: 'Uncertain match', before: a, candidates: [b],
        reasons: ['The analysis languages differ. Check whether the wording describes the same work.'] })
      return
    }
    if (normalize(a.description) !== normalize(b.description)) reasons.push('Requirement wording changed.')
    if (a.status !== b.status) reasons.push(`Review status changed from ${a.status} to ${b.status}.`)
    if ((a.kind ?? null) !== (b.kind ?? null)) reasons.push('Requirement type changed.')
    if (JSON.stringify(quotes(a)) !== JSON.stringify(quotes(b))) reasons.push('Source evidence changed.')
    if ((a.review_reason ?? null) !== (b.review_reason ?? null) ||
        normalize(a.review_candidate ?? '') !== normalize(b.review_candidate ?? '')) reasons.push('Review notes changed.')
    changes.push({ type: reasons.length ? 'Modified' : 'Unchanged', before: a, after: b, reasons })
  }
  for (const [id, a] of left) {
    const b = right.get(id)
    if (b) pair(a, b)
  }
  for (const [aId, bId] of manual) {
    const a = left.get(aId)
    const b = right.get(bId)
    if (a && b && possibleMatch(a, b)) pair(a, b, true)
  }
  function possibilities() {
    return [...left.values()].map((a) => ({ a, candidates: [...right.values()].filter((b) => possibleMatch(a, b)) }))
  }
  function choiceCounts(candidateRows: ReturnType<typeof possibilities>) {
    const counts = new Map<string, number>()
    for (const { candidates } of candidateRows) {
      for (const candidate of candidates) counts.set(candidate.id, (counts.get(candidate.id) ?? 0) + 1)
    }
    return counts
  }
  const candidates = possibilities()
  const counts = choiceCounts(candidates)
  for (const { a, candidates: matches } of candidates) {
    if (matches.length === 1 && counts.get(matches[0].id) === 1) pair(a, matches[0])
  }
  const uncertainRight = new Set<string>()
  for (const { a, candidates: matches } of possibilities()) {
    matches.forEach((b) => uncertainRight.add(b.id))
    changes.push(matches.length || crossLanguage
      ? { type: 'Uncertain match', before: a, candidates: matches, reasons: [matches.length
        ? 'More than one pairing is supported by the wording or evidence.'
        : 'No reliable match could be verified across analysis languages.'] }
      : { type: 'Removed', before: a, reasons: ['No reliable counterpart was found in the revised version.'] })
  }
  for (const b of right.values()) {
    if (!uncertainRight.has(b.id)) changes.push(crossLanguage
      ? { type: 'Uncertain match', after: b, reasons: ['No reliable match could be verified across analysis languages.'] }
      : { type: 'Added', after: b, reasons: ['No reliable counterpart was found in the baseline.'] })
  }
  return changes.sort((a, b) => requirementChangeTypes.indexOf(a.type) - requirementChangeTypes.indexOf(b.type))
}

export function compareScopeVersions(baseline: ScopeVersion, revised: ScopeVersion, manual?: ManualPair[]) {
  const crossLanguage = (baseline.brief.output_language ?? 'en') !== (revised.brief.output_language ?? 'en')
  const changes = compareRequirements(baseline.brief.requirements, revised.brief.requirements, manual, crossLanguage)
  const left = effectiveScope(baseline.brief, baseline.scope)
  const right = effectiveScope(revised.brief, revised.scope)
  const oldComponents = left.accepted.flatMap(({ option }) => option.technical_components)
  const newComponents = right.accepted.flatMap(({ option }) => option.technical_components)
  const technical = !crossLanguage && oldComponents.length && newComponents.length
    ? compareTechnicalInventories(oldComponents, newComponents) : undefined
  const aligned = new Map(changes.flatMap(({ before, after }) => before && after ? [[before.id, after.id] as const] : []))
  const alignedIds = (scope: typeof left, translate: boolean) => {
    const ids = scope.accepted.map(({ record }) => record.comparison.requirement_id)
    return ids.map((id) => translate ? aligned.get(id) ?? null : id).sort()
  }
  const scoreAvailable = !!technical &&
    JSON.stringify(alignedIds(left, true)) === JSON.stringify(alignedIds(right, false)) &&
    [...left.accepted, ...right.accepted].every(({ option }) => option.technical_components.length > 0) &&
    [...oldComponents, ...newComponents].every((c) => c.name.trim() && c.responsibility.trim() &&
      !!c.category && Object.hasOwn(impactCategories, c.category))
  const deliverables = (scope: typeof left) => [
    ...scope.source.map((item) => ({ name: item.description, status: 'Source verified' })),
    ...scope.approved.map((item) => ({ name: item.description, status: 'Client approved' })),
  ]
  const oldDeliverables = new Map(deliverables(left).map((item) => [normalize(item.name), item]))
  const newDeliverables = new Map(deliverables(right).map((item) => [normalize(item.name), item]))
  const addedDeliverables = [...newDeliverables].filter(([name]) => !oldDeliverables.has(name)).map(([, item]) => item)
  const removedDeliverables = [...oldDeliverables].filter(([name]) => !newDeliverables.has(name)).map(([, item]) => item)
  const pending = right.pending.filter((name) => !left.pending.some((old) => normalize(old) === normalize(name)) &&
    !oldDeliverables.has(normalize(name)))
  const changedIds = new Set(changes.filter((item) => item.type !== 'Unchanged').flatMap(({ after, candidates }) =>
    [...(after ? [after.id] : []), ...(candidates ?? []).map((item) => item.id)]))
  const oldChangedIds = new Set(changes.filter((item) => item.type !== 'Unchanged').flatMap(({ before }) => before ? [before.id] : []))
  const relevantLinks = (version: ScopeVersion, ids: Set<string>) => {
    const req = new Map(version.brief.requirements.map((item) => [item.id, item.description]))
    return validatedRelationships(version.brief).filter((r) => r.type !== 'contradicts' &&
      (ids.has(r.source_requirement_id) || ids.has(r.target_requirement_id))).map((link) => ({
        link, source: req.get(link.source_requirement_id), target: req.get(link.target_requirement_id),
      }))
  }
  const dependencies = [...relevantLinks(baseline, oldChangedIds).map((item) => ({ ...item, version: 'Baseline' })),
    ...relevantLinks(revised, changedIds).map((item) => ({ ...item, version: 'Revised' }))]
  const linksByKey = (version: ScopeVersion, translate: boolean) => {
    const requirements = new Map(version.brief.requirements.map(({ id, description }) => [id, description]))
    return new Map(validatedRelationships(version.brief).map((link) => {
      const ids = [link.source_requirement_id, link.target_requirement_id]
      const keys = ids.map((id) => translate ? ['revised', aligned.get(id)] : ['revised', id])
      if (translate) ids.forEach((id, index) => { if (!aligned.has(id)) keys[index] = ['baseline', id] })
      if (link.type === 'contradicts') keys.sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)))
      const key = JSON.stringify([link.type, link.certainty, keys])
      return [key, { link, source: requirements.get(ids[0]), target: requirements.get(ids[1]) }] as const
    }))
  }
  const baselineLinks = linksByKey(baseline, true)
  const revisedLinks = linksByKey(revised, false)
  const relationshipChanges = [
    ...[...revisedLinks].filter(([key]) => !baselineLinks.has(key)).map(([key, item]) => ({ ...item, key, change: 'Added' })),
    ...[...baselineLinks].filter(([key]) => !revisedLinks.has(key)).map(([key, item]) => ({ ...item, key, change: 'Removed' })),
  ]
  return { changes, technical, scoreAvailable, crossLanguage,
    addedDeliverables: crossLanguage ? [] : addedDeliverables, removedDeliverables: crossLanguage ? [] : removedDeliverables,
    pending: crossLanguage ? [] : pending, dependencies, relationshipChanges: crossLanguage ? [] : relationshipChanges,
    availableComponents: { baseline: oldComponents.length, revised: newComponents.length } }
}
