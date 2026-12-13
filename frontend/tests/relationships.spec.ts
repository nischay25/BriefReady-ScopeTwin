import { expect, test } from '@playwright/test'
import type { Brief, RequirementRelationship } from '../src/brief.generated'
import { rankQuestions } from '../src/questions'
import { dependencyIndex, downstreamPaths, validatedRelationships } from '../src/relationships'

const lines = {
  approval: 'Staff approval rules must be decided.',
  queue: 'The review queue uses the staff approval rules.',
  receipt: 'Receipts depend on the review queue and approval rules.',
  design: 'Confirm the page colors.',
  immediate: 'Confirm each booking instantly.',
  hold: 'Hold bookings until staff approve.',
}

function fixture(): Brief {
  const requirements: Brief['requirements'] = Object.entries(lines).map(([id, quote]) => ({
    id, description: id, status: 'Unclear', evidence: [{ quote }],
  }))
  requirements.push({ id: 'owner', description: 'Sign-off owner', status: 'Missing', review_reason: 'missing', evidence: [] })
  return {
    original_request: Object.values(lines).join('\n'), requirements, interpretations: [], deliverables: [],
    decisions: ['approval', 'queue', 'design', 'owner'].map((id) => ({
      id, description: id, requirement_ids: [id], resolution: null, weight: 1,
    })).concat([{ id: 'conflict', description: 'Booking timing', requirement_ids: ['immediate', 'hold'], resolution: null, weight: 1 }]),
    questions: [
      { id: 'a-design', prompt: 'Which page colors should we use?', decision_ids: ['design'] },
      { id: 'z-approval', prompt: 'What are the approval rules?', decision_ids: ['approval'], conditional_decision_ids: ['design'] },
    ],
    relationships: [],
  }
}

function link(source: keyof typeof lines, target: keyof typeof lines): RequirementRelationship {
  return {
    type: 'requires', certainty: 'supported', source_requirement_id: source, target_requirement_id: target,
    source_evidence: { quote: lines[source] }, target_evidence: { quote: lines[target] },
  }
}

test('deduplicates downstream work and keeps dependency benefits separate from direct coverage', () => {
  const brief = fixture()
  const queue = link('queue', 'approval')
  const receipt = link('receipt', 'queue')
  brief.relationships = [queue, queue, receipt, link('receipt', 'approval'),
    { ...queue, target_requirement_id: 'invalid' },
    { ...queue, source_evidence: { quote: lines.design } }]
  expect(validatedRelationships(brief)).toHaveLength(3)
  const ranking = rankQuestions(brief).ranking
  expect(ranking[0]).toMatchObject({
    id: 'z-approval', gain: 3, blockerBonus: 2, blockedRequirements: ['queue', 'receipt'],
    newlyCovered: ['approval'], conditional: ['design'],
  })
  expect(ranking.find(({ id }) => id === 'decision:queue')).toMatchObject({ gain: 1, newlyCovered: ['queue'] })
  expect(rankQuestions(brief).ranking).toEqual(ranking)
  expect(rankQuestions(brief, { approval: 1 }).ranking.find(({ id }) => id === 'z-approval')?.blockerBonus).toBe(0)
  brief.decisions.find(({ id }) => id === 'approval')!.resolution = 'Client supplied rules'
  const updated = rankQuestions(brief).ranking
  expect(updated.some(({ id }) => id === 'z-approval')).toBe(false)
  expect(updated.find(({ id }) => id === 'decision:queue')?.newlyCovered).toEqual(['queue'])
})

test('terminates a dependency cycle and skips circular priority points', () => {
  const brief = fixture()
  brief.relationships = [link('queue', 'approval'), link('approval', 'queue')]
  const { cyclic, downstream } = dependencyIndex(validatedRelationships(brief))
  expect([...cyclic].sort()).toEqual(['approval', 'queue'])
  expect(downstream('approval')).toEqual([])
  expect([...downstreamPaths(validatedRelationships(brief), 'approval').keys()]).toEqual(['queue'])
  expect(rankQuestions(brief).ranking.every(({ blockerBonus }) => blockerBonus === 0)).toBe(true)
})

