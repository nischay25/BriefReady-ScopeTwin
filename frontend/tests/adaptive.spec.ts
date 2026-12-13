import { expect, test, type Page } from '@playwright/test'
import type { Brief } from '../src/brief.generated'
import type { ScopeTwinResult, TwinOption } from '../src/scope.generated'
import { clarificationSnapshot, synchronizeBrief, type Workspace } from '../src/workspace'

const booking = 'Choose instant booking or staff approval.'
const notification = 'Decide how to notify customers after booking.'
const source = `Ship the public booking page. ${booking} ${notification}`
const brief: Brief = {
  original_request: source,
  analysis_token: 'a'.repeat(64),
  requirements: [
    { id: 'page', status: 'Confirmed', description: 'Public booking page', evidence: [{ quote: 'Ship the public booking page.' }] },
    { id: 'rule', status: 'Unclear', description: 'Booking workflow', evidence: [{ quote: booking }] },
    { id: 'notice', status: 'Unclear', description: 'Notification channel', evidence: [{ quote: notification }] },
  ],
  decisions: [
    { id: 'book', description: 'Booking workflow', requirement_ids: ['rule'], weight: 1, resolution: null },
    { id: 'notify', description: 'Notification channel', requirement_ids: ['notice'], weight: 1, resolution: null },
  ],
  questions: [{ id: 'channel', prompt: 'Which notification channel?', decision_ids: ['notify'] }],
  deliverables: [{ id: 'public', description: 'Public booking page', requirement_ids: ['page'], completed: false }],
  interpretations: [],
  relationships: [{
    type: 'requires', certainty: 'supported', source_requirement_id: 'notice', target_requirement_id: 'rule',
    source_evidence: { quote: notification }, target_evidence: { quote: booking },
  }],
}

function option(title: string, deliverables: string[], category: 'frontend' | 'backend'): TwinOption {
  return {
    id: title, title, workflow: ['Open bookings', title], hypothetical_features: [],
    hypothetical_deliverables: deliverables,
    technical_components: [{ name: title + ' component', category, responsibility: title + ' routing' }],
    preview: [{ kind: 'workflow', title, items: [title] }],
  }
}

function simulation(next = false): ScopeTwinResult {
  const requirement = next ? 'notice' : 'rule'
  return {
    status: 'ready',
    comparison: {
      decision_id: next ? 'notify' : 'book', requirement_id: requirement, evidence_requirement_id: requirement,
      evidence: { quote: next ? notification : booking }, uncertainty: 'The workflow is open.',
      functional_difference: 'The system uses different actions.',
      question: next ? 'How should users be notified?' : 'Who confirms each booking?',
      options: next ? [option('Email delivery', [], 'frontend'), option('SMS delivery', [], 'backend')] : [
        option('Instant booking', ['Instant confirmation screen', 'Email template'], 'frontend'),
        option('Staff approval', ['Approval queue', 'Email template'], 'backend'),
      ],
    },
  }
}

function navigate(page: Page, name: string) {
  return page.getByRole('navigation', { name: 'Analysis workspace' }).getByRole('link', { name, exact: true }).click()
}

async function record(page: Page, choice: 'A' | 'B', deliverable: string) {
  await page.getByRole('radio', { name: new RegExp(`${choice} matches`) }).check()
  await page.getByLabel('Client clarification or reference').fill(`Client call confirms ${choice}.`)
  await page.getByRole('checkbox', { name: 'The client explicitly clarified this decision.' }).check()
  await page.getByRole('checkbox', { name: deliverable, exact: true }).check()
  await page.getByRole('button', { name: 'Record client clarification' }).click()
}

test.skip(process.env.RUN_LIVE_GEMINI === '1', 'Adaptive browser tests use mocked API responses')
test.beforeEach(async ({ page }) => {
  await page.route('**/api/health', (route) => route.fulfill({ json: { status: 'ok' } }))
  await page.route('**/api/analyze', (route) => route.fulfill({ json: brief }))
  await page.goto('/')
  await page.getByRole('textbox', { name: 'Client request' }).fill(source)
  await page.getByRole('button', { name: 'Analyze request' }).click()
})

test('flags withdrawn scope in manually added text even when the managed suffix is intact', () => {
  const result = simulation()
  const previousScope: Workspace['scope'] = {
    result, records: [{
      comparison: result.comparison!, choice: 'A', note: 'Client chose instant booking.',
      recordedAt: '2026-12-12T08:30:00Z', optionId: 'Instant booking',
      approvedDeliverables: ['Instant confirmation screen'],
    }],
  }
  const oldSummary = clarificationSnapshot(brief, {}, previousScope)
  const draft = `Manual note: ship the Instant confirmation screen.\n\n${oldSummary}`
  const currentScope = { result, records: [] }
  const state = synchronizeBrief({
    analysis: brief, request: source, draft, scope: currentScope, checkedIds: [], syncedSection: oldSummary,
  }, clarificationSnapshot(brief, {}, currentScope), { scopeChanged: true, previousScope })
  expect(state.mergeRequired).toBe(true)
  expect(state.draft).toBe(draft)
})

