import { test, expect } from '@playwright/test'
import examples from '../../examples/cases.json' with { type: 'json' }

test('discover an unsupplied case offline and regenerate it from history', async ({ page }) => {
  await page.route('**/api/v1/**', (r) => r.abort())
  await page.goto('/')
  await page.locator('.fresh button').click()
  const found = page.locator('.generated')
  await expect(found).toContainText('Counterexample')
  const witness = await found.locator('td').allTextContents()
  expect(witness.length).toBeGreaterThan(0)
  await found.locator('a').click()
  await page.locator('.log').first().click()
  await expect(page.getByLabel('seed', { exact: true })).toHaveValue('42')
  await page.getByRole('button', { name: /Run tests/ }).click()
  await expect(page.locator('.evidence h3')).toContainText('Counterexample')
  await page.getByText('Reduction', { exact: true }).click()
  await page.getByRole('button', { name: 'Replay selected step' }).click()
  await expect(page.locator('.evidence [role=status]')).toContainText('Verified step')
  await expect(page.locator('.evidence td')).toHaveText(
    witness.map((x) => (x === 'null' ? 'NULL' : x)),
  )
})

test('apply an edit to the fixture, detect no remaining difference and validate malformed JSON', async ({
  page,
}) => {
  await page.goto('/playground?case=' + examples[1].id)
  await page.getByRole('button', { name: 'Data', exact: true }).click()
  await page.locator('.fixture-edit button').first().click()
  const input = page.locator('.fixture-edit textarea')
  const original = JSON.parse(await input.inputValue())
  await input.fill('{}')
  await page.locator('.fixture-edit button').first().click()
  await expect(page.locator('.fixture-edit [role=alert]')).toBeVisible()
  const [key] = Object.keys(original).filter((k) => original[k].length === 2)
  original[key].pop()
  await input.fill(JSON.stringify(original))
  await page.locator('.fixture-edit button').first().click()
  await page.getByRole('button', { name: 'Replay', exact: true }).click()
  await expect(page.locator('.evidence h3')).toContainText('No differences')
  await page
    .locator('input[type=file]')
    .first()
    .setInputFiles({
      name: 'bad.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{"data":{},"candidate":null}'),
    })
  await expect(page.locator('pre[role=alert]')).toContainText('fixture')
})

test('same candidate, separate ordered and unordered contracts', async ({ page }) => {
  await page.goto('/playground?case=' + examples[13].id)
  const ordered = page.locator('.params input[type=checkbox]').first()
  await ordered.uncheck()
  const replay = page.getByRole('button', { name: 'Replay', exact: true })
  await replay.click()
  await expect(page.locator('.evidence h3')).toContainText('No differences')
  await ordered.check()
  await replay.click()
  await expect(page.locator('.evidence h3')).toContainText('Counterexample')
})
