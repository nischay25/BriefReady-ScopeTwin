import { isBrief, isRecord } from './api'
import type { Brief } from './brief.generated'
import { effectiveScope } from './effective-scope'
import { validatedRelationships } from './relationships'
import { recordedDecisions, restoreScope, type ScopeState } from './scope'

export const MAX_SCOPE_VERSIONS = 8
const MAX_HISTORY_LENGTH = 600_000

export interface ScopeVersion {
  readonly number: number
  readonly savedAt: string
  readonly brief: Brief
  readonly scope?: ScopeState
}

export const normalizeScopeText = (value: string) => value.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase()

function sorted(items: string[]) {
  return [...new Set(items)].sort()
}

function snapshot(brief: Brief, scope?: ScopeState): Pick<ScopeVersion, 'brief' | 'scope'> {
  const records = recordedDecisions(scope)
  const copy: Brief = {
    original_request: brief.original_request, output_language: brief.output_language, requirements: brief.requirements, deliverables: brief.deliverables,
    decisions: brief.decisions, relationships: validatedRelationships(brief), questions: [], interpretations: [],
  }
  return structuredClone({
    brief: copy,
    scope: records.length ? { result: { status: 'ready', comparison: records[0].comparison }, records } : undefined,
  })
}

function fingerprint({ brief, scope }: Pick<ScopeVersion, 'brief' | 'scope'>) {
  const { source, approved, pending, records } = effectiveScope(brief, scope)
  const reqKey = (id: string) => brief.requirements.find((item) => item.id === id)?.description ?? id
  return JSON.stringify([
    sorted(brief.requirements.map((r) => JSON.stringify([
      r.description, r.status, r.kind, r.review_reason, r.review_candidate, sorted(r.evidence.map((e) => e.quote)),
    ]))),
    sorted(brief.decisions.map((d) => JSON.stringify([d.description, d.resolution, sorted(d.requirement_ids.map(reqKey))]))),
    sorted([...source, ...approved].map((d) => d.description)), sorted(pending),
    sorted(validatedRelationships(brief).map((r) => JSON.stringify([
      r.type, r.certainty, reqKey(r.source_requirement_id), reqKey(r.target_requirement_id),
      r.source_evidence.quote, r.target_evidence?.quote,
    ]))),
    sorted(records.map((record) => {
      const choice = record.choice === 'neither' ? null : record.comparison.options[record.choice === 'A' ? 0 : 1]
      return JSON.stringify([record.comparison.evidence.quote, record.note, choice?.title, choice?.workflow,
        sorted(record.approvedDeliverables), sorted((choice?.technical_components ?? []).map((c) =>
          JSON.stringify([c.category, c.name, c.responsibility])))])
    })),
  ])
}

export function saveScopeVersion(versions: readonly ScopeVersion[], brief: Brief, scope?: ScopeState,
  savedAt = new Date().toISOString()) {
  const data = snapshot(brief, scope)
  const effective = effectiveScope(data.brief, data.scope)
  if (!versions.length && !data.brief.requirements.some((r) => r.status === 'Confirmed') && !effective.accepted.length) {
    return { versions, message: 'A baseline needs at least one confirmed requirement or client-confirmed decision.' }
  }
  const existing = versions.find((version) => fingerprint(version) === fingerprint(data))
  if (existing) return { versions, message: `This scope is already saved as version ${existing.number}.`, version: existing.number }
  const number = (versions.at(-1)?.number ?? 0) + 1
  const next = { ...data, number, savedAt }
  const retained = [...versions, next]
  while (retained.length > 2 && (retained.length > MAX_SCOPE_VERSIONS || JSON.stringify(retained).length > MAX_HISTORY_LENGTH)) {
    retained.splice(1, 1)
  }
  if (JSON.stringify(retained).length > MAX_HISTORY_LENGTH) {
    return { versions, message: 'This snapshot exceeds the history storage budget. Existing saved versions were kept.' }
  }
  return { versions: retained, message: `Saved version ${number}${number === 1 ? ' as the original baseline' : ''}.`, version: number }
}

function safeBrief(value: unknown): value is Brief {
  if (!isBrief(value) || value.original_request.length > 24_000 || value.requirements.length > 40 ||
      value.decisions.length > 64 || value.deliverables.length > 40) return false
  const ids = new Set(value.requirements.map((item) => item.id))
  return ids.size === value.requirements.length && value.requirements.every((item) =>
    (item.status !== 'Confirmed' || item.evidence.length > 0) &&
    item.evidence.every(({ quote }) => quote.trim() && value.original_request.includes(quote))) &&
    value.decisions.every((item) => item.requirement_ids.every((id) => ids.has(id))) &&
    value.deliverables.every((item) => item.requirement_ids.every((id) => ids.has(id)))
}

export function restoreScopeVersions(value: unknown): ScopeVersion[] {
  if (!Array.isArray(value) || value.length > MAX_SCOPE_VERSIONS || JSON.stringify(value).length > MAX_HISTORY_LENGTH) return []
  const restored: ScopeVersion[] = []
  for (const [index, entry] of value.entries()) {
    if (!isRecord(entry) || typeof entry.number !== 'number' || !Number.isSafeInteger(entry.number) ||
        entry.number <= (restored.at(-1)?.number ?? 0) || (index === 0 && entry.number !== 1) ||
        typeof entry.savedAt !== 'string' || !Number.isFinite(Date.parse(entry.savedAt)) || !safeBrief(entry.brief)) {
      if (index === 0) return []
      continue
    }
    const scope = restoreScope(entry.scope, entry.brief)
    if (entry.scope != null && !scope) {
      if (index === 0) return []
      continue
    }
    restored.push({ number: entry.number, savedAt: entry.savedAt, ...snapshot(entry.brief, scope) })
  }
  return restored
}
