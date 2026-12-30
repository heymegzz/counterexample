import { test, expect } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import examples from '../../examples/cases.json' with { type: 'json' }

test('moving a payment removes the joined discrepancy and preserves sourced values', async ({
  page,
}) => {
  await page.goto('/')
  await expect(page.locator('.totals strong')).toHaveText(['₹1,000', '₹1,000'])
  await page.locator('.pitch button').click()
  await expect(page.locator('.reveal')).toContainText('Missing')
  expect((await page.locator('.tracebutton > svg').boundingBox())!.width).toBeGreaterThan(200)
  await page.locator('.tracebutton').click()
  await expect(page.locator('.reveal')).toContainText('Retained')
  await expect(page.locator('.totals strong')).toHaveText(['₹1,000', '₹1,000'])
  await page.locator('.reveal a').click()
  await page.getByRole('button', { name: 'Replay', exact: true }).click()
  await expect(page.locator('.evidence')).toContainText('No differences')
  await page.getByRole('button', { name: 'Relations', exact: true }).click()
  await expect(page.locator('.connector')).toContainText('orders.id')
  await page.getByRole('button', { name: 'Data', exact: true }).click()
  await expect(page.locator('.fixture-edit tr').last()).toContainText('200')
})
test('palette supports keyboard search and charts rewind measured prefixes', async ({ page }) => {
  await page.goto('/examples')
  await expect(page.locator('dialog')).not.toBeVisible()
  await page.keyboard.press('Control+k')
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.getByRole('combobox').fill(examples[1].title)
  await page.keyboard.press('Enter')
  await expect(page.locator('.pagehead select')).toHaveValue(examples[1].id)
  await page.goto('/benchmarks')
  const range = page.getByRole('slider')
  const before = await page.locator('.measure strong').innerText()
  await range.press('Home')
  await expect(range).toHaveValue('1')
  await expect(page.locator('.measure strong')).not.toHaveText(before)
  await range.press('End')
  await expect(page.locator('.measure strong')).toHaveText(before)
})
test('invariant and metamorphic runs apply distinct contracts', async ({ page }) => {
  await page.goto('/playground?case=' + examples[1].id)
  const mode = page.locator('.params select').first()
  await mode.selectOption({ index: 1 })
  await page.getByLabel('Expected property').selectOption({ index: 2 })
  await page.getByLabel('Expected value').fill('10')
  await page.getByRole('button', { name: 'Replay', exact: true }).click()
  await expect(page.locator('.evidence')).toContainText('violation')
  await mode.selectOption({ index: 2 })
  await page.getByRole('button', { name: 'Replay', exact: true }).click()
  await expect(page.locator('.evidence')).toContainText('No differences')
})
test('reject invalid budget and recover from worker deadline', async ({ page }) => {
  await page.goto('/playground?case=' + examples[1].id)
  await page.getByLabel('budget').fill('0')
  await page.keyboard.press('Control+Enter')
  await expect(page.locator('pre[role=alert]')).toContainText('100')
  await page.getByLabel('budget').fill('5')
  await page.route(
    '**/*.wasm',
    async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 27000))
      await route.abort().catch(() => {})
    },
    { times: 1 },
  )
  await page.keyboard.press('Control+Enter')
  await expect(page.locator('pre[role=alert]')).toContainText(/deadline/, { timeout: 32000 })
  await page.keyboard.press('Control+Enter')
  await expect(page.locator('.evidence td')).toHaveText(['100', '200'])
})
test('automated accessibility checks across the primary views', async ({ page }) => {
  for (const route of ['/', '/playground', '/examples', '/benchmarks', '/docs', '/settings']) {
    await page.goto(route)
    await page.waitForSelector('h1,h2')
    if (route === '/') await expect(page.locator('.totals')).toContainText('1,000')
    const audit = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze()
    expect(audit.violations.map((v) => [route, v.id, v.nodes.map((n) => n.target)])).toEqual([])
  }
})
