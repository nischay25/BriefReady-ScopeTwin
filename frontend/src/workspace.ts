import { isBrief, isRecord } from './api'
import type { Brief } from './brief.generated'
import { effectiveScope, sourceDeliverables } from './effective-scope'
import { restoreScope, type ScopeState } from './scope'
import { MAX_DECISION_WEIGHT, rankQuestions, type DecisionWeights } from './questions'
import { restoreScopeVersions, type ScopeVersion } from './scope-versions'
import { translate } from './languages'

export const SESSION_KEY = 'briefready:workspace:v1'
export const REQUEST_LIMIT = 12_000

export const exampleRequest = `Build a mobile-friendly booking site for our community workshops. Do not collect payments.

The booking form must collect the visitor’s name, email address, and chosen workshop session.
The staff dashboard must display the booking records submitted through the booking form, including every field collected by the form.
The downloadable attendance CSV must use the confirmed booking records from the staff dashboard.

We haven’t decided whether the booking form should confirm a booking immediately or send it to staff for approval. The confirmation email must be sent only after the booking is confirmed. We’ll provide the workshop descriptions and logo.`

export interface Workspace {
  request: string
  analysis: Brief | null
  draft: string
  checkedIds: string[]
  scope?: ScopeState
  decisionWeights?: DecisionWeights
  syncedSection?: string
  generatedBase?: string
  mergeRequired?: boolean
  storageReadFailed?: boolean
  scopeVersions?: readonly ScopeVersion[]
  scopeCurrentVersion?: number
  scopeVersionNotice?: string
}

export function emptyWorkspace(): Workspace {
  return { request: '', analysis: null, draft: '', checkedIds: [] }
}

export function loadWorkspace(): Workspace {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY)
    if (!raw) return emptyWorkspace()
    const parsed: unknown = JSON.parse(raw)
    if (!isRecord(parsed)) return { ...emptyWorkspace(), storageReadFailed: true }
    const analysis = isBrief(parsed.analysis) ? parsed.analysis : null
    return {
      request: typeof parsed.request === 'string' ? parsed.request : analysis?.original_request ?? '',
      analysis,
      scope: analysis ? restoreScope(parsed.scope, analysis) : undefined,
      decisionWeights: analysis && isRecord(parsed.decisionWeights) ? Object.fromEntries(
        Object.entries(parsed.decisionWeights).filter(([id, value]) =>
          analysis.decisions.some((decision) => decision.id === id) &&
          typeof value === 'number' && Number.isFinite(value) && value >= 1 && value <= MAX_DECISION_WEIGHT
        )
      ) as DecisionWeights : undefined,
      draft: typeof parsed.draft === 'string' ? parsed.draft : '',
      syncedSection: analysis && typeof parsed.syncedSection === 'string' ? parsed.syncedSection : undefined,
      generatedBase: analysis && typeof parsed.generatedBase === 'string' ? parsed.generatedBase : undefined,
      mergeRequired: analysis && parsed.mergeRequired === true ? true : undefined,
      scopeVersions: restoreScopeVersions(parsed.scopeVersions),
      scopeCurrentVersion: typeof parsed.scopeCurrentVersion === 'number' && Number.isSafeInteger(parsed.scopeCurrentVersion)
        ? parsed.scopeCurrentVersion : undefined,
      checkedIds: analysis && Array.isArray(parsed.checkedIds)
        ? parsed.checkedIds.filter((id): id is string => typeof id === 'string')
        : [],
    }
  } catch {
    return { ...emptyWorkspace(), storageReadFailed: true }
  }
}

export function storeWorkspace(workspace: Workspace) {
  if (workspace.storageReadFailed) return
  if (workspace.request || workspace.analysis || workspace.draft || workspace.scopeVersions?.length) {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(workspace))
  } else {
    sessionStorage.removeItem(SESSION_KEY)
  }
}

export const confirmedDeliverables = sourceDeliverables

export function generateDraft(brief: Brief, scope?: ScopeState, weights?: DecisionWeights): string {
  const t = (text: string) => translate(brief.output_language ?? 'en', text)
  const confirmed = brief.requirements.filter((item) => item.status === 'Confirmed')
  const list = (items: string[], fallback: string) => items.length ? items.join('\n') : fallback
  const { open } = effectiveScope(brief, scope)
  const questions = scope ? rankQuestions(brief, weights, scope, brief.decisions.length).ranking : brief.questions

  return [
    '# ' + t('Project brief'),
    '## ' + t('Confirmed requirements') + '\n' + list(confirmed.map((item) => [
      `- ${item.description}`,
      ...item.evidence.map(({ quote }) => `  ${t('Source')}: “${quote}”`),
    ].join('\n')), t('No confirmed requirements.')),
    '## ' + t('Confirmed deliverables') + '\n' + list(
      confirmedDeliverables(brief).map((item) => `- ${item.description}`), t('No confirmed deliverables.'),
    ),
    '## ' + t('Open decisions') + '\n' + list(
      (scope ? open : brief.decisions).map((decision) => `- ${decision.description} • ${t(decision.resolution || 'To be confirmed.')}`),
      t('No open decisions.'),
    ),
    '## ' + t('Clarification questions') + '\n' + list(
      questions.map((question, index) => `${index + 1}. ${question.prompt}`), t('No clarification questions.'),
    ),
  ].join('\n\n')
}

