import { expect, test } from '@playwright/test'
import type { Brief, Requirement } from '../src/brief.generated'
import type { Comparison, TwinOption } from '../src/scope.generated'
import { compareRequirements, compareScopeVersions } from '../src/scope-change'
import { MAX_SCOPE_VERSIONS, restoreScopeVersions, saveScopeVersion } from '../src/scope-versions'
import { optionId, type ScopeState } from '../src/scope'

function req(id: string, description: string, quote = description, status: Requirement['status'] = 'Confirmed'): Requirement {
  return { id, description, kind: 'feature', status, evidence: [{ quote }] }
}

const baseline = [req('same', 'Public event calendar'), req('old', 'PDF program export'),
  req('format', 'Email receipts', 'Send email receipts weekly.'), req('ambiguous', 'Staff workspace', 'Staff need access.')]
const revised = [req('amb-1', 'Staff dashboard', 'Staff need access.', 'Unclear'),
  req('amb-2', 'Staff approval queue', 'Staff need access.', 'Unclear'),
  req('new', 'Partner webhook integration', undefined, 'Unclear'),
  req('format-v2', 'Email receipts', 'Send email receipts daily.'), baseline[0]]

function analysis(requirements: Requirement[], original_request = requirements.flatMap((r) => r.evidence.map((e) => e.quote)).join('\n')): Brief {
  return {
    original_request, requirements, decisions: [], questions: [], deliverables: [], interpretations: [],
  }
}

test('matches stable and changed IDs without guessing ambiguous pairs', () => {
  const changes = compareRequirements(baseline, revised)
  expect(changes.map((item) => item.type)).toEqual(['Added', 'Removed', 'Modified', 'Unchanged', 'Uncertain match'])
  expect(changes.find((r) => r.type === 'Modified')).toMatchObject({ before: { id: 'format' }, after: { id: 'format-v2' } })
  expect(changes.find((r) => r.type === 'Uncertain match')?.candidates?.map(({ id }) => id)).toEqual(['amb-1', 'amb-2'])
  expect(compareRequirements(baseline, [...baseline].reverse()).every((r) => r.type === 'Unchanged')).toBe(true)
  expect(compareRequirements(baseline, revised, [['ambiguous', 'amb-2']]).find((r) => r.after?.id === 'amb-2')?.type).toBe('Modified')
  expect(compareRequirements([req('a', 'Confirm the feature details', 'First quote', 'Unclear')],
    [req('b', 'Confirm the feature details', 'Different quote', 'Unclear')]).map((r) => r.type)).toEqual(['Added', 'Removed'])
})

test('does not count unmatched translated text as a scope addition or removal', () => {
  const left = [req('en', 'Workshop booking form', 'Build the booking form.'), req('unmatched', 'Printed receipt')]
  const right = [req('hi', 'कार्यशाला बुकिंग फ़ॉर्म', 'Build the booking form.'), req('unknown', 'रसीद')]
  const changes = compareRequirements(left, right, [], true)
  expect(changes.every((item) => item.type === 'Uncertain match')).toBe(true)
  expect(changes.find((item) => item.before?.id === 'en')?.candidates).toEqual([right[0]])
})

test('retains the immutable original baseline, deduplicates, and drops corrupted saved data', () => {
  const noConfirmation = saveScopeVersion([], analysis([revised[0]]))
  expect(noConfirmation.versions).toHaveLength(0)
  const original = analysis([...baseline])
  const first = saveScopeVersion([], original)
  expect(first.version).toBe(1)
  original.requirements[0] = req('hijack', 'Changed live object')
  expect(first.versions[0].brief.requirements[0].id).toBe('same')
  expect(saveScopeVersion(first.versions, analysis([...baseline].reverse())).versions).toBe(first.versions)
  let versions = first.versions
  for (let index = 0; index < MAX_SCOPE_VERSIONS + 2; index++) {
    versions = saveScopeVersion(versions, analysis([req(`new-${index}`, `New request ${index}`)])).versions
  }
  expect(versions).toHaveLength(MAX_SCOPE_VERSIONS)
  expect(versions[0].number).toBe(1)
  expect(versions.at(-1)?.number).toBe(MAX_SCOPE_VERSIONS + 3)
  expect(restoreScopeVersions(JSON.parse(JSON.stringify(versions)))).toEqual(versions)
  const bad = { ...versions[1], brief: { ...versions[1].brief, original_request: 'An unrelated source' } }
  expect(restoreScopeVersions([versions[0], bad, versions[2]]).map((v) => v.number)).toEqual([1, versions[2].number])
  expect(restoreScopeVersions([null, versions[1]])).toEqual([])
  const largeQuote = 'X'.repeat(12_000)
  const tooLarge = analysis(Array.from({ length: 40 }, (_, index) => ({
    ...req(`large-${index}`, `Long requirement ${index}`, largeQuote), evidence: [{ quote: largeQuote }, { quote: largeQuote }],
  })), largeQuote)
  expect(saveScopeVersion(versions, tooLarge).versions).toBe(versions)
})

