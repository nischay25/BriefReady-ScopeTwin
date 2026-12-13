import { expect, test, type Page } from '@playwright/test'
import type { Brief } from '../src/brief.generated'

const confirmedQuote = 'Deliver a venue guide.'
const unclearQuote = 'Make it  easy to print.'
const fixtureRequest = `  ${confirmedQuote}\n${unclearQuote}  `
const question = 'Which page size should the printed guide use?'

function fixture(original_request: string): Brief {
  return {
    original_request,
    requirements: [
      { id: 'r1', kind: 'deliverable', description: 'Venue guide', status: 'Confirmed', evidence: [{ quote: confirmedQuote }] },
      { id: 'r2', kind: 'deliverable', description: 'Print format', status: 'Unclear', evidence: [{ quote: unclearQuote }], review_reason: 'ambiguity' },
      { id: 'r3', kind: 'feature', description: 'Confirm feature details', status: 'Missing', evidence: [], review_reason: 'unsupported', review_candidate: 'Registration dashboard' },
    ],
    deliverables: [
      { id: 'd1', description: 'Venue guide', requirement_ids: ['r1'], completed: false },
      { id: 'd2', description: 'Print format', requirement_ids: ['r2'], completed: false },
    ],
    decisions: [
      { id: 'decision1', description: 'Print format', requirement_ids: ['r2'], resolution: 'To be confirmed.', weight: 1 },
    ],
    questions: [{ id: 'q1', prompt: question, decision_ids: ['decision1'] }],
    interpretations: [],
  }
}

async function mockApi(page: Page) {
  await page.route('**/api/health', (route) => route.fulfill({ json: { status: 'ok' } }))
}

function openSection(page: Page, name: string) {
  return page.getByRole('navigation', { name: 'Analysis workspace' }).getByRole('link', { name, exact: true }).click()
}

async function analyzeFixture(page: Page) {
  await page.route('**/api/analyze', (route) => route.fulfill({ json: fixture(route.request().postDataJSON().original_request) }))
  await page.getByRole('textbox', { name: 'Client request' }).fill(fixtureRequest)
  await page.getByRole('button', { name: 'Analyze request' }).click()
  await expect(page.getByRole('heading', { name: 'Project overview' })).toBeVisible()
}