export function clarificationSnapshot(brief: Brief, weights?: DecisionWeights, scope?: ScopeState): string {
  const { ranking } = rankQuestions(brief, weights, scope, brief.decisions.length)
  const { records, approved, pending, conflicts } = effectiveScope(brief, scope)
  const parts = ['## Latest clarification and prioritized questions']
  for (const record of records) {
    const pair = record.comparison
    const answer = record.choice === 'neither'
      ? 'Neither interpretation was accepted. Decision remains open.'
      : `Client selected interpretation ${record.choice} — ${pair.options[record.choice === 'A' ? 0 : 1].title}. Individual deliverables require explicit approval.`
    parts.push([
      answer,
      `Client clarification or reference: ${record.note}`,
      `Recorded: ${record.recordedAt}`,
      `Decision: ${pair.decision_id}`,
      `Original source: “${pair.evidence.quote}”`,
    ].join('\n'))
    if (record.choice !== 'neither') {
      const option = pair.options[record.choice === 'A' ? 0 : 1]
      parts.push('Projected workflow: ' + option.workflow.join(' → '))
    }
  }
  if (approved.length) parts.push('### Client-confirmed deliverables\n' + approved.map((item) => `- ${item.description}`).join('\n'))
  if (pending.length) parts.push('### Deliverables awaiting confirmation\n' + pending.map((item) => `- ${item}`).join('\n'))
  if (conflicts.length) parts.push('### Possible scope conflicts for client review\n' +
    conflicts.map((item) => `- ${item.message}`).join('\n'))
  parts.push(ranking.length
    ? ranking.map(({ prompt }, index) => `${index + 1}. ${prompt}`).join('\n')
    : 'No open clarification questions.')
  return parts.join('\n\n')
}

export function synchronizeBrief(workspace: Workspace, snapshot: string, options: {
  reviewed?: boolean
  scopeChanged?: boolean
  previousScope?: ScopeState
} = {}): Workspace {
  if (!workspace.analysis) return workspace
  const prior = workspace.syncedSection
  const suffix = prior ? `\n\n${prior}` : ''
  const intact = !prior || workspace.draft === prior || workspace.draft.endsWith(suffix)
  let body = !intact || !prior ? workspace.draft
    : workspace.draft === prior ? '' : workspace.draft.slice(0, -suffix.length)
  const priorBase = workspace.generatedBase ?? generateDraft(workspace.analysis)
  const base = generateDraft(workspace.analysis, workspace.scope, workspace.decisionWeights)
  const hasBase = body === priorBase || body.startsWith(`${priorBase}\n`)
  const editedGeneratedSection = /^#{1,3} (?:Project brief|Open decisions|Clarification questions|Confirmed deliverables|Latest clarification and prioritized questions)$/m.test(body)
  const manualText = (hasBase ? body.slice(priorBase.length) : body).toLowerCase()
  const scopeLabels = (scope?: ScopeState) => effectiveScope(workspace.analysis!, scope).accepted
    .flatMap(({ option }) => [option.title, ...option.hypothetical_deliverables])
    .map((label) => label.trim().toLowerCase()).filter(Boolean)
  const currentLabels = new Set(options.previousScope ? scopeLabels(workspace.scope) : [])
  const repeatsWithdrawnScope = options.previousScope && scopeLabels(options.previousScope)
    .some((label) => !currentLabels.has(label) && manualText.includes(label))
  if (!options.reviewed && (workspace.mergeRequired || !intact || repeatsWithdrawnScope ||
      (options.scopeChanged && !hasBase && editedGeneratedSection))) {
    return { ...workspace, mergeRequired: true }
  }
  if (hasBase) body = base + body.slice(priorBase.length)
  return {
    ...workspace, draft: body ? `${body}\n\n${snapshot}` : snapshot, syncedSection: snapshot,
    generatedBase: hasBase ? base : workspace.generatedBase, mergeRequired: undefined,
  }
}
