import { isRecord, postProjectJson } from './api'
import type { Brief } from './brief.generated'
import type { Comparison, ScopeTwinResult } from './scope.generated'

export const choices = {
  A: 'A matches the client’s intention',
  B: 'B matches the client’s intention',
  neither: 'Neither interpretation is correct',
  clarify: 'Further clarification is required',
} as const
export type Choice = keyof typeof choices

export interface Clarification {
  choice: Exclude<Choice, 'clarify'>
  note: string
  recordedAt: string
}

export interface RecordedDecision extends Clarification {
  comparison: Comparison
  optionId?: string
  approvedDeliverables: string[]
}

export interface ScopeState {
  result: ScopeTwinResult
  choice?: Choice
  clarification?: Clarification
  records?: RecordedDecision[]
  attemptedFollowUps?: string[]
  nextResult?: ScopeTwinResult
}

export function optionId(comparison: Comparison, choice: 'A' | 'B') {
  return comparison.options[choice === 'A' ? 0 : 1].id || `${comparison.decision_id}:${choice}`
}

export function selectedOption(record: RecordedDecision) {
  return record.choice === 'neither' ? undefined : record.comparison.options[record.choice === 'A' ? 0 : 1]
}

export function recordedDecisions(scope?: ScopeState): RecordedDecision[] {
  if (scope?.records) return scope.records
  const comparison = scope?.result.comparison
  const record = scope?.clarification
  if (!comparison || !record?.note.trim()) return []
  return [{
    ...record, comparison, approvedDeliverables: [],
    optionId: record.choice === 'neither' ? undefined : optionId(comparison, record.choice),
  }]
}

export function replaceDecision(scope: ScopeState, id: string, record?: RecordedDecision): ScopeState {
  const records = recordedDecisions(scope).filter((entry) => entry.comparison.decision_id !== id)
  if (record) records.push(record)
  const next = { ...scope, records, clarification: undefined, nextResult: undefined }
  return next
}

function labels(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string')
}

export function isScopeResult(value: unknown, brief: Brief): value is ScopeTwinResult {
  if (!isRecord(value)) return false
  if (value.status !== 'ready') {
    return (value.status === 'no_meaningful_ambiguity' || value.status === 'insufficient_information') &&
      value.comparison === null
  }
  const pair = value.comparison
  if (!isRecord(pair) || !isRecord(pair.evidence) || typeof pair.evidence.quote !== 'string') return false
  const quote = pair.evidence.quote
  return !!quote && brief.original_request.includes(quote) &&
    brief.requirements.some((item) => item.id === pair.evidence_requirement_id && item.evidence.some((e) => e.quote === quote)) &&
    brief.decisions.some((item) => item.id === pair.decision_id &&
      item.requirement_ids.some((id) => id === pair.requirement_id)) &&
    typeof pair.uncertainty === 'string' && typeof pair.functional_difference === 'string' &&
    typeof pair.question === 'string' &&
    Array.isArray(pair.options) && pair.options.length === 2 && pair.options.every((option: unknown) =>
      isRecord(option) && (option.id == null || typeof option.id === 'string') &&
      typeof option.title === 'string' && labels(option.workflow) &&
      labels(option.hypothetical_features) && labels(option.hypothetical_deliverables) &&
      Array.isArray(option.technical_components) && option.technical_components.every((item: unknown) =>
        isRecord(item) && typeof item.name === 'string' && typeof item.responsibility === 'string') &&
      Array.isArray(option.preview) && option.preview.every((item: unknown) =>
        isRecord(item) && typeof item.kind === 'string' && typeof item.title === 'string' && labels(item.items)))
}

export function restoreScope(value: unknown, brief: Brief): ScopeState | undefined {
  if (!isRecord(value)) return undefined
  const active = isScopeResult(value.result, brief) ? value.result : undefined
  const choice = typeof value.choice === 'string' && Object.hasOwn(choices, value.choice)
    ? value.choice as Choice : undefined
  const legacy = restoreClarification(value.clarification)
  const records = new Map<string, RecordedDecision>()
  if (Array.isArray(value.records)) {
    for (const raw of value.records.slice(0, brief.decisions.length)) {
      if (!isRecord(raw)) continue
      const envelope = { status: 'ready', comparison: raw.comparison }
      const record = restoreClarification(raw)
      if (!record || !isScopeResult(envelope, brief) || !envelope.comparison) continue
      const comparison = envelope.comparison
      const id = record.choice === 'neither' ? undefined : optionId(comparison, record.choice)
      if (raw.optionId !== id) continue
      const allowed: string[] = record.choice === 'neither' ? [] : comparison.options[record.choice === 'A' ? 0 : 1].hypothetical_deliverables
      const approvedDeliverables = labels(raw.approvedDeliverables)
        ? [...new Set(raw.approvedDeliverables.filter((item) => allowed.includes(item)))] : []
      records.set(comparison.decision_id, { ...record, comparison, optionId: id, approvedDeliverables })
    }
  }
  const attemptedFollowUps = labels(value.attemptedFollowUps)
    ? [...new Set(value.attemptedFollowUps.filter((id) => brief.decisions.some((item) => item.id === id)))]
    : undefined
  const restored = Array.isArray(value.records) ? [...records.values()]
    : active ? recordedDecisions({ result: active, clarification: legacy }) : []
  const result: ScopeTwinResult | undefined = active ?? (restored[0]
    ? { status: 'ready', comparison: restored[0].comparison } : undefined)
  if (!result) return undefined
  const resolved = new Set(restored.filter((item) => item.choice !== 'neither').map((item) => item.comparison.decision_id))
  const nextResult = isScopeResult(value.nextResult, brief) && value.nextResult.comparison &&
    !resolved.has(value.nextResult.comparison.decision_id) ? value.nextResult : undefined
  return {
    result, choice, records: restored, attemptedFollowUps, nextResult,
  }
}

function restoreClarification(record: unknown): Clarification | undefined {
  return isRecord(record) &&
    (record.choice === 'A' || record.choice === 'B' || record.choice === 'neither') &&
    typeof record.note === 'string' && record.note.trim() && record.note.length <= 1000 &&
    typeof record.recordedAt === 'string' && Number.isFinite(Date.parse(record.recordedAt))
    ? { choice: record.choice, note: record.note, recordedAt: record.recordedAt } : undefined
}

export async function requestScope(brief: Brief, signal: AbortSignal, followUp?: {
  excluded_decision_ids: string[]
  preferred_decision_id: string
}): Promise<ScopeTwinResult> {
  const { original_request, decisions, requirements, analysis_token, output_language } = brief
  const result = await postProjectJson('/api/scope-twin', {
    original_request, decisions, requirements, analysis_token,
    ...(output_language && output_language !== 'en' ? { output_language } : {}), ...followUp,
  }, signal)
  if (!isScopeResult(result, brief)) throw new Error('ScopeTwin returned an unexpected response.')
  if (followUp && result.comparison && result.comparison.decision_id !== followUp.preferred_decision_id) {
    throw new Error('ScopeTwin returned a comparison for a different decision.')
  }
  return result
}
