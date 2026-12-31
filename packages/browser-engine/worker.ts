import { correlate } from './contracts'
import { diagnose } from './diagnosis'
const status = (progress: string) => self.postMessage({ progress })
import { Decimal } from './exact.ts'
import { tables } from './schema'
import { inspect } from './ast'
import { plan, targets } from './sample'
import { open } from './runtime'
import { property, transform } from './properties'
import { compare } from './compare'
import { shrink } from './reduce'
import { reason } from './explain'
import type { Config, Report, Data, Step } from './types'

async function search(c: Config, replay: boolean) {
  const start = performance.now()
  if (
    ![c.seed, c.budget, c.rows].every(Number.isSafeInteger) ||
    c.rows < 1 ||
    c.rows > 24 ||
    c.budget < 1 ||
    c.budget > 100
  )
    throw Error('Use an integer seed, 1–24 rows and 1–100 tests')
  if (c.mode === 'AI evaluation' && !c.question?.trim())
    throw Error('Enter the question that the generated SQL should answer')
  const model = tables(c.ddl)
  const meta = c.mode === 'Metamorphic',
    inv = c.mode === 'Invariant'
  const a = inspect(c.reference),
    b = meta || inv ? a : inspect(c.candidate)
  const hints = [...a.hints, ...b.hints]
  const analysis = [...a.structure, ...(inv || meta ? [] : b.structure)]
  const propose = plan(model, targets(model, [...a.facts, ...b.facts]), c)
  status('Starting local DuckDB · loading the engine')
  const run = await open(model)
  const startupMs = Math.round(performance.now() - start)
  const seen = new Set<string>()
  let proposed = 0,
    duplicates = 0
  let tested = 0,
    skipped = 0
  function evaluate(data: Data): Step | undefined {
    try {
      let [left, right] = run(data, meta || inv ? [a.sql] : [a.sql, b.sql])
      if (inv) {
        const pass = property(left, c)
        right = {
          columns: ['Property', 'Satisfied'],
          types: ['VARCHAR', 'BOOLEAN'],
          rows: [[c.rule || 'Non-negative', pass]],
        }
        return {
          data,
          left,
          right,
          missing: [],
          extra: pass ? [] : left.rows,
          signature: pass ? 'match' : 'violation',
        }
      }
      const transformed = meta ? transform(data, c) : undefined
      if (meta) {
        if (!transformed) return
        right = run(transformed!, [a.sql])[0]
        if (c.rule === 'Double amounts') {
          const i = c.column || 0
          if (left.rows.length !== 1 || left.rows[0][i] == null) return

          left = structuredClone(left)
          left.rows[0][i] = new Decimal(String(left.rows[0][i])).times(2).toFixed()
        }
      }
      return { data, left, right, transformed, ...compare(left, right, c) }
    } catch (error) {
      if (String(error).includes('Fixture constraint:')) return
      throw error
    }
  }
  const report: Report = {
    tested,
    skipped,
    iterations: 0,
    ms: 0,
    steps: [],
    analysis,
    hints,
    outcome: '',
    reason: '',
  }
  for (let n = 0; n < (replay ? 1 : c.budget); n++) {
    const data = c.data && n === 0 ? c.data : propose(n - (c.data ? 1 : 0))
    proposed++
    if (!(n === 0 && c.data)) correlate(model, data, c.rules)
    const fingerprint = JSON.stringify(data)
    if (seen.has(fingerprint)) {
      duplicates++
      continue
    }
    seen.add(fingerprint)
    status('Executing DuckDB · fixture ' + (n + 1) + ' of ' + (replay ? 1 : c.budget))
    const step = evaluate(data)
    if (!step) {
      if (c.data && n === 0) throw Error('Invalid supplied fixture or unmet relation preconditions')
      skipped++
      continue
    }
    tested++
    report.steps = [step]
    if (step.signature !== 'match') {
      report.outcome =
        step.signature === 'incompatible' ? 'Incomparable outputs' : 'Counterexample found'

      if (!replay && step.signature !== 'incompatible')
        Object.assign(report, shrink(step, evaluate, model, c, status))
      const last = report.steps.at(-1)!
      report.reason = reason(c, last)
      report.diagnosis = diagnose(
        meta || inv ? { ...c, candidate: '' } : c,
        last,
        model,
        [...a.facts, ...b.facts],
        report.reason,
      )
      break
    }
  }
  report.outcome ||= tested
    ? 'No differences found in the tested cases.'
    : 'Inconclusive · no valid cases'
  return {
    ...report,
    proposed,
    duplicates,
    startupMs,
    tested,
    skipped,
    ms: Math.round(performance.now() - start),
  }
}
self.onmessage = async ({ data }) => {
  try {
    self.postMessage({ report: await search(data.config, data.replay) })
  } catch (e) {
    self.postMessage({ error: String(e).slice(0, 700) })
  }
}
