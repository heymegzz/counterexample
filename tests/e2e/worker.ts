import type { Page } from '@playwright/test'
import examples from '../../examples/cases.json' with { type: 'json' }
import type { Report } from '../../packages/browser-engine/types'
export async function runner(page: Page) {
  await page.goto('/playground?case=' + examples[1].id)
  const started = page.waitForEvent('worker')
  await page.getByRole('button', { name: 'Replay', exact: true }).click()
  const url = (await started).url()
  await page.locator('.evidence h3').waitFor()
  return async (input: object, replay = true): Promise<Report> =>
    page.evaluate(
      ({ url, config, replay }) =>
        new Promise<Report>((resolve, reject) => {
          const worker = new Worker(url, { type: 'module' })
          const deadline = setTimeout(() => {
            worker.terminate()
            reject(Error('Worker deadline'))
          }, 25000)
          worker.onmessage = ({ data }) => {
            if (data.progress) return
            clearTimeout(deadline)
            worker.terminate()
            if (data.error) reject(Error(data.error))
            else resolve(data.report)
          }
          worker.postMessage({ config, replay })
        }),
      {
        url,
        config: {
          id: 'oracle',
          title: 'Runtime contract',
          budget: 12,
          seed: 42,
          rows: 4,
          ...input,
        },
        replay,
      },
    )
}
