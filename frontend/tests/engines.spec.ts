import { expect, test } from '@playwright/test'
import type { Brief, Decision } from '../src/brief.generated'
import { compareImpacts } from '../src/impact'
import { rankQuestions } from '../src/questions'
import type { ScopeState } from '../src/scope'
import type { Comparison, TwinOption } from '../src/scope.generated'

function twin(id: string, title: string): TwinOption {
  return {
    id, title, workflow: ['Open intake', title], hypothetical_features: [],
    hypothetical_deliverables: [], technical_components: [], preview: [],
  }
}

function comparison(): Comparison {
  return {
    decision_id: 'd1', requirement_id: 'r1', evidence_requirement_id: 'r1',
    evidence: { quote: 'Accept bookings.' }, question: 'Should booking be immediate or staff-reviewed?',
    functional_difference: 'Staff review is optional.', uncertainty: 'Approval is unspecified.',
    options: [twin('a', 'Immediate booking'), twin('b', 'Staff review')],
  }
}

const decision = (id: string, weight: number, resolution: string | null = null): Decision => ({
  id, weight, resolution, description: `Review ${id}`, requirement_ids: [`r-${id}`],
})

function brief(decisions: Brief['decisions'] = [], questions: Brief['questions'] = []): Brief {
  return { original_request: 'Accept bookings.', decisions, questions, requirements: [], deliverables: [], interpretations: [] }
}

test('compares normalized, categorized components and computes relative scores once per component', () => {
  const pair = comparison()
  pair.options[0].hypothetical_features = ['Booking form']
  pair.options[0].hypothetical_deliverables = ['Booking screen']
  pair.options[0].technical_components = [
    { name: 'Booking form', category: 'frontend', responsibility: 'Accept requests' },
    { name: ' Booking   FORM ', category: 'frontend', responsibility: 'Accept requests' },
    { name: 'Instant confirmation', category: 'backend', responsibility: 'Reserve a slot' },
  ]
  pair.options[1].hypothetical_deliverables = ['Staff queue']
  pair.options[1].technical_components = [
    { name: 'booking form', category: 'frontend', responsibility: 'Accept pending requests' },
    { name: 'Request database', category: 'storage', responsibility: 'Retain pending requests' },
    { name: 'Email sender', category: 'integration', responsibility: 'Send approval emails' },
    { name: 'Reviewer', category: 'responsibility', responsibility: 'Approve requests' },
    { name: 'Review tests', category: 'testing', responsibility: 'Exercise approval flow' },
  ]
  const result = compareImpacts(pair)
  expect(result.totals).toEqual({ a: 5, b: 12 })
  expect(result.delta).toBe(7)
  const common = result.impacts.find((row) => row.change === 'common')
  expect(common?.left?.responsibilities).toEqual(['Accept requests'])
  expect(common?.right?.responsibilities).toEqual(['Accept pending requests'])
  expect(result.impacts.some((row) => row.left?.name === 'Booking screen' && row.change === 'removed')).toBe(true)
  expect(result.impacts.some((row) => row.right?.name === 'Staff queue' && row.change === 'added')).toBe(true)
  expect(result.impacts.every((row) => row.decisionId === 'd1' && row.interpretationIds.join(',') === 'a,b')).toBe(true)
})

test('selects weighted marginal coverage, collapses duplicate questions, and ignores covered subsets', () => {
  const input = brief([decision('a', 3), decision('b', 2), decision('c', 4)], [
    { id: 'group', prompt: 'What are the rules?', decision_ids: ['a', 'b'] },
    { id: 'duplicate', prompt: '  WHAT are the rules? ', decision_ids: ['a', 'b'] },
    { id: 'subset', prompt: 'What is the first rule?', decision_ids: ['a'] },
    { id: 'third', prompt: 'Is approval needed?', decision_ids: ['c'] },
  ])
  expect(rankQuestions(input).ranking.map(({ id, gain }) => [id, gain])).toEqual([['duplicate', 5], ['third', 4]])
  expect(rankQuestions(input, { c: 8 }, undefined, 1).ranking.map(({ id }) => id)).toEqual(['third'])
})

