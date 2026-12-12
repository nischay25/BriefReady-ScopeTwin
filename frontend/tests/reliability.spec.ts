import { expect, test } from '@playwright/test'
import { SESSION_KEY } from '../src/workspace'

test.skip(process.env.RUN_LIVE_GEMINI === '1', 'Reliability browser tests use mocked API responses')

test('protects corrupted storage until the user clears it', async ({ page }) => {
  await page.addInitScript((key) => {
    if (sessionStorage.getItem('seeded')) return
    sessionStorage.setItem('seeded', 'yes')
    sessionStorage.setItem(key, '{"broken":')
  }, SESSION_KEY)
  await page.goto('/')
  await expect(page.getByRole('alert').filter({ hasText: 'saved session could not be read' })).toBeVisible()
  await page.getByRole('textbox', { name: 'Client request' }).fill('Build a library page.')
  expect(await page.evaluate((key) => sessionStorage.getItem(key), SESSION_KEY)).toBe('{"broken":')
  page.once('dialog', (dialog) => void dialog.accept())
  await page.getByRole('button', { name: 'Clear session' }).click()
  await expect.poll(() => page.evaluate((key) => sessionStorage.getItem(key), SESSION_KEY)).toBeNull()
})

test('recovers orphaned edits and preserves them through a gateway timeout and refresh', async ({ page }) => {
  const requestText = 'Create a library events page.'
  await page.addInitScript(({ key, request }) => {
    if (sessionStorage.getItem(key)) return
    sessionStorage.setItem(key, JSON.stringify({ request, analysis: { malformed: true }, draft: 'Keep the launch notes.' }))
  }, { key: SESSION_KEY, request: requestText })
  let attempts = 0
  await page.route('**/api/analyze', (route) => {
    attempts += 1
    return route.fulfill({ status: 504, body: 'Gateway Timeout' })
  })
  await page.goto('/')
  const request = page.getByRole('textbox', { name: 'Client request' })
  const draft = page.getByRole('textbox', { name: /Recovered draft/ })
  await expect(request).toHaveValue(requestText)
  await expect(draft).toHaveValue('Keep the launch notes.')
  page.once('dialog', (dialog) => void dialog.accept())
  await page.getByRole('button', { name: 'Analyze request' }).click()
  await expect(page.getByRole('alert').filter({ hasText: 'Analysis did not complete' })).toContainText('could not respond in time')
  await page.reload()
  await expect(request).toHaveValue(requestText)
  await expect(draft).toHaveValue('Keep the launch notes.')
  expect(attempts).toBe(1)
})
