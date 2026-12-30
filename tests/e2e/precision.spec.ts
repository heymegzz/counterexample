import { test, expect } from '@playwright/test'
import cases from './exact.json' with { type: 'json' }
import { runner } from './worker'
test('WASM and native execution match independent cell oracles', async ({ page }) => {
  test.setTimeout(180000)
  const run = await runner(page)
  for (const c of cases) {
    const step = (await run(c)).steps[0]
    expect(step.signature, c.id).not.toMatch(/^match$|incompatible/)
    for (const side of ['left', 'right'] as const) {
      const actual = step[side].rows
      if (c.id === 'scaled') expect(Number(actual[0][0])).toBe(Number(c[side][0][0]))
      else expect(actual, c.id).toEqual(c[side])
    }
  }
})