test.describe('browser workflow with mocked API responses', () => {
  test.skip(process.env.RUN_LIVE_GEMINI === '1', 'Mocked tests run separately from live Gemini')
  test.beforeEach(async ({ page }) => {
    await mockApi(page)
    await page.goto('/')
  })

  test('switches language, translates the request, and refreshes the analysis', async ({ page }) => {
    let analyses = 0
    await page.route('**/api/translate', (route) => {
      const text: string = route.request().postDataJSON().text
      return route.fulfill({ json: { text: text.startsWith('అనువాదం:') ? text : `అనువాదం: ${text}` } })
    })
    await page.route('**/api/analyze', (route) => {
      analyses++
      const posted = route.request().postDataJSON()
      return route.fulfill({ json: { ...fixture(posted.original_request), output_language: posted.output_language ?? 'en' } })
    })
    await page.getByRole('textbox', { name: 'Client request' }).fill(fixtureRequest)
    await page.getByRole('button', { name: 'Analyze request' }).click()
    await openSection(page, 'Final Brief')
    await page.getByLabel('Editable draft').fill('Keep my manually edited brief.')
    await page.locator('.language-settings summary').click()
    await page.getByLabel('Language').selectOption('te')
    await expect(page.locator('html')).toHaveAttribute('lang', 'te')
    await expect(page.locator('.nav-title').first()).toHaveText('అవలోకనం')
    await expect.poll(() => analyses).toBe(2)
    await page.locator('.header-link').click()
    await expect(page.locator('#client-request')).toHaveValue(`అనువాదం: ${fixtureRequest}`)
    await page.locator('.language-settings').evaluate((element) => { (element as HTMLDetailsElement).open = true })
    await expect(page.locator('.language-settings select')).toHaveValue('te')
    await page.setViewportSize({ width: 375, height: 812 })
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
    expect(analyses).toBe(2)
  })

  test('updates a saved brief to the saved language on load', async ({ page }) => {
    let analyses = 0
    await page.route('**/api/translate', (route) => {
      const text: string = route.request().postDataJSON().text
      return route.fulfill({ json: { text: text.startsWith('అనువాదం:') ? text : `అనువాదం: ${text}` } })
    })
    await page.route('**/api/analyze', (route) => {
      analyses++
      const posted = route.request().postDataJSON()
      return route.fulfill({ json: { ...fixture(posted.original_request), output_language: posted.output_language } })
    })
    await page.evaluate((data) => {
      localStorage.setItem('briefready:language:v1', JSON.stringify({ ui: 'te', output: 'te' }))
      sessionStorage.setItem('briefready:workspace:v1', JSON.stringify({ request: data.original_request, analysis: data, draft: '', checkedIds: [] }))
    }, { ...fixture(fixtureRequest), output_language: 'en' })
    await page.goto('/#overview')
    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('lang', 'te')
    await expect.poll(() => analyses).toBe(1)
    await page.locator('.header-link').click()
    await expect(page.locator('#client-request')).toHaveValue(`అనువాదం: ${fixtureRequest}`)
  })

  test('translates the request when it is analyzed in another language', async ({ page }) => {
    let analyses = 0
    await page.route('**/api/translate', (route) => {
      const text: string = route.request().postDataJSON().text
      return route.fulfill({ json: { text: text.startsWith('అనువాదం:') ? text : `అనువాదం: ${text}` } })
    })
    await page.route('**/api/analyze', (route) => {
      analyses++
      const posted = route.request().postDataJSON()
      return route.fulfill({ json: { ...fixture(posted.original_request), output_language: posted.output_language } })
    })
    const input = page.locator('#client-request')
    await input.fill(fixtureRequest)
    await page.locator('.language-settings summary').click()
    await page.getByLabel('Language').selectOption('te')
    await expect(input).toHaveValue(`అనువాదం: ${fixtureRequest}`)
    await page.locator('form').getByRole('button', { name: 'అభ్యర్థనను విశ్లేషించండి' }).click()
    await expect(page.locator('.nav-title').first()).toHaveText('అవలోకనం')
    await page.locator('.header-link').click()
    await expect(input).toHaveValue(`అనువాదం: ${fixtureRequest}`)
    expect(analyses).toBe(1)
  })

  test('validates empty and oversized requests and supplies an editable example', async ({ page }) => {
    const input = page.getByRole('textbox', { name: 'Client request' })
    await page.getByRole('button', { name: 'Analyze request' }).click()
    await expect(input).toHaveAttribute('aria-invalid', 'true')
    await expect(input).toBeFocused()
    await input.fill('🚀'.repeat(12_001))
    await expect(page.getByText('12,001 / 12,000 characters')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Analyze request' })).toBeDisabled()
    await page.getByRole('button', { name: 'Use example' }).click()
    await expect(input).toHaveValue(/staff dashboard must display the booking records submitted through the booking form/)
    await expect(input).toHaveValue(/attendance CSV must use the confirmed booking records from the staff dashboard/)
    await expect(input).toHaveValue(/confirm a booking immediately or send it to staff for approval/)
    await expect(page.getByRole('button', { name: 'Analyze request' })).toBeEnabled()
  })

  test('submits exact text, shows loading, and renders classifications, quotations and checklist', async ({ page }) => {
    let complete!: () => void
    const pending = new Promise<void>((resolve) => { complete = resolve })
    await page.route('**/api/analyze', async (route) => {
      await pending
      await route.fulfill({ json: fixture(route.request().postDataJSON().original_request) })
    })
    const source = fixtureRequest.replace('\n', '\r\n')
    await page.getByRole('textbox', { name: 'Client request' }).evaluate((input, value) => {
      const data = new DataTransfer()
      data.setData('text/plain', value)
      input.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
    }, source)
    const submitted = page.waitForRequest('**/api/analyze')
    await page.getByRole('button', { name: 'Analyze request' }).click()
    expect((await submitted).postDataJSON()).toEqual({ original_request: source })
    await expect(page.getByRole('button', { name: 'Analyzing…' })).toBeDisabled()
    await expect(page.getByText('Extracting requirements and checking evidence…')).toBeVisible()
    complete()

    await expect(page.getByRole('heading', { name: 'Project overview' })).toBeVisible()
    await expect(page.getByRole('textbox', { name: 'Client request' })).toHaveCount(0)
    await openSection(page, 'Requirements')
    await expect(page.getByRole('heading', { name: 'Confirmed 1', exact: true })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Unclear 1' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Missing 1' })).toBeVisible()
    expect(await page.locator('.source-text').textContent()).toBe(source)
    expect(await page.locator('blockquote').allTextContents()).toEqual([confirmedQuote, unclearQuote])
    await expect(page.getByText('Unsupported by evidence')).toBeVisible()
    await expect(page.getByText(/No evidence-linked dependencies, conflicts, or missing prerequisites/)).toBeVisible()
    await expect(page.getByText(/Unverified candidate.*Registration dashboard/)).toBeVisible()
    await openSection(page, 'Overview')
    await expect(page.getByRole('heading', { name: 'Unresolved deliverables' })).toBeVisible()
    await expect(page.getByRole('checkbox')).toHaveCount(1)
    const checkbox = page.getByRole('checkbox', { name: 'Venue guide' })
    await checkbox.focus()
    await page.keyboard.press('Space')
    await expect(checkbox).toBeChecked()
    await expect(page.getByText('1/1 complete')).toBeVisible()
  })

  test('keeps the request after a quota error and retries', async ({ page }) => {
    let attempts = 0
    await page.route('**/api/analyze', async (route) => {
      attempts++
      if (attempts === 1) {
        await route.fulfill({ status: 429, json: { detail: { code: 'model_quota', message: 'Test quota' } } })
      } else {
        await route.fulfill({ json: fixture(route.request().postDataJSON().original_request) })
      }
    })
    const input = page.getByRole('textbox', { name: 'Client request' })
    await input.fill(fixtureRequest)
    await page.getByRole('button', { name: 'Analyze request' }).click()
    await expect(page.getByText('Gemini reached its rate or quota limit. Try again later.')).toBeVisible()
    await expect(input).toHaveValue(fixtureRequest)
    await expect(page.getByRole('heading', { name: 'Review requirements' })).toHaveCount(0)
    await page.getByRole('button', { name: 'Retry analysis' }).click()
    await expect(page.getByRole('heading', { name: 'Project overview' })).toBeVisible()
    expect(attempts).toBe(2)
  })

  test('copies questions and a labeled edited brief, restores state on reload, and resets', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await analyzeFixture(page)
    await openSection(page, 'Client Questions')
    await page.getByRole('button', { name: 'Copy questions' }).click()
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(`1. ${question}`)
    await openSection(page, 'Final Brief')
    const draft = page.getByRole('textbox', { name: 'Editable draft' })
    const originalDraft = await draft.inputValue()
    expect(originalDraft).toContain('To be confirmed.')
    expect(originalDraft).toContain(confirmedQuote)

    await draft.fill('User added: suggest a map.')
    await page.getByRole('button', { name: 'Copy brief' }).click()
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toMatch(/^User-edited draft[^\r\n]*\r?\n\r?\nUser added:/)
    await expect(page.locator('blockquote')).toHaveCount(2)
    await openSection(page, 'Overview')
    await page.getByRole('checkbox', { name: 'Venue guide' }).check()
    await page.reload()
    await expect(page.getByRole('checkbox', { name: 'Venue guide' })).toBeChecked()
    await page.getByRole('link', { name: 'Edit request' }).click()
    await expect(page.getByRole('textbox', { name: 'Client request' })).toHaveValue(fixtureRequest)
    await page.getByRole('link', { name: 'Back to workspace' }).click()
    await openSection(page, 'Final Brief')
    await expect(draft).toHaveValue('User added: suggest a map.')
    await page.getByRole('button', { name: 'Reset draft' }).click()
    await expect(draft).toHaveValue(originalDraft)
    await openSection(page, 'Overview')
    await expect(page.getByRole('checkbox', { name: 'Venue guide' })).toBeChecked()

    page.once('dialog', (dialog) => dialog.accept())
    await page.getByRole('button', { name: 'Clear session' }).click()
    await page.reload()
    await expect(page.getByRole('textbox', { name: 'Client request' })).toHaveValue('')
    await expect(page.getByRole('heading', { name: 'Review requirements' })).toHaveCount(0)
    expect(await page.evaluate(() => sessionStorage.getItem('briefready:workspace:v1'))).toBeNull()
  })

  test('keeps the reviewed source separate from changes to the intake form', async ({ page }) => {
    await analyzeFixture(page)
    await page.getByRole('link', { name: 'Edit request' }).click()
    await page.getByRole('textbox', { name: 'Client request' }).fill('A different request')
    await page.getByRole('link', { name: 'Back to workspace' }).click()
    await expect(page.getByText(/This review reflects the last analyzed request/)).toBeVisible()
    expect(await page.locator('.source-text').textContent()).toBe(fixtureRequest)
  })

  test('protects draft edits from re-analysis until replacement is approved', async ({ page }) => {
    await analyzeFixture(page)
    await openSection(page, 'Final Brief')
    const draft = page.getByRole('textbox', { name: 'Editable draft' })
    await draft.fill('Keep my edited plan.')
    await page.getByRole('link', { name: 'Edit request' }).click()
    const input = page.getByRole('textbox', { name: 'Client request' })
    await input.fill('A new request')
    page.once('dialog', (dialog) => dialog.dismiss())
    await page.getByRole('button', { name: 'Analyze request' }).click()
    await expect(page.locator('#draft')).toHaveValue('Keep my edited plan.')
    expect(await page.locator('.source-text').textContent()).toBe(fixtureRequest)
    page.once('dialog', (dialog) => dialog.accept())
    await page.getByRole('button', { name: 'Analyze request' }).click()
    await expect(page.locator('.source-text')).toHaveText('A new request')
    await openSection(page, 'Final Brief')
    await expect(draft).toHaveValue(/# Project brief/)
  })

  test('lays out the source beside requirements on desktop and stacks on mobile', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await analyzeFixture(page)
    await openSection(page, 'Requirements')
    const source = page.getByRole('region', { name: 'Original request' })
    const requirements = page.getByRole('region', { name: 'Requirement classifications' })
    expect((await requirements.boundingBox())!.x).toBeGreaterThan((await source.boundingBox())!.x)
    await page.setViewportSize({ width: 320, height: 760 })
    expect((await requirements.boundingBox())!.y).toBeGreaterThan((await source.boundingBox())!.y)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
    await expect(page.getByRole('textbox', { name: 'Editable draft' })).toHaveCount(0)
    await openSection(page, 'Final Brief')
    await expect(page.getByRole('textbox', { name: 'Editable draft' })).toBeVisible()
  })
})

test('live Gemini through Vite and FastAPI', async ({ page }) => {
  test.skip(process.env.RUN_LIVE_GEMINI !== '1', 'Requires configured Gemini credentials and both local servers')
  test.setTimeout(75_000)
  await page.goto('/')
  const source = 'Deliver a venue guide as a PDF. Our team will provide the venue photos.'
  await page.getByRole('textbox', { name: 'Client request' }).fill(source)
  const response = page.waitForResponse((item) => item.url().endsWith('/api/analyze'))
  await page.getByRole('button', { name: 'Analyze request' }).click()
  expect((await response).status()).toBe(200)
  await openSection(page, 'Requirements')
  await expect(page.getByRole('heading', { name: 'Review requirements' })).toBeVisible()
  expect(await page.locator('.source-text').textContent()).toBe(source)
  const quotes = await page.locator('blockquote').allTextContents()
  expect(quotes.length).toBeGreaterThan(0)
  expect(quotes.every((quote) => source.includes(quote))).toBe(true)
  await openSection(page, 'Final Brief')
  await expect(page.getByRole('textbox', { name: 'Editable draft' })).toHaveValue(/# Project brief/)
})
