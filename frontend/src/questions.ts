import type { Brief } from './brief.generated'
import type { ScopeState } from './scope'

export const QUESTION_BUDGET = 5
export const MAX_DECISION_WEIGHT = 10
export type DecisionWeights = Record<string, number>

interface Candidate {
  id: string
  prompt: string
  direct: string[]
  conditional: string[]
  preference: number
}

export interface RankedQuestion {
  id: string
  prompt: string
  gain: number
  newlyCovered: string[]
  conditional: string[]
}

const unique = (items: string[]) => [...new Set(items)]
const canonical = (text: string) => text.trim().toLowerCase().replace(/\s+/g, ' ').replace(/[?.!]+$/, '')

export function unresolvedDecisions(brief: Brief, scope?: ScopeState) {
  const recorded = scope?.clarification
  const resolved = recorded?.note.trim() && (recorded.choice === 'A' || recorded.choice === 'B')
    ? scope?.result.comparison?.decision_id : undefined
  return brief.decisions.filter((decision) => {
    const resolution = canonical(decision.resolution ?? '')
    return decision.id !== resolved && (!resolution || resolution === 'to be confirmed')
  })
}

export function decisionWeight(defaultWeight: number, override?: number) {
  // Per-decision overrides use the UI range. Preserve configured positive backend weights.
  if (typeof override === 'number' && Number.isFinite(override) && override >= 1 && override <= MAX_DECISION_WEIGHT) {
    return override
  }
  return Number.isFinite(defaultWeight) && defaultWeight > 0 ? defaultWeight : 1
}

export function rankQuestions(brief: Brief, overrides: DecisionWeights = {}, scope?: ScopeState, budget = QUESTION_BUDGET) {
  const decisions = unresolvedDecisions(brief, scope)
  const weights = new Map(decisions.map((decision) => [
    decision.id, decisionWeight(decision.weight, Object.hasOwn(overrides, decision.id) ? overrides[decision.id] : undefined),
  ]))
  const candidates: Candidate[] = brief.questions.map((question) => ({
    id: question.id,
    prompt: question.prompt,
    direct: question.decision_ids,
    conditional: question.conditional_decision_ids ?? [],
    preference: 1,
  }))
  const pair = scope?.result.comparison
  if (pair) candidates.push({
    id: `scope:${pair.decision_id}`, prompt: pair.question, direct: [pair.decision_id], conditional: [], preference: 2,
  })
  const addressed = new Set(candidates.filter((question) => canonical(question.prompt)).flatMap((question) => question.direct))
  for (const decision of decisions) {
    if (!addressed.has(decision.id)) candidates.push({
      id: `decision:${decision.id}`, prompt: `Can you clarify this open decision: ${decision.description}?`,
      direct: [decision.id], conditional: [], preference: 0,
    })
  }

  const deduplicated = new Map<string, Candidate>()
  const promptTargets = new Map<string, Set<string>>()
  for (const question of candidates) {
    const prompt = canonical(question.prompt)
    const direct = unique(question.direct).sort()
    if (!prompt || !direct.some((id) => weights.has(id))) continue
    const targets = promptTargets.get(prompt) ?? new Set()
    targets.add(JSON.stringify(direct))
    promptTargets.set(prompt, targets)
  }
  const decisionsById = new Map(decisions.map((item) => [item.id, item]))
  const requirements = new Map(brief.requirements.map((item) => [item.id, item]))
  function contextualize(candidate: Candidate) {
    if ((promptTargets.get(canonical(candidate.prompt))?.size ?? 0) < 2) return candidate.prompt
    const context = candidate.direct.flatMap((id) => {
      const decision = decisionsById.get(id)
      if (!decision) return []
      const quote = decision.requirement_ids.flatMap((key) =>
        requirements.get(key)?.evidence.map((entry) => entry.quote) ?? [])[0]
      return quote ? [`“${quote.slice(0, 160)}”${quote.length > 160 ? '…' : ''}`] : [decision.description]
    })
    return `${candidate.prompt.trim()} (${context.join(' / ')})`
  }
  for (const question of candidates) {
    const prompt = canonical(question.prompt)
    if (!prompt) continue
    const direct = unique(question.direct).sort()
    const key = JSON.stringify([prompt, direct])
    const previous = deduplicated.get(key)
    const preferred = !previous || question.preference > previous.preference ||
      (question.preference === previous.preference && question.id < previous.id) ? question : previous
    deduplicated.set(key, {
      ...preferred,
      direct: direct.filter((id) => weights.has(id)),
      conditional: unique([...(previous?.conditional ?? []), ...question.conditional]).filter((id) => weights.has(id)),
    })
  }

  const uncovered = new Set(weights.keys())
  const ranking: RankedQuestion[] = []
  while (uncovered.size && ranking.length < budget) {
    const choices = [...deduplicated.values()].map((candidate) => {
      const newlyCovered = candidate.direct.filter((id) => uncovered.has(id))
      const gain = newlyCovered.reduce((sum, id) => sum + (weights.get(id) ?? 0), 0)
      return { candidate, newlyCovered, gain }
    }).sort((a, b) => b.gain - a.gain || b.candidate.preference - a.candidate.preference ||
      (a.candidate.id < b.candidate.id ? -1 : a.candidate.id > b.candidate.id ? 1 : 0))
    const best = choices[0]
    if (!best || best.gain <= 0) break
    const { candidate, newlyCovered, gain } = best
    ranking.push({
      id: candidate.id, prompt: contextualize(candidate), gain, newlyCovered,
      conditional: candidate.conditional.filter((id) => !candidate.direct.includes(id)),
    })
    newlyCovered.forEach((id) => uncovered.delete(id))
  }

  return { ranking, decisions, remaining: uncovered.size }
}