test('compares only recorded technical inventories and separates proposed deliverables from approvals', () => {
  const brief = analysis([req('receipt', 'Receipt workflow')])
  brief.decisions = [{ id: 'delivery', description: 'Receipt workflow', requirement_ids: ['receipt'], weight: 1, resolution: null }]
  function scope(title: string, approvedDeliverables: string[], technical_components: TwinOption['technical_components']): ScopeState {
    const selected: TwinOption = { title, workflow: ['Receive request', title], preview: [], hypothetical_features: [],
      hypothetical_deliverables: [...approvedDeliverables, 'Unapproved mailing list'], technical_components }
    const comparison: Comparison = {
      decision_id: 'delivery', requirement_id: 'receipt', evidence_requirement_id: 'receipt',
      evidence: { quote: 'Receipt workflow' }, uncertainty: 'Delivery varies.', functional_difference: 'Different delivery method.',
      question: 'Which method?', options: [selected, { ...selected, title: 'Alternative' }],
    }
    return {
      result: { status: 'ready', comparison },
      records: [{ comparison, choice: 'A', optionId: optionId(comparison, 'A'), note: 'Confirmed by client',
        recordedAt: '2026-12-12T08:30:00Z', approvedDeliverables }],
    }
  }
  const a = scope('Old flow', ['PDF receipt'], [
    { name: 'Receipt worker', category: 'backend', responsibility: 'Generate PDF' },
    { name: 'PDF store', category: 'storage', responsibility: 'Store PDFs' },
  ])
  const b = scope('New flow', ['Email receipt'], [
    { name: 'receipt worker', category: 'backend', responsibility: 'Generate mail body' },
    { name: 'Email provider', category: 'integration', responsibility: 'Send receipt' },
  ])
  b.records![0].comparison.options[0].hypothetical_deliverables.push('Proposed newsletter')
  const base = saveScopeVersion([], brief, a).versions
  const saved = saveScopeVersion(base, brief, b).versions
  const diff = compareScopeVersions(saved[0], saved[1])
  expect(diff.scoreAvailable).toBe(true)
  expect(diff.technical).toMatchObject({ baselinePoints: 6, revisedPoints: 7 })
  expect(diff.technical?.rows.map(({ change }) => change)).toEqual(['Changed responsibilities', 'Removed', 'Added'])
  expect(diff.addedDeliverables).toEqual([{ name: 'Email receipt', status: 'Client approved' }])
  expect(diff.removedDeliverables.map(({ name }) => name)).toEqual(['PDF receipt'])
  expect(diff.pending).toEqual(['Proposed newsletter'])
  const partial = compareScopeVersions(saved[0], { ...saved[1], scope: undefined })
  expect(partial.scoreAvailable).toBe(false)
  expect(partial.technical).toBeUndefined()
})

