import { exactJSON } from './exact.ts'
import type { Data, Config, Result } from './types'
import { Decimal } from './exact.ts'
export function transform(data: Data, c: Config) {
  const next = structuredClone(data)
  const rows = next[c.table || '']
  const field = c.field || ''
  if (c.rule === 'Append record') {
    const record = exactJSON(c.record || '{}')
    if (!rows || rows.length >= 32 || !Object.keys(record).length)
      throw Error('Choose target table and provide the unrelated or cancelled row')
    rows.push(record)
  } else if (c.rule === 'Double amounts') {
    if (!rows?.length || rows.some((r) => r[field] == null)) return
    rows.forEach((r) => (r[field] = new Decimal(String(r[field])).times(2).toFixed()))
  } else if (c.rule === 'Split payment') {
    if (!rows?.length || rows[0][field] == null || rows.length >= 32) return
    const half = new Decimal(String(rows[0][field])).div(2)
    if (!half.isInteger()) return
    const overrides = exactJSON(c.record || '{}')
    if (Object.keys(overrides).some((k) => k !== c.expected))
      throw Error('Only override the new primary key')
    rows[0][field] = half.toFixed()
    rows.push({ ...rows[0], ...overrides })
  } else {
    if (!Object.values(next).some((t) => t.length > 1)) return
    Object.values(next).forEach((t) => t.reverse())
  }
  return next
}
export function property(out: Result, c: Config) {
  const i = c.column || 0
  if (!out.columns[i]) throw Error('Choose a valid zero-based column')
  const values = out.rows.map((r) => r[i])
  const distinct = new Set(values.filter((v) => v !== null))
  const number = (v: unknown) => new Decimal(String(v))
  const pass = () => {
    switch (c.rule) {
      case 'Unique IDs':
        return distinct.size === values.length
      case 'Entity count':
        return distinct.size === Number(c.expected)
      case 'Retain ID':
        return values.some((v) => v !== null && String(v) === c.expected)
      case 'Expected total':
        return values
          .reduce<Decimal>((a, v) => (v === null ? a : a.plus(number(v))), new Decimal(0))
          .eq(number(c.expected))
      case 'Metric ≤ next':
        return out.rows.every(
          (r) => r[i] != null && r[i + 1] != null && number(r[i]).lte(number(r[i + 1])),
        )
      default:
        return values.every((v) => v !== null && number(v).gte(0))
    }
  }
  return pass()
}
