import { expect, test } from '@playwright/test'
import type { Brief } from '../src/brief.generated'
import type { ScopeTwinResult, TwinOption } from '../src/scope.generated'

const quote = 'Let customers book a bakery pickup.'
const source = `${quote} Do not accept online payments.`
const brief: Brief = {
  original_request: source,
  analysis_token: 'a'.repeat(64),
  requirements: [{ id: 'r1', description: 'Pickup workflow', status: 'Unclear', evidence: [{ quote }], kind: 'feature' }],
  decisions: [{ id: 'd1', description: 'Pickup workflow', requirement_ids: ['r1'], resolution: 'To be confirmed.', weight: 1 }],
  deliverables: [], questions: [], interpretations: [],
}
const question = 'Should customers reserve a slot or request approval?'
const literal = '<img src=x onerror=alert(1)>'
const option = (title: string, action: string, kind: 'calendar' | 'approval'): TwinOption => ({
  title, workflow: ['Open pickup page', action],
  hypothetical_features: [action], hypothetical_deliverables: [title],
  technical_components: [{ name: title, responsibility: action }],
  preview: [{ kind, title: 'Pickup controls', items: [action, literal] }],
})
const simulation: ScopeTwinResult = {
  status: 'ready',
  comparison: {
    evidence: { quote }, evidence_requirement_id: 'r1', requirement_id: 'r1', decision_id: 'd1',
    uncertainty: 'It is unclear whether pickup is guaranteed or must be approved.',
    functional_difference: 'Slots reserve immediately; requests wait for staff.',
    question,
    options: [
      option('Instant pickup slots', 'Reserve a time immediately', 'calendar'),
      option('Staff-reviewed pickups', 'Send a request for review', 'approval'),
    ],
  },
}

function sectionLink(page: import('@playwright/test').Page, name: string) {
  return page.getByRole('navigation', { name: 'Analysis workspace' }).getByRole('link', { name, exact: true })
}

test.skip(process.env.RUN_LIVE_GEMINI === '1', 'ScopeTwin browser tests intercept the API')
test.beforeEach(async ({ page }) => {
  await page.route('**/api/health', (route) => route.fulfill({ json: { status: 'ok' } }))
  await page.route('**/api/analyze', (route) => route.fulfill({ json: brief }))
  await page.goto('/')
  await page.getByRole('textbox', { name: 'Client request' }).fill(source)
  await page.getByRole('button', { name: 'Analyze request' }).click()
  await sectionLink(page, 'ScopeTwin').click()
})