test('saves and compares versions across re-analysis, refresh and API failure without comparing via Gemini', async ({ page }) => {
  test.skip(process.env.RUN_LIVE_GEMINI === '1', 'Scope Changes browser regression uses controlled API fixtures')
  let analyses = 0
  let twinRequests = 0
  const old = analysis(baseline)
  const next = analysis(revised)
  next.relationships = [{
    type: 'requires', certainty: 'supported', source_requirement_id: 'new', target_requirement_id: 'format-v2',
    source_evidence: { quote: 'Partner webhook integration' }, target_evidence: { quote: 'Send email receipts daily.' },
  }]
  await page.route('**/api/health', (route) => route.fulfill({ json: { status: 'ok' } }))
  await page.route('**/api/scope-twin', (route) => {
    twinRequests++
    return route.fulfill({ status: 500 })
  })
  await page.route('**/api/analyze', (route) => {
    analyses++
    const { original_request } = route.request().postDataJSON()
    return analyses < 3 ? route.fulfill({ json: { ...(analyses === 1 ? old : next), original_request } })
      : route.fulfill({ status: 502, json: { detail: { code: 'model_unavailable' } } })
  })
  const openChanges = () => page.getByRole('navigation', { name: 'Analysis workspace' }).getByRole('link', { name: 'Scope Changes' }).click()
  const analyze = async (source: string) => {
    await page.getByRole('textbox', { name: 'Client request' }).fill(source)
    await page.getByRole('button', { name: 'Analyze request' }).click()
  }
  await page.goto('/')
  await analyze(old.original_request)
  await openChanges()
  await expect(page.getByText(/No baseline saved/)).toBeVisible()
  await page.getByRole('button', { name: 'Save confirmed baseline' }).click()
  await expect(page.getByText('Saved version 1 as the original baseline.')).toBeVisible()
  await expect(page.getByRole('group', { name: 'Project status' }).getByRole('link', { name: '1 saved version' })).toBeVisible()
  await page.getByRole('button', { name: 'Preview current scope' }).click()
  await expect(page.getByText(/Previewing the current workspace/)).toBeVisible()
  await expect(page.getByLabel('Requirement change counts').locator('.stat-value')).toHaveText(['0', '0', '0', '4', '0'])
  await expect(page.getByLabel('Baseline version').locator('option')).toHaveCount(1)
  await page.getByRole('button', { name: 'Return to saved versions' }).click()
  await expect(page.getByLabel('Requirement change counts')).toHaveCount(0)
  await page.getByRole('button', { name: 'Save current scope version' }).click()
  await expect(page.getByText('This scope is already saved as version 1.')).toBeVisible()
  await page.getByRole('link', { name: 'Edit request' }).click()
  await analyze(next.original_request)
  await openChanges()
  const changes = page.getByRole('region', { name: 'Scope Changes' })
  await expect(changes.getByText('Version 1 · Original baseline', { exact: false })).toBeVisible()
  await expect(page.getByLabel('Revised version')).toHaveValue('2')
  await expect(page.getByRole('group', { name: 'Project status' }).getByRole('link', { name: '2 saved versions' })).toBeVisible()
  const counts = changes.getByLabel('Requirement change counts')
  await expect(counts.locator('.stat-value')).toHaveText(['1', '1', '1', '1', '1'])
  await expect(changes.getByText(/This proposed requirement may add work/)).toBeVisible()
  await expect(changes.getByText(/Relative complexity unavailable/)).toBeVisible()
  await expect(changes.getByRole('region', { name: 'Relevant dependencies and prerequisites' }))
    .toContainText('Partner webhook integration requires Email receipts')
  await expect(changes.getByRole('list', { name: 'Relationship changes' })).toContainText('Added link')
  await page.reload()
  await expect(page.getByLabel('Baseline version')).toHaveValue('1')
  await expect(page.getByLabel('Revised version')).toHaveValue('2')
  await page.getByLabel('Revised version').selectOption('1')
  await expect(counts.locator('.stat-value')).toHaveText(['0', '0', '0', '4', '0'])
  await page.getByLabel('Revised version').selectOption('2')
  expect(analyses).toBe(2)
  expect(twinRequests).toBe(0)
  await page.getByRole('link', { name: 'Edit request' }).click()
  await analyze(next.original_request + '\nAdd a failed revision.')
  await expect(page.getByText(/Gemini is temporarily unavailable/)).toBeVisible()
  await page.getByRole('link', { name: 'Back to workspace' }).click()
  await openChanges()
  await expect(page.getByLabel('Baseline version')).toHaveValue('1')
  await expect(page.getByLabel('Revised version')).toHaveValue('2')
  await page.setViewportSize({ width: 320, height: 740 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: 'Clear session' }).click()
  await expect(page.getByRole('textbox', { name: 'Client request' })).toHaveValue('')
  expect(await page.evaluate(() => sessionStorage.getItem('briefready:workspace:v1'))).toBeNull()
})
