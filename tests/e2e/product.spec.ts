import { test, expect } from '@playwright/test'
import cases from '../../examples/cases.json' with { type: 'json' }
import fs from 'node:fs'

test('disclose the joined customer, run and reduce, export then replay', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  const compare = page.locator('.demofoot button').last()
  await expect(compare).toBeVisible()
  await page.locator('.pitch button').click()
  await expect(page.locator('.reveal')).toContainText('Missing')
  await page.locator('.reveal a').click()
  await expect(page.locator('.cm-editor')).toHaveCount(3)
  await page.locator('.pagehead select').selectOption(cases[1].id)
  await page.getByRole('button', { name: /Run tests/ }).click()
  await expect(page.locator('.evidence h3')).toContainText('Counterexample')
  await expect(page.locator('.evidence td')).toHaveText(['100', '200'])
  await page.getByText('Reduction', { exact: true }).click()
  await expect(page.locator('.evidence')).toContainText(/3 rows/)
  await page.getByText('Export', { exact: true }).first().click()
  const download = page.waitForEvent('download')
  await page.locator('.evidence button').filter({ hasText: 'Export' }).last().click()
  const path = await (await download).path()
  const fixture = JSON.parse(fs.readFileSync(path, 'utf8'))
  expect(fixture.data.payments.length).toBe(2)
  await page
    .locator('input[type=file]')
    .first()
    .setInputFiles({
      name: 'sample.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(fixture)),
    })
  await page.getByRole('button', { name: 'Replay', exact: true }).click()
  await expect(page.locator('.evidence td')).toHaveText(['100', '200'])
  await page.goto('/history')
  await expect(page.locator('.log').first()).toBeVisible()
  await page.goto('/benchmarks')
  await expect(page.locator('meter')).toHaveCount(8)
  expect(errors).toEqual([])
})

test('cancel and recover, edit identical SQL and reject mutation', async ({ page }) => {
  await page.goto('/playground?case=' + cases[1].id)
  const editor = page.locator('.cm-content').last()
  await editor.fill(cases[1].reference)
  await page.getByLabel('budget').fill('100')
  await page.locator('.pagehead .primary').click()
  await expect(page.getByRole('status').filter({ hasText: /DuckDB/ })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('pre[role=alert]')).toContainText('Cancelled')
  await page.getByLabel('budget').fill('3')
  await page.keyboard.press('Control+Enter')
  await expect(page.locator('.evidence')).toContainText(/No differences/)
  await editor.fill('DELETE FROM orders')
  await page.keyboard.press('Control+Enter')
  await expect(page.locator('pre[role=alert]')).toContainText(/SELECT/)
  await page.goto('/playground')
  await expect(page.locator('.cm-content').last()).toContainText('DELETE')
})

test('mobile, dark preference and backend outage', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.route('**/api/v1/**', (r) => r.abort())
  for (const url of [
    '/',
    '/playground',
    '/benchmarks',
    '/docs',
    '/docs/algorithms',
    '/examples',
    '/history',
    '/settings',
  ]) {
    await page.goto(url)
    await expect(page.locator('h1,h2').first()).toBeVisible()
    if (url === '/') {
      await expect(page.locator('.totals')).toContainText('1,000')
      await page.getByLabel('Toggle theme').click()
    }
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
  }
})
