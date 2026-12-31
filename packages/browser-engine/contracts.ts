import type { Data, Config } from './types'
import type { Table } from './schema'
import { Decimal } from './exact.ts'

export type Relation = {
  op: 'after' | 'split' | 'copy' | 'cap'
  table: string
  field: string
  source: string
  via?: string
}
export function correlate(model: Table[], data: Data, rules: Config['rules']) {
  if (!rules) return data
  if (!Array.isArray(rules) || rules.length > 8) throw Error('Supply up to eight row rules')
  for (const { op, table, field, source, via } of rules) {
    const spec = model.find((t) => t.id === table)
    const col = spec?.columns.find((c) => c.id === field)
    if (!col || !spec || col.key || spec.refs.some((k) => k.local.includes(field)))
      throw Error('Set only declared, non-key fields')
    const series = data[table]
    if (op === 'after') {
      if (
        !['DATE', 'TIMESTAMP'].includes(col.kind) ||
        !spec.columns.some((c) => c.id === source && c.kind === col.kind)
      )
        throw Error('Use two dates of the same type')
      for (const r of series) {
        if (r[source] == null) continue
        const d = new Date(String(r[source]).replace(' ', 'T') + 'Z')
        d.setUTCDate(d.getUTCDate() + 1)
        r[field] = d
          .toISOString()
          .slice(0, col.kind === 'DATE' ? 10 : 19)
          .replace('T', ' ')
      }
      continue
    }
    const link = spec.refs.find((r) => via && r.local.includes(via))
    const target = model.find((t) => t.id === link?.parent)?.columns.find((c) => c.id === source)
    if (!link || !target || target.kind !== col.kind || target.scale !== col.scale)
      throw Error('Choose a foreign key and compatible parent source')
    if (!['copy', 'split', 'cap'].includes(op)) throw Error('Unsupported row rule')
    if (op !== 'copy' && !['INT', 'INTEGER', 'BIGINT', 'DECIMAL'].includes(col.kind))
      throw Error('Use numeric columns for amounts')
    for (const p of data[link.parent]) {
      const children = series.filter((r) =>
        link.local.every((k, j) => r[k] != null && r[k] === p[link.remote[j]]),
      )
      if (!children.length || p[source] == null) continue
      if (op === 'copy') {
        children.forEach((row) => (row[field] = p[source]))
        continue
      }
      const total = new Decimal(String(p[source]))
      const part = total.div(children.length).toDP(col.scale, Decimal.ROUND_DOWN)
      children.forEach((r, i) => {
        const value =
          op === 'cap'
            ? Decimal.min(total, String(r[field] ?? 0))
            : i
              ? part
              : total.minus(part.times(children.length - 1))
        r[field] = value.toFixed(col.scale)
      })
    }
  }
  return data
}
