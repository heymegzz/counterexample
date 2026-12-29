import type { Step, Data } from './types'

export function shrink(initial: Step, check: (data: Data) => Step | undefined, budget = 60) {
  const steps = [initial]
  let parts = 2,
    iterations = 0
  while (iterations < budget) {
    const current = steps.at(-1)!.data
    const count = Object.values(current).flat().length
    if (!count) break
    const width = Math.ceil(count / parts)
    let accepted = false
    for (let i = 0; i < count && iterations < budget; i += width) {
      let cursor = 0
      const next = Object.fromEntries(
        Object.entries(current).map(([table, rows]) => [
          table,
          rows.filter(() => {
            const k = cursor++
            return k < i || k >= i + width
          }),
        ]),
      )
      iterations++
      const result = check(next)
      if (result?.signature === initial.signature) {
        steps.push(result)
        parts = Math.max(2, parts - 1)
        accepted = true
        break
      }
    }
    if (!accepted) {
      if (parts >= count) break
      parts = Math.min(count, 2 * parts)
    }
  }
  return { steps, iterations }
}
