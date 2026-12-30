import { test, expect } from '@playwright/test'
import { parse } from 'yaml'
import fs from 'node:fs'
import examples from '../../examples/cases.json' with { type: 'json' }

test('download four artifacts after fresh evaluation and compare their metadata', async ({
  page,
}, info) => {
  await page.goto('/playground?case=' + examples[1].id)
  await page.getByRole('button', { name: 'Replay', exact: true }).click()
  await expect(page.locator('.evidence td')).toHaveText(['100', '200'])
  await page.locator('.tabs button').filter({ hasText: 'Export' }).click()
  const files: Record<string, string> = {}
  for (const kind of ['JSON', 'SQL', 'Pytest', 'dbt']) {
    await page.getByLabel('Export format').selectOption(kind)
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('.evidence button').filter({ hasText: 'Export' }).last().click(),
    ])
    const file = info.outputPath(download.suggestedFilename())
    await download.saveAs(file)
    files[kind] = fs.readFileSync(file, 'utf8')
  }
  const fixture = JSON.parse(files.JSON)
  expect(fixture.data.payments).toHaveLength(2)
  expect(files.Pytest).toContain('def test_')
  expect(files.SQL).toContain('ROLLBACK')
  const model = parse(files.dbt).unit_tests[0]
  expect(model.given[1].rows).toEqual(fixture.data.payments)
  expect(Number(model.expect.rows[0].revenue)).toBe(100)
  expect(model.description).toContain(fixture.reference)
})