test('shows the exact evidence for each step in a downstream path', async ({ page }) => {
  test.skip(process.env.RUN_LIVE_GEMINI === '1', 'Path rendering uses a mocked analysis')
  const brief = fixture()
  brief.relationships = [link('queue', 'approval'), link('receipt', 'queue')]
  await page.route('**/api/health', (route) => route.fulfill({ json: { status: 'ok' } }))
  await page.route('**/api/analyze', (route) => route.fulfill({ json: brief }))
  await page.goto('/')
  await page.getByRole('textbox', { name: 'Client request' }).fill(brief.original_request)
  await page.getByRole('button', { name: 'Analyze request' }).click()
  await page.getByRole('navigation', { name: 'Analysis workspace' }).getByRole('link', { name: 'Relationships', exact: true }).click()
  const panel = page.getByRole('region', { name: 'Dependency map', exact: true })
  await panel.getByLabel('Choose a requirement').selectOption('approval')
  const path = panel.locator('details').filter({ has: page.locator('summary').filter({ hasText: /^receipt$/ }) })
  await path.locator('summary').click()
  await expect(path.getByText('approval → queue → receipt', { exact: true })).toBeVisible()
  await expect(path.getByText(lines.queue, { exact: true }).first()).toBeVisible()
  await expect(path.getByText(lines.receipt, { exact: true })).toBeVisible()
  await expect(panel.getByText('What are the approval rules?', { exact: true })).toBeVisible()
})

test('shows relationship evidence and preserves the review after a failed re-analysis', async ({ page }) => {
  test.skip(process.env.RUN_LIVE_GEMINI === '1', 'Browser relationship test uses a mocked API')
  const brief = fixture()
  brief.relationships = [
    link('queue', 'approval'), link('approval', 'queue'),
    { ...link('immediate', 'hold'), type: 'contradicts', decision_id: 'conflict' },
    { ...link('receipt', 'queue'), type: 'missing_prerequisite', target_requirement_id: 'owner',
      target_evidence: null, decision_id: 'owner' },
  ]
  let attempt = 0
  await page.route('**/api/health', (route) => route.fulfill({ json: { status: 'ok' } }))
  await page.route('**/api/analyze', (route) => {
    attempt++
    return attempt === 1 ? route.fulfill({ json: brief }) : route.fulfill({
      status: 502, json: { detail: { code: 'model_unavailable' } },
    })
  })
  const nav = page.getByRole('navigation', { name: 'Analysis workspace' })
  await page.goto('/')
  await page.getByRole('textbox', { name: 'Client request' }).fill(brief.original_request)
  await page.getByRole('button', { name: 'Analyze request' }).click()
  await nav.getByRole('link', { name: 'Requirements', exact: true }).click()
  const panel = page.getByRole('region', { name: 'Dependencies and conflicts' })
  await expect(panel.getByText('Confirmed contradiction')).toBeVisible()
  await expect(panel.getByText(lines.immediate, { exact: true })).toBeVisible()
  await expect(panel.getByText(lines.hold, { exact: true })).toBeVisible()
  await expect(panel.getByText('Missing prerequisite', { exact: true })).toBeVisible()
  await expect(panel.getByText(/depend on each other/)).toBeVisible()
  await nav.getByRole('link', { name: 'Relationships', exact: true }).click()
  const explorer = page.getByRole('region', { name: 'Dependency map', exact: true })
  const network = explorer.getByRole('region', { name: 'All connected requirements' })
  await expect(network.getByRole('button')).toHaveCount(6)
  await explorer.getByRole('button', { name: 'Conflicts only' }).click()
  await expect(network.getByRole('button')).toHaveCount(2)
  await network.getByRole('button', { name: 'immediate · Unclear' }).click()
  await expect(explorer.getByLabel('Choose a requirement')).toHaveValue('immediate')
  await explorer.getByRole('button', { name: 'Selected requirement', exact: true }).click()
  await explorer.getByLabel('Choose a requirement').selectOption('immediate')
  await expect(explorer.getByText(lines.immediate, { exact: true })).toBeVisible()
  const graph = explorer.getByRole('group', { name: 'Visual dependency graph' })
  await expect(graph.getByText(/Conflicts with/)).toBeVisible()
  await graph.getByRole('button', { name: 'hold', exact: true }).click()
  await expect(explorer.getByLabel('Choose a requirement')).toHaveValue('hold')
  await expect(explorer.getByText(lines.hold, { exact: true })).toBeVisible()
  await expect(explorer.getByRole('link', { name: 'Review client questions' })).toHaveAttribute('href', '#questions-title')
  await page.setViewportSize({ width: 375, height: 812 })
  await explorer.getByRole('button', { name: 'All connections' }).click()
  await expect(network).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375)
  expect(attempt).toBe(1)
  await page.setViewportSize({ width: 1280, height: 800 })
  await nav.getByRole('link', { name: 'Client Questions' }).click()
  await expect(page.getByText(/Priority boost \+1/)).toBeVisible()
  await page.getByRole('link', { name: 'Edit request' }).click()
  await page.getByRole('button', { name: 'Analyze request' }).click()
  await expect(page.getByText(/Gemini is temporarily unavailable/)).toBeVisible()
  await page.getByRole('link', { name: 'Back to workspace' }).click()
  await nav.getByRole('link', { name: 'Requirements', exact: true }).click()
  await expect(panel.getByText('Confirmed contradiction')).toBeVisible()
  await page.reload()
  await expect(panel.getByText('Missing prerequisite', { exact: true })).toBeVisible()
})
