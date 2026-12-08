import { isRecord, postProjectJson } from './api'
import type { Brief } from './brief.generated'
import type { ScopeTwinResult } from './scope.generated'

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

export interface ScopeState {
  result: ScopeTwinResult
  choice?: Choice
  clarification?: Clarification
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
  if (!isRecord(value) || !isScopeResult(value.result, brief)) return undefined
  const choice = typeof value.choice === 'string' && Object.hasOwn(choices, value.choice)
    ? value.choice as Choice : undefined
  const recorded = value.clarification
  const clarification = isRecord(recorded) &&
    (recorded.choice === 'A' || recorded.choice === 'B' || recorded.choice === 'neither') &&
    typeof recorded.note === 'string' && typeof recorded.recordedAt === 'string'
    ? { choice: recorded.choice, note: recorded.note, recordedAt: recorded.recordedAt } as Clarification
    : undefined
  return { result: value.result, choice, clarification }
}

export async function requestScope(brief: Brief, signal: AbortSignal): Promise<ScopeTwinResult> {
  const { original_request, decisions, requirements, analysis_token } = brief
  const result = await postProjectJson('/api/scope-twin', { original_request, decisions, requirements, analysis_token }, signal)
  if (!isScopeResult(result, brief)) throw new Error('ScopeTwin returned an unexpected response.')
  return result
}
