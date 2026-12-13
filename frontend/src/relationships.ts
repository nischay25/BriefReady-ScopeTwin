import { isRecord } from './api'
import type { Brief, RequirementRelationship } from './brief.generated'

export function validatedRelationships(brief: Brief): RequirementRelationship[] {
  const candidates: unknown = brief.relationships
  if (!Array.isArray(candidates) || candidates.length > 24) return []
  const requirements = new Map(brief.requirements.map((item) => [item.id, item]))
  const decisions = new Map(brief.decisions.map((item) => [item.id, item]))
  const links = new Map<string, RequirementRelationship>()
  for (const link of candidates) {
    if (!isRecord(link) || typeof link.source_requirement_id !== 'string' ||
        typeof link.target_requirement_id !== 'string' ||
        !['requires', 'contradicts', 'missing_prerequisite'].includes(String(link.type))) continue
    if (link.certainty !== 'supported' && (link.type !== 'contradicts' || link.certainty !== 'potential')) continue
    const source = requirements.get(link.source_requirement_id)
    const target = requirements.get(link.target_requirement_id)
    if (!source || !target || source === target) continue
    const left = link.source_evidence
    const right = link.target_evidence
    if (!isRecord(left) || typeof left.quote !== 'string' || !left.quote.trim() ||
        !brief.original_request.includes(left.quote) || !source.evidence.some((item) => item.quote === left.quote)) continue
    if (link.type === 'missing_prerequisite') {
      if (right != null || target.status !== 'Missing' || target.review_reason !== 'missing' ||
          target.evidence.length || target.review_candidate) continue
    } else if (!isRecord(right) || typeof right.quote !== 'string' || !right.quote.trim() ||
        !brief.original_request.includes(right.quote) || !target.evidence.some((item) => item.quote === right.quote) ||
        (link.type === 'contradicts' && right.quote === left.quote)) continue
    if (link.decision_id != null) {
      const decision = typeof link.decision_id === 'string' ? decisions.get(link.decision_id) : undefined
      if (!decision?.requirement_ids.includes(target.id) ||
          (link.type === 'contradicts' && !decision.requirement_ids.includes(source.id))) continue
    }
    const pair = link.type === 'contradicts' ? [source.id, target.id].sort() : [source.id, target.id]
    const key = JSON.stringify([link.type, ...pair])
    const previous = links.get(key)
    if (!previous || (previous.certainty === 'potential' && link.certainty === 'supported')) {
      links.set(key, link as unknown as RequirementRelationship)
    }
  }
  return [...links.values()]
}

export function dependencyIndex(links: RequirementRelationship[]) {
  const edges = new Map<string, Set<string>>()
  for (const link of links) {
    if (link.type === 'contradicts') continue
    const dependents = edges.get(link.target_requirement_id) ?? new Set<string>()
    dependents.add(link.source_requirement_id)
    edges.set(link.target_requirement_id, dependents)
  }
  const reachable = new Map<string, Set<string>>()
  for (const root of edges.keys()) {
    const seen = new Set<string>()
    const pending = [...(edges.get(root) ?? [])]
    while (pending.length) {
      const current = pending.pop()!
      if (seen.has(current)) continue
      seen.add(current)
      pending.push(...(edges.get(current) ?? []))
    }
    reachable.set(root, seen)
  }
  const cyclic = new Set([...reachable].filter(([id, nodes]) => nodes.has(id)).map(([id]) => id))
  const downstream = (id: string) => [...(reachable.get(id) ?? [])]
    .filter((target) => target !== id && !reachable.get(target)?.has(id))
  return { cyclic, downstream }
}

export function downstreamPaths(links: RequirementRelationship[], start: string) {
  const byPrerequisite = new Map<string, RequirementRelationship[]>()
  for (const link of links) {
    if (link.type === 'contradicts') continue
    const edges = byPrerequisite.get(link.target_requirement_id) ?? []
    edges.push(link)
    byPrerequisite.set(link.target_requirement_id, edges)
  }
  const paths = new Map<string, RequirementRelationship[]>([[start, []]])
  const queue = [start]
  for (const id of queue) {
    for (const link of byPrerequisite.get(id) ?? []) {
      const next = link.source_requirement_id
      if (paths.has(next)) continue
      paths.set(next, [...paths.get(id)!, link])
      queue.push(next)
    }
  }
  paths.delete(start)
  return paths
}