test('applies A, revises to B, and undoes while retaining independent scope and manual notes', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  let attempts = 0
  await page.route('**/api/scope-twin', (route) => {
    const payload = route.request().postDataJSON()
    if (++attempts === 1) return route.fulfill({ json: simulation() })
    expect(payload.excluded_decision_ids).toEqual(['book'])
    expect(payload.preferred_decision_id).toBe('notify')
    expect(payload.decisions).toEqual(brief.decisions)
    return route.fulfill({ status: 502, json: { detail: { code: 'model_unavailable' } } })
  })
  await page.getByRole('checkbox', { name: 'Public booking page' }).check()
  await navigate(page, 'Client Questions')
  await page.getByText('Adjust decision importance').click()
  await page.getByRole('combobox', { name: 'Notification channel' }).selectOption('7')
  await navigate(page, 'Final Brief')
  const draft = page.getByLabel('Editable draft')
  await draft.fill('Keep the client’s launch note.')
  await navigate(page, 'ScopeTwin')
  await page.getByRole('button', { name: 'Compare possible workflows' }).click()
  await page.getByRole('radio', { name: /A matches/ }).check()
  await expect(page.locator('[data-outcome="selected"]')).toHaveCount(0)
  await record(page, 'A', 'Instant confirmation screen')
  await expect(page.getByRole('alert')).toContainText('recorded decisions are preserved')
  await expect(page.locator('[data-outcome="selected"]')).toContainText('Instant booking')
  await navigate(page, 'Scope Impact')
  const active = page.getByRole('region', { name: 'Active technical scope' })
  await expect(active).toContainText('Instant booking component')
  await expect(active).toContainText('2 relative points')
  await navigate(page, 'Overview')
  await expect(page.getByRole('checkbox', { name: 'Instant confirmation screen' })).toHaveCount(1)
  await expect(page.getByRole('checkbox', { name: 'Approval queue' })).toHaveCount(0)
  await expect(page.getByText('Email template', { exact: true }).filter({ visible: true })).toBeVisible()
  await expect(page.getByRole('checkbox', { name: 'Email template' })).toHaveCount(0)
  await navigate(page, 'Client Questions')
  const questions = page.getByRole('region', { name: 'Clarification questions' })
  await expect(questions.getByText('Which notification channel?', { exact: true })).toBeVisible()
  await expect(page.getByText(/Adds 7 importance points/)).toBeVisible()
  await expect(questions.getByText('Who confirms each booking?', { exact: true })).toHaveCount(0)
  await navigate(page, 'Final Brief')
  await expect(draft).toHaveValue(/Keep the client’s launch note.[\s\S]+Instant confirmation screen/)
  await expect(draft).not.toHaveValue(/Approval queue/)
  await page.reload()
  await expect(draft).toHaveValue(/Instant confirmation screen/)
  await navigate(page, 'ScopeTwin')
  await page.getByRole('button', { name: 'Revise clarification' }).click()
  await record(page, 'B', 'Approval queue')
  await expect(page.locator('[data-outcome="selected"]')).toContainText('Staff approval')
  await navigate(page, 'Scope Impact')
  await expect(active).toContainText('Staff approval component')
  await expect(active).toContainText('3 relative points')
  await navigate(page, 'Final Brief')
  await page.getByRole('button', { name: 'Copy brief' }).click()
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain('Approval queue')
  expect(await page.evaluate(() => navigator.clipboard.readText())).not.toContain('Instant confirmation screen')
  await navigate(page, 'Overview')
  await expect(page.getByRole('checkbox', { name: 'Public booking page' })).toBeChecked()
  await expect(page.getByRole('checkbox', { name: 'Approval queue' })).toHaveCount(1)
  await navigate(page, 'ScopeTwin')
  await page.getByRole('button', { name: 'Undo clarification' }).click()
  await expect(page.locator('[data-outcome="selected"]')).toHaveCount(0)
  await navigate(page, 'Client Questions')
  await expect(questions.getByText('Who confirms each booking?', { exact: true })).toBeVisible()
  await navigate(page, 'Overview')
  await expect(page.getByRole('checkbox', { name: 'Approval queue' })).toHaveCount(0)
  await expect(page.getByRole('checkbox', { name: 'Public booking page' })).toBeChecked()
  expect(attempts).toBe(2)
})

