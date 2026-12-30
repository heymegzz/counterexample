import type { Step, Data } from './types'

export function shrink(
  initial: Step,
  check: (data: Data) => Step | undefined,
  budget = 60,
  simplify = false,
) {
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
  // Use the same evaluator as deletion. Failed assignments, including broken
  // foreign keys, consume a probe but never replace the current witness.
  if (simplify) {
    for (const [name, rows] of Object.entries(steps.at(-1)!.data)) {
      for (const [i, row] of rows.entries()) {
        for (const [key, v] of Object.entries(row)) {
          if (iterations >= budget) return { steps, iterations }
          if (v === null || v === false || v === 0 || v === '' || v === '0') continue
          const next = structuredClone(steps.at(-1)!.data)
          next[name][i][key] =
            typeof v === 'string'
              ? /^-?\d+(\.\d+)?$/.test(v)
                ? '0'
                : ''
              : typeof v === 'boolean'
                ? false
                : 0
          iterations++
          const out = check(next)
          if (out?.signature === initial.signature) steps.push(out)
        }
      }
    }
  }
  return { steps, iterations }
}