test('renders a linked comparison as safe text and records clarification separately', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.route('**/api/scope-twin', (route) => route.fulfill({ json: simulation }))
  const submitted = page.waitForRequest('**/api/scope-twin')
  await page.getByRole('button', { name: 'Compare possible workflows' }).click()
  expect((await submitted).postDataJSON()).toEqual({
    original_request: source, requirements: brief.requirements, decisions: brief.decisions,
    analysis_token: brief.analysis_token,
  })
  const twin = page.getByRole('region', { name: 'ScopeTwin', exact: true })
  await expect(twin.getByText(question)).toBeVisible()
  const layout = twin.getByRole('group', { name: 'Preview layout' })
  await layout.getByRole('button', { name: 'Compact' }).click()
  await expect(twin.locator('.twin-grid')).toHaveAttribute('data-compact', 'true')
  await layout.getByRole('button', { name: 'Wide' }).click()
  await expect(twin.locator('.twin-grid')).toHaveAttribute('data-compact', 'false')
  await sectionLink(page, 'Client Questions').click()
  const questions = page.getByRole('region', { name: 'Clarification questions' })
  await expect(questions.getByText(question)).toBeVisible()
  await questions.getByText('Adjust decision importance').click()
  await questions.getByRole('combobox', { name: 'Pickup workflow' }).selectOption('7')
  await expect(questions.getByText(/Adds 7 importance points/)).toBeVisible()
  await questions.getByRole('button', { name: 'Copy question 1', exact: true }).click()
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(question)
  await sectionLink(page, 'Scope Impact').click()
  await expect(page).toHaveURL(/#scope-impact-title$/)
  await expect(page.getByRole('heading', { name: 'Why this decision matters' })).toBeVisible()
  await expect(page.getByRole('link', { name: /View interpretation A in ScopeTwin/ })).toBeVisible()
  await page.locator('.impact-details > summary').click()
  const impactTable = page.getByRole('table', { name: /Technical components/ })
  await expect(impactTable.getByRole('columnheader', { name: 'Interpretation A' })).toBeVisible()
  await expect(impactTable.getByRole('columnheader', { name: 'Interpretation B' })).toBeVisible()
  await expect(page.getByText(/Both interpretations total/)).toBeVisible()
  await sectionLink(page, 'Final Brief').click()
  const draft = page.getByRole('textbox', { name: 'Editable draft' })
  await draft.fill('Keep this manually edited launch note.')
  await page.getByRole('button', { name: 'Update brief from review' }).click()
  await expect(draft).toHaveValue(new RegExp(question.replace('?', '\\?')))
  await sectionLink(page, 'ScopeTwin').click()
  await expect(twin.locator('blockquote')).toHaveText(quote)
  await expect(twin.getByText(literal, { exact: true })).toHaveCount(2)
  await expect(twin.locator('img')).toHaveCount(0)
  await page.setViewportSize({ width: 1440, height: 900 })
  const options = twin.getByRole('article')
  expect((await options.nth(1).boundingBox())!.x).toBeGreaterThan((await options.nth(0).boundingBox())!.x)
  await page.setViewportSize({ width: 320, height: 800 })
  expect((await options.nth(1).boundingBox())!.y).toBeGreaterThan((await options.nth(0).boundingBox())!.y)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)

  await twin.getByRole('radio', { name: /B matches/ }).check()
  await expect(twin.getByText('Client clarification recorded')).toHaveCount(0)
  await twin.getByLabel('Client clarification or reference').fill('Client call: staff must review pickup requests.')
  await sectionLink(page, 'Client Questions').click()
  await expect(questions.getByText(question)).toBeVisible()
  await sectionLink(page, 'ScopeTwin').click()
  await expect(twin.getByLabel('Client clarification or reference')).toHaveValue('Client call: staff must review pickup requests.')
  const record = twin.getByRole('button', { name: 'Record client clarification' })
  await expect(record).toBeDisabled()
  await twin.getByRole('checkbox', { name: 'The client explicitly clarified this decision.' }).check()
  await record.click()
  await page.reload()
  await expect(twin.getByText('Client clarification recorded')).toBeVisible()
  await expect(twin.getByText('Client call: staff must review pickup requests.')).toBeVisible()
  await sectionLink(page, 'Client Questions').click()
  await expect(questions.getByText('No clarification questions.')).toBeVisible()
  await sectionLink(page, 'Final Brief').click()
  await page.getByRole('button', { name: 'Update brief from review' }).click()
  const synchronized = await draft.inputValue()
  expect(synchronized).toContain('Keep this manually edited launch note.')
  expect(synchronized).toContain('Client call: staff must review pickup requests.')
  expect(synchronized).toContain(quote)
  expect(synchronized).toContain('No open clarification questions.')
  expect(synchronized).not.toContain(question)
  await page.getByRole('button', { name: 'Update brief from review' }).click()
  await expect(draft).toHaveValue(synchronized)
  await sectionLink(page, 'Requirements').click()
  await expect(page.getByRole('heading', { name: 'Confirmed 0', exact: true })).toBeVisible()
  await sectionLink(page, 'Overview').click()
  await expect(page.getByText('No confirmed deliverables.', { exact: true })).toBeVisible()
})

test('supports abstention without displaying fabricated alternatives', async ({ page }) => {
  await page.route('**/api/scope-twin', (route) => route.fulfill({
    json: { status: 'insufficient_information', comparison: null },
  }))
  await page.getByRole('button', { name: 'Compare possible workflows' }).click()
  await expect(page.getByText(/There is not enough evidence/)).toBeVisible()
  await expect(page.getByRole('article')).toHaveCount(0)
})
