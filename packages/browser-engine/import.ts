import { exactJSON } from './exact.ts'
import { modes, type Config, type Data } from './types'
import { inserts, tables } from './schema'

const strings = ['question', 'tolerance', 'rule', 'expected', 'table', 'field', 'record'] as const
const flags = ['simplify', 'ordered'] as const
const nums = ['seed', 'budget', 'rows', 'column'] as const

// Copy only input fields. A saved report, AST or explanation is never trusted on import.
export function fixture(body: string, base: Config): Config {
  if (body.length > 75000) throw Error('Fixture exceeds 75 KB')
  const raw = exactJSON(body)
  if (
    !raw ||
    (raw.version != null && ![1, 2].includes(raw.version)) ||
    !['ddl', 'reference', 'candidate'].every((k) => typeof raw[k] === 'string') ||
    !raw.data ||
    typeof raw.data !== 'object' ||
    Array.isArray(raw.data)
  )
    throw Error('Expected a Counterexample fixture')
  const c: Config = {
    id: 'import',
    title: 'Imported case',
    ddl: raw.ddl,
    reference: raw.reference,
    candidate: raw.candidate,
    seed: base.seed,
    budget: base.budget,
    rows: base.rows,
    mode: raw.mode ?? modes[0],
    data: raw.data as Data,
  }
  if (!modes.some((v) => v === c.mode)) throw Error('Unknown mode')
  if (raw.tolerance != null && typeof raw.tolerance === 'number')
    raw.tolerance = String(raw.tolerance)
  for (const k of strings)
    if (raw[k] != null) {
      if (typeof raw[k] !== 'string') throw Error('Expected text for ' + k)
      c[k] = raw[k]
    }
  for (const k of flags)
    if (raw[k] != null) {
      if (typeof raw[k] !== 'boolean') throw Error('Expected a boolean for ' + k)
      c[k] = raw[k]
    }
  for (const k of nums)
    if (raw[k] != null) {
      if (!Number.isSafeInteger(raw[k])) throw Error('Expected an integer for ' + k)
      c[k] = raw[k]
    }
  if (raw.profile != null) {
    if (!['edge', 'realistic'].includes(raw.profile)) throw Error('Unknown generation profile')
    c.profile = raw.profile
  }
  for (const k of ['domains', 'rules', 'probes'] as const) if (raw[k] != null) c[k] = raw[k]
  const model = tables(c.ddl)
  inserts(model, raw.data)
  return c
}
