import { isBrief, isRecord } from './api'
import type { Brief } from './brief.generated'
import { restoreScope, type ScopeState } from './scope'
import { MAX_DECISION_WEIGHT, rankQuestions, type DecisionWeights } from './questions'

export const SESSION_KEY = 'briefready:workspace:v1'
export const REQUEST_LIMIT = 12_000

export const exampleRequest = `Build a mobile-friendly registration site for our community art fair. Visitors should be able to submit a name and email address, and our team needs a downloadable CSV of registrations. The site must be ready by March 15. We'll provide the event copy and logo.

The form should be quick and easy. We'd also like some kind of confirmation for people who register, but we're unsure whether that should be on the page or by email.`

export interface Workspace {
  request: string
  analysis: Brief | null
  draft: string
  checkedIds: string[]
  scope?: ScopeState
  decisionWeights?: DecisionWeights
  syncedSection?: string
}

export function emptyWorkspace(): Workspace {
  return { request: '', analysis: null, draft: '', checkedIds: [] }
}

export function loadWorkspace(): Workspace {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : null
    if (!isRecord(parsed) || typeof parsed.request !== 'string') return emptyWorkspace()
    const analysis = isBrief(parsed.analysis) ? parsed.analysis : null
    return {
      request: parsed.request,
      analysis,
      scope: analysis ? restoreScope(parsed.scope, analysis) : undefined,
      decisionWeights: analysis && isRecord(parsed.decisionWeights) ? Object.fromEntries(
        Object.entries(parsed.decisionWeights).filter(([id, value]) =>
          analysis.decisions.some((decision) => decision.id === id) &&
          typeof value === 'number' && Number.isFinite(value) && value >= 1 && value <= MAX_DECISION_WEIGHT
        )
      ) as DecisionWeights : undefined,
      draft: analysis && typeof parsed.draft === 'string' ? parsed.draft : '',
      syncedSection: analysis && typeof parsed.syncedSection === 'string' ? parsed.syncedSection : undefined,
      checkedIds: analysis && Array.isArray(parsed.checkedIds)
        ? parsed.checkedIds.filter((id): id is string => typeof id === 'string')
        : [],
    }
  } catch {
    return emptyWorkspace()
  }
}

export function storeWorkspace(workspace: Workspace) {
  if (workspace.request || workspace.analysis) {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(workspace))
  } else {
    sessionStorage.removeItem(SESSION_KEY)
  }
}

export function confirmedDeliverables(brief: Brief) {
  const confirmed = new Set(brief.requirements.filter((item) => item.status === 'Confirmed').map((item) => item.id))
  return brief.deliverables.filter((item) =>
    item.requirement_ids.length > 0 && item.requirement_ids.every((id) => confirmed.has(id))
  )
}

export function generateDraft(brief: Brief): string {
  const confirmed = brief.requirements.filter((item) => item.status === 'Confirmed')
  const list = (items: string[], fallback: string) => items.length ? items.join('\n') : fallback

  return [
    '# Project brief',
    '## Confirmed requirements\n' + list(confirmed.map((item) => [
      `- ${item.description}`,
      ...item.evidence.map(({ quote }) => `  Source: “${quote}”`),
    ].join('\n')), 'No confirmed requirements.'),
    '## Confirmed deliverables\n' + list(
      confirmedDeliverables(brief).map((item) => `- ${item.description}`), 'No confirmed deliverables.',
    ),
    '## Open decisions\n' + list(
      brief.decisions.map((decision) => `- ${decision.description} • ${decision.resolution || 'To be confirmed.'}`),
      'No open decisions.',
    ),
    '## Clarification questions\n' + list(
      brief.questions.map((question, index) => `${index + 1}. ${question.prompt}`), 'No clarification questions.',
    ),
  ].join('\n\n')
}

export function clarificationSnapshot(brief: Brief, weights?: DecisionWeights, scope?: ScopeState): string {
  const { ranking } = rankQuestions(brief, weights, scope, brief.decisions.length)
  const pair = scope?.result.comparison
  const record = scope?.clarification
  const parts = ['## Latest clarification and prioritized questions']
  if (pair && record) {
    const answer = record.choice === 'neither'
      ? 'Neither interpretation was accepted. Decision remains open.'
      : `Client selected interpretation ${record.choice}. Hypothetical features remain separate from confirmed requirements.`
    parts.push([
      answer,
      `Client clarification or reference: ${record.note}`,
      `Recorded: ${record.recordedAt}`,
      `Decision: ${pair.decision_id}`,
      `Original source: “${pair.evidence.quote}”`,
    ].join('\n'))
  }
  parts.push(ranking.length
    ? ranking.map(({ prompt }, index) => `${index + 1}. ${prompt}`).join('\n')
    : 'No open clarification questions.')
  return parts.join('\n\n')
}

export function synchronizeBrief(workspace: Workspace, snapshot: string): Workspace {
  if (workspace.syncedSection === snapshot && workspace.draft.endsWith(snapshot)) return workspace
  const prior = workspace.syncedSection
  const suffix = prior ? `\n\n${prior}` : ''
  const body = prior && workspace.draft === prior ? ''
    : suffix && workspace.draft.endsWith(suffix) ? workspace.draft.slice(0, -suffix.length)
      : workspace.draft
  return { ...workspace, draft: body ? `${body}\n\n${snapshot}` : snapshot, syncedSection: snapshot }
}