test('conditional links are displayed separately and carry no coverage points', () => {
  const input = brief([decision('a', 3), decision('b', 8), decision('c', 1)], [
    { id: 'gate', prompt: 'Is approval enabled?', decision_ids: ['a'], conditional_decision_ids: ['b', 'ghost'] },
    { id: 'owner', prompt: 'Who owns approval?', decision_ids: ['b'] },
  ])
  const { ranking } = rankQuestions(input)
  expect(ranking.map(({ id, gain }) => [id, gain])).toEqual([['owner', 8], ['gate', 3], ['decision:c', 1]])
  expect(ranking[1].conditional).toEqual(['b'])
  expect(ranking[1].newlyCovered).toEqual(['a'])
})

test('identical generic wording for distinct decisions keeps each direct link and its evidence', () => {
  const generic = 'What should the quoted wording mean for this feature?'
  const input = brief([decision('calendar', 3), decision('access', 2)], [
    { id: 'q-calendar', prompt: generic, decision_ids: ['calendar'], conditional_decision_ids: ['access'] },
    { id: 'q-access', prompt: generic, decision_ids: ['access'] },
    { id: 'q-copy', prompt: generic, decision_ids: ['calendar'] },
  ])
  input.requirements = [
    { id: 'r-calendar', description: 'Calendar', status: 'Unclear', evidence: [{ quote: 'An easy booking calendar' }] },
    { id: 'r-access', description: 'Access', status: 'Unclear', evidence: [{ quote: 'Useful access for staff' }] },
  ]
  const { ranking } = rankQuestions(input)
  expect(ranking.map(({ gain, newlyCovered }) => [gain, newlyCovered])).toEqual([
    [3, ['calendar']], [2, ['access']],
  ])
  expect(ranking[0].conditional).toEqual(['access'])
  expect(ranking[0].prompt).toContain('An easy booking calendar')
  expect(ranking[1].prompt).toContain('Useful access for staff')
})

test('uses a recorded client answer, while a preview choice or neither leaves the decision open', () => {
  const input = brief([decision('d1', 3), decision('done', 8, 'Paper only')])
  const state: ScopeState = { result: { status: 'ready', comparison: comparison() }, choice: 'A' }
  expect(rankQuestions(input, {}, state).ranking.map(({ id }) => id)).toEqual(['scope:d1'])
  const record = { choice: 'A' as const, note: 'Client email confirms instant booking.', recordedAt: '2026-12-05' }
  expect(rankQuestions(input, {}, { ...state, clarification: record }).ranking).toEqual([])
  expect(rankQuestions(input, {}, { ...state, clarification: { ...record, choice: 'neither' } }).ranking).toHaveLength(1)
})

test('does not manufacture questions for fully specified requests or promote unsupported or conflicting requirements', () => {
  expect(rankQuestions(brief()).ranking).toEqual([])
  const input = brief([decision('1', 3), decision('2', 4)])
  input.requirements = [
    { id: 'r-1', description: 'Confirm the feature details', status: 'Missing', evidence: [],
      review_reason: 'unsupported', review_candidate: 'Add biometric login' },
    { id: 'r-2', description: 'Confirm the constraint details', status: 'Unclear',
      review_reason: 'contradiction', evidence: [{ quote: 'Allow accounts.' }, { quote: 'Never allow accounts.' }] },
  ]
  input.decisions[0].description = input.requirements[0].description
  input.decisions[1].description = input.requirements[1].description
  const before = structuredClone(input)
  expect(rankQuestions(input).ranking.map(({ id }) => id)).toEqual(['decision:2', 'decision:1'])
  expect(rankQuestions(input).ranking.some(({ prompt }) => prompt.includes('biometric login'))).toBe(false)
  expect(input).toEqual(before)
})
