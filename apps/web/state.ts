import { useEffect, useState, useRef } from 'react'
import { start } from '../../packages/browser-engine/client'
import type { Config, Report } from '../../packages/browser-engine/types'
import cases from '../../examples/cases.json'
export const examples = cases.map((c) => ({
  ...c,
  data: Object.fromEntries(Object.entries(c.data)),
})) as Config[]
export const repo = 'https://github.com/heymegzz/counterexample'
export function read<T>(key: string, d: T): T {
  try {
    return JSON.parse(localStorage.getItem('ce:' + key) ?? 'null') ?? d
  } catch {
    return d
  }
}
export function save(key: string, value: unknown) {
  try {
    localStorage.setItem('ce:' + key, JSON.stringify(value))
  } catch {
    window.alert('Local storage unavailable. Export before leaving.')
  }
}
export function configure(c: Config) {
  return {
    mode: 'Differential',
    ...c,
    ddl: c.ddl
      .replace(/;\s*CREATE TABLE/gi, ';\n\nCREATE TABLE')
      .replace(/, (?=[a-z_]+ (?:INT|VARCHAR|DECIMAL|BOOLEAN|DATE|TIMESTAMP|BIGINT))/gi, ',\n  ')
      .replace(/\(id INT/gi, '(\n  id INT')
      .replace(/\);/g, '\n);'),
    seed: read('seed', 42),
    budget: read('budget', 12),
    rows: read('rows', 4),
  }
}
export function useRun() {
  const [result, set] = useState<Report>()
  const [busy, loading] = useState(false)
  const [error, fail] = useState('')
  const [progress, update] = useState('')
  const job = useRef<ReturnType<typeof start> | undefined>(undefined)
  function reset() {
    job.current?.cancel()
    job.current = undefined
    set(undefined)
    fail('')
    loading(false)
  }
  useEffect(
    () => () => {
      const old = job.current
      job.current = undefined
      old?.cancel()
    },
    [],
  )
  async function run(config: Config, replay = false, remember = false) {
    reset()
    update('Starting local DuckDB…')
    const current = start(config, replay, (s) => {
      if (current === job.current) update(s)
    })
    job.current = current
    loading(true)
    try {
      const r = await current.promise
      if (current !== job.current) return
      set(r)
      if (remember)
        save(
          'runs',
          [{ config, date: Date.now(), status: r.outcome }, ...read('runs', [])].slice(0, 25),
        )
      return r
    } catch (e) {
      if (current === job.current) fail((e as Error).message)
    } finally {
      if (current === job.current) loading(false)
    }
  }
  return { run, result, busy, error, reset, progress, cancel: () => job.current?.cancel() }
}
