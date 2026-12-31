import type { Step, Data, Config } from './types'
import type { Table } from './schema'
import { fingerprint } from './diagnosis'
import { Decimal } from './exact.ts'

export function shrink(
  initial: Step,
  check: (data: Data) => Step | undefined,
  model: Table[],
  config: Config,
  progress: (label: string) => void,
) {
  const budget = config.probes ?? 60
  if (!Number.isInteger(budget) || budget < 1 || budget > 100)
    throw Error('Set 1–100 reduction probes')
  const start = performance.now(),
    steps = [initial],
    probes: string[] = []
  const seen = new Set([JSON.stringify(initial.data)])
  const contract = fingerprint(initial, model)
  let parts = 2,
    iterations = 0,
    attempts = 0,
    complete = false
  function size(d: Data) {
    return Object.values(d).flat().length
  }
  function available() {
    return iterations < budget && attempts < budget * 3 && performance.now() - start < 6000
  }
  function probe(data: Data, label: string) {
    attempts++
    const key = JSON.stringify(data)
    if (seen.has(key)) {
      probes.push(label + ' · duplicate')
      return false
    }
    seen.add(key)
    progress('Reducing · probe ' + ++iterations + ' of ' + budget)
    const next = check(data)
    if (!next) {
      probes.push(label + ' · invalid fixture or precondition')
      return false
    }
    if (fingerprint(next, model) !== contract) {
      probes.push(
        label +
          ' · ' +
          (next.signature === initial.signature ? 'failure evidence changed' : next.signature),
      )
      return false
    }
    next.change = label
    steps.push(next)
    probes.push(label + ' · retained')
    return true
  }
  // Parent deletion needs a valid complement. Propagate only references
  // that actually lost a parent. Never repair an invalid input by disabling keys.
  while (available()) {
    const current = steps.at(-1)!.data,
      n = size(current)
    if (!n) {
      complete = true
      break
    }
    const width = Math.ceil(n / parts)
    let accepted = false
    for (let i = 0; i < n && available(); i += width) {
      let cursor = 0
      const data: Data = {}
      const removed: string[] = []
      for (const t of model) {
        data[t.id] = current[t.id].filter((row, index) => {
          const k = cursor++
          const orphan = t.refs.some(
            (r) =>
              r.local.every((f) => row[f] !== null) &&
              !data[r.parent].some((p) =>
                r.local.every((field, j) => String(row[field]) === String(p[r.remote[j]])),
              ),
          )
          if ((k >= i && k < i + width) || orphan) {
            removed.push(t.id + ' #' + (index + 1))
            return false
          }
          return true
        })
      }
      if (
        probe(
          data,
          'Drop ' +
            removed.slice(0, 4).join(', ') +
            (removed.length > 4 ? ' +' + (removed.length - 4) : ''),
        )
      ) {
        parts = Math.max(2, parts - 1)
        accepted = true
        break
      }
    }
    if (!accepted) {
      if (parts >= n) {
        complete = available()
        break
      }
      parts = Math.min(n, parts * 2)
    }
  }
  if (config.simplify) {
    for (const [name, rows] of Object.entries(steps.at(-1)!.data)) {
      for (const [i, row] of rows.entries()) {
        for (const [key, v] of Object.entries(row)) {
          if (!available()) break
          if (v === null || v === false || v === 0 || v === '' || v === '0') continue
          const next = structuredClone(steps.at(-1)!.data)
          next[name][i][key] =
            typeof v === 'string'
              ? /^-?\d+(\.\d+)?$/.test(v)
                ? new Decimal(0).toFixed()
                : ''
              : typeof v === 'boolean'
                ? false
                : 0
          if (probe(next, 'Simplify ' + name + ' #' + (i + 1) + '.' + key)) complete = false
        }
      }
    }
  }
  const status = !available()
    ? 'Probe or time limit reached'
    : complete
      ? 'All single-row deletions and their required cascades checked'
      : steps.length > 1
        ? 'Smaller witness found'
        : 'No further reduction observed'
  return {
    steps,
    iterations,
    trace: probes,
    reductionMs: Math.round(performance.now() - start),
    status,
  }
}