test('keeps the accepted pair after opening a successful follow-up and gates conflicting draft copies', async ({ page }) => {
  let attempts = 0
  await page.route('**/api/scope-twin', (route) => route.fulfill({ json: simulation(++attempts > 1) }))
  await navigate(page, 'ScopeTwin')
  await page.getByRole('button', { name: 'Compare possible workflows' }).click()
  await record(page, 'B', 'Approval queue')
  await page.getByRole('button', { name: 'Review next comparison' }).click()
  const twin = page.getByRole('region', { name: 'ScopeTwin', exact: true })
  await expect(twin.getByText('How should users be notified?', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: /Review recorded decision · Staff approval/ }).click()
  await expect(page.locator('[data-outcome="selected"]')).toContainText('Staff approval')
  await navigate(page, 'Final Brief')
  const draft = page.getByLabel('Editable draft')
  const custom = (await draft.inputValue()).replace('### Client-confirmed deliverables', '### My manually edited scope notes')
  await draft.fill(custom)
  await navigate(page, 'ScopeTwin')
  await page.getByRole('button', { name: 'Undo clarification' }).click()
  await navigate(page, 'Final Brief')
  await expect(draft).toHaveValue(custom)
  await expect(page.getByRole('button', { name: 'Copy brief' })).toBeDisabled()
  await expect(page.getByText('Review and merge scope changes')).toBeVisible()
  await draft.fill('Keep this reviewed note.')
  await page.getByRole('button', { name: /Merge latest scope/ }).click()
  await expect(page.getByRole('button', { name: 'Copy brief' })).toBeEnabled()
  await expect(draft).toHaveValue(/Keep this reviewed note./)
  await expect(draft).not.toHaveValue(/Approval queue/)
  expect(attempts).toBe(2)
})

test('discards an in-flight follow-up after the client decision is undone', async ({ page }) => {
  let release!: () => void
  let finished!: () => void
  const delay = new Promise<void>((resolve) => { release = resolve })
  const completed = new Promise<void>((resolve) => { finished = resolve })
  await page.route('**/api/scope-twin', async (route) => {
    if (!route.request().postDataJSON().preferred_decision_id) return route.fulfill({ json: simulation() })
    await delay
    // An aborted request can disappear from the browser before the server finishes.
    await route.fulfill({ json: simulation(true) }).catch(() => {})
    finished()
  })
  await navigate(page, 'ScopeTwin')
  await page.getByRole('button', { name: 'Compare possible workflows' }).click()
  const followUp = page.waitForRequest((request) =>
    request.url().endsWith('/api/scope-twin') && request.postDataJSON()?.preferred_decision_id === 'notify')
  await record(page, 'A', 'Instant confirmation screen')
  await followUp
  await page.getByRole('button', { name: 'Undo clarification' }).click()
  release()
  await completed
  await expect(page.getByRole('button', { name: 'Review next comparison' })).toHaveCount(0)
  await expect(page.locator('[data-outcome="selected"]')).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('button', { name: 'Review next comparison' })).toHaveCount(0)
})

test('flags cross-comparison conflicts and preserves both client records across refresh', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  let attempts = 0
  await page.route('**/api/scope-twin', (route) => {
    const next = ++attempts > 1
    const result = simulation(next)
    const [first] = result.comparison!.options
    first.technical_components = [{
      name: 'Booking service', category: 'backend',
      responsibility: next ? 'Wait for staff approval before sending email' : 'Confirm bookings immediately',
    }]
    if (next) first.hypothetical_deliverables = ['Booking email']
    return route.fulfill({ json: result })
  })
  await navigate(page, 'ScopeTwin')
  await page.getByRole('button', { name: 'Compare possible workflows' }).click()
  await record(page, 'A', 'Instant confirmation screen')
  await navigate(page, 'Scope Changes')
  await page.getByRole('button', { name: 'Save confirmed baseline' }).click()
  await navigate(page, 'ScopeTwin')
  await page.getByRole('button', { name: 'Review next comparison' }).click()
  const twin = page.getByRole('region', { name: 'ScopeTwin', exact: true })
  await expect(twin.getByLabel('Possible scope conflicts')).toContainText('different responsibilities for Booking service')
  await expect(twin.locator('[data-outcome="selected"]')).toHaveCount(0)
  await record(page, 'A', 'Booking email')
  await navigate(page, 'Scope Changes')
  await page.getByRole('button', { name: 'Save current scope version' }).click()
  await expect(page.getByText('Booking email', { exact: false }).filter({ visible: true }).first()).toBeVisible()
  await page.reload()
  await navigate(page, 'Scope Impact')
  const active = page.getByRole('region', { name: 'Active technical scope' })
  await expect(active.getByLabel('Possible scope conflicts')).toContainText('Booking service')
  await expect(active).toContainText('Instant booking')
  await expect(active).toContainText('Email delivery')
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
  await navigate(page, 'Final Brief')
  await expect(page.getByLabel('Editable draft')).toHaveValue(/Possible scope conflicts for client review/)
  expect(attempts).toBe(2)
})
