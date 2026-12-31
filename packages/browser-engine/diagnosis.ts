import type { Config, Step, Row, Cell } from './types'
import type { Table } from './schema'
import { Decimal } from './exact.ts'
import { inspect } from './ast'
import type { Observation } from './ast'

const count = (rows: Row[]) => (rows.length === 0 ? 'none' : rows.length === 1 ? 'one' : 'many')
export function fingerprint(s: Step, model: Table[]) {
  const changes = s.left.columns.map((_, i) => {
    if (s.left.rows.length !== 1 || s.right.rows.length !== 1) return ''
    const x = s.left.rows[0][i],
      y = s.right.rows[0][i]
    if (x === y) return '='
    if (x === null) return 'null-left'
    if (y === null) return 'null-right'
    if (/INT|DECIMAL|FLOAT|DOUBLE/.test(s.left.types[i]))
      return new Decimal(String(x)).lt(String(y)) ? '+' : '-'
    return 'text'
  })
  const features = [s.signature, Math.sign(s.left.rows.length - s.right.rows.length), changes]
  const topology = model.map((t) => [
    t.id,
    count(s.data[t.id]),
    t.refs.map((r) => {
      const keys = s.data[t.id]
        .filter((row) => r.local.every((k) => row[k] != null))
        .map((row) => JSON.stringify(r.local.map((k) => row[k])))
      return keys.length > new Set(keys).size
    }),
  ])
  return JSON.stringify([...features, topology.map(([, , repeated]) => repeated)])
}

function show(v: Cell) {
  return v == null ? 'NULL' : String(v)
}
export function diagnose(c: Config, s: Step, model: Table[], facts: Observation[], guess: string) {
  const observations: string[] = []
  const map: Record<string, string[]> = Object.create(null)
  const assumptions: string[] = []
  for (const t of model) {
    const rows = s.data[t.id]
    const explain = (index: number, text: string) => {
      if (observations.length >= 12) return
      const key = t.id + ' #' + (index + 1)
      ;(map[key] ??= []).push(text)
      observations.push(key + ' · ' + text)
    }
    for (const link of t.refs) {
      const parents = s.data[link.parent]
      for (const [i, p] of parents.entries()) {
        const matched = rows.flatMap((r, k) =>
          link.local.every((a, j) => r[a] != null && String(r[a]) === String(p[link.remote[j]]))
            ? [k + 1]
            : [],
        )
        if (matched.length === 1) continue
        const title = link.remote.map((k) => k + '=' + show(p[k])).join(', ')
        const label = link.parent + ' #' + (i + 1) + ' (' + title + ')'
        if (observations.length >= 12) break
        observations.push(
          label +
            ' has ' +
            matched.length +
            ' related ' +
            t.id +
            ' rows' +
            (matched.length ? ' · ' + matched.map((k) => '#' + k).join(', ') : ''),
        )
        if (matched.length > 1)
          assumptions.push('Check whether repeating ' + label + ' changes the aggregation grain.')
      }
    }
    for (const [i, row] of rows.entries()) {
      for (const col of t.columns) {
        const value = row[col.id]
        const predicates = facts.filter(
          (f) => f.column === col.id && (!f.table || f.table === t.id),
        )
        if (value === null) {
          explain(i, col.id + ' is NULL')
          continue
        }
        const bound = predicates.find((f) =>
          f.values.some(
            (v) =>
              v === String(value) ||
              (/^(BIGINT|INT|INTEGER|DECIMAL)$/.test(col.kind) &&
                /^-?\d+(\.\d+)?$/.test(v) &&
                new Decimal(String(value)).eq(v)),
          ),
        )
        if (bound) explain(i, col.id + ' equals the ' + bound.op + ' boundary ' + show(value))
        if (
          rows.slice(0, i).some((r) => r[col.id] === value) &&
          /DISTINCT|GROUP BY/.test((c.reference + ' ' + c.candidate).toUpperCase())
        )
          explain(i, col.id + ' repeats ' + show(value))
      }
    }
  }
  const expressions = [] as string[]
  for (const sql of [c.reference, c.candidate]) {
    if (!sql) continue
    const info = inspect(sql)
    expressions.push(
      ...info.structure.filter(
        (s) =>
          s.startsWith('columns ') ||
          s.startsWith('where ') ||
          s.startsWith('groupBy ') ||
          s.startsWith('having '),
      ),
    )
  }
  return {
    observations,
    expressions,
    assumptions: [...new Set(assumptions)].slice(0, 3),
    guess,
    map,
  }
}
