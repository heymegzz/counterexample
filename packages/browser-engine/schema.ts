import { name, parseInput } from './ast.ts'
import { toSql } from 'pgsql-ast-parser'
import type { Cell, Data } from './types'
export type Column = {
  id: string
  kind: string
  nullable: boolean
  key: boolean
  scale: number
  precision: number
  checks: { op: string; value: string }[]
  fallback?: string
}
export type Table = {
  id: string
  columns: Column[]
  refs: { local: string[]; parent: string; remote: string[] }[]
  sql: string
  keys: string[][]
}

export function tables(ddl: string) {
  const pending: Table[] = []
  for (const s of parseInput(ddl)) {
    if (s.type !== 'create table' || s.name.schema || s.temporary || s.ifNotExists)
      throw Error('Use plain CREATE TABLE statements')
    const id = name(s.name.name)
    if (pending.some((t) => t.id === id) || pending.length >= 8)
      throw Error('Repeated name or more than 8 tables')
    const t: Table = { id, columns: [], refs: [], keys: [], sql: toSql.statement(s) }
    const required = new Set<string>()
    const checks = new Map<string, { op: string; value: string }[]>()
    const defaults = new Map<string, string>()
    function constraint(
      c: import('pgsql-ast-parser').ColumnConstraint | import('pgsql-ast-parser').TableConstraint,
      cols: string[],
    ) {
      const ids = (xs: { name: string }[]) => xs.map((x) => name(x.name))
      switch (c.type) {
        case 'primary key':
        case 'unique': {
          const tuple = 'columns' in c ? ids(c.columns) : cols
          if (!tuple.length || new Set(tuple).size !== tuple.length)
            throw Error('Invalid unique key')
          t.keys.push(tuple)
          if (c.type === 'primary key') tuple.forEach((k) => required.add(k))
          break
        }
        case 'not null':
        case 'null':
          break
        case 'reference':
        case 'foreign key':
          if (!c.foreignColumns || c.foreignTable.schema) throw Error('Specify the parent key')
          t.refs.push({
            local: 'localColumns' in c ? ids(c.localColumns) : cols,
            parent: name(c.foreignTable.name),
            remote: ids(c.foreignColumns),
          })
          break
        case 'check':
          if (
            !/^[a-z_]\w*\s*(<=|>=|<>|!=|=|>|<)\s*(-?\d+(\.\d+)?|'[^']*')$/i.test(
              toSql.expr(c.expr).replace(/[()]/g, ''),
            ) ||
            c.expr.type !== 'binary' ||
            c.expr.left.type !== 'ref' ||
            !['integer', 'numeric', 'string', 'unary'].includes(c.expr.right.type) ||
            (c.expr.right.type === 'unary' &&
              !['integer', 'numeric'].includes(c.expr.right.operand.type))
          )
            throw Error('CHECK requires a column and literal')
          {
            const k = name(c.expr.left.name)
            const list = checks.get(k) || []
            const v = toSql.expr(c.expr.right).replace(/[()]/g, '').replace(/^'|'$/g, '')
            list.push({ op: c.expr.op, value: v })
            checks.set(k, list)
          }
          break
        case 'default':
          if (
            c.default.type === 'unary'
              ? c.default.op !== '-' || !['integer', 'numeric'].includes(c.default.operand.type)
              : !['integer', 'numeric', 'boolean', 'string', 'null'].includes(c.default.type)
          )
            throw Error('Literal defaults only')
          if (c.default.type !== 'null')
            defaults.set(
              cols[0],
              String(
                c.default.type === 'unary'
                  ? toSql.expr(c.default).replace(/[()]/g, '')
                  : 'value' in c.default
                    ? c.default.value
                    : '',
              ),
            )
          break
        default:
          throw Error('Unsupported constraint ' + c.type)
      }
    }
    for (const c of s.columns) {
      if (c.kind !== 'column' || !('name' in c.dataType) || c.dataType.schema)
        throw Error('Use ordinary columns')
      const col = name(c.name.name),
        kind = c.dataType.name.toUpperCase().replace(/^INT$/, 'INTEGER')
      if (
        !/^(INT|INTEGER|BIGINT|DECIMAL|VARCHAR|DATE|TIMESTAMP|BOOLEAN)$/.test(kind) ||
        t.columns.some((a) => a.id === col) ||
        t.columns.length >= 24
      )
        throw Error('Unsupported type or duplicate column ' + col)
      c.constraints?.forEach((k) => constraint(k, [col]))
      t.columns.push({
        id: col,
        kind,
        key: false,
        checks: [],
        precision: c.dataType.config?.[0] ?? 18,
        nullable: !c.constraints?.some((k) => ['primary key', 'not null'].includes(k.type)),
        scale: c.dataType.config?.[1] ?? (kind === 'DECIMAL' && !c.dataType.config ? 3 : 0),
      })
    }
    s.constraints?.forEach((k) => constraint(k, []))
    if (
      !t.columns.length ||
      [...t.keys.flat(), ...checks.keys()].some((k) => !t.columns.some((c) => c.id === k))
    )
      throw Error('Unknown check or key column')
    for (const c of t.columns) {
      c.key = t.keys.some((g) => g.includes(c.id))
      if (required.has(c.id)) c.nullable = false
      c.checks = checks.get(c.id) || []
      c.fallback = defaults.get(c.id)
      if (
        c.kind === 'DECIMAL' &&
        (c.precision < 1 || c.precision > 38 || c.scale < 0 || c.scale > c.precision)
      )
        throw Error('Invalid DECIMAL precision or scale')
    }
    pending.push(t)
  }
  const result: Table[] = []
  while (pending.length) {
    const i = pending.findIndex((t) => t.refs.every((r) => result.some((p) => p.id === r.parent)))
    if (i < 0) throw Error('Missing parent table or circular reference')
    const t = pending.splice(i, 1)[0]
    for (const r of t.refs) {
      const parent = result.find((x) => x.id === r.parent)!
      if (
        !parent.keys.some((key) => JSON.stringify(key) === JSON.stringify(r.remote)) ||
        r.local.length !== r.remote.length
      )
        throw Error('Reference a complete parent key')
      r.local.forEach((k, j) => {
        const l = t.columns.find((c) => c.id === k),
          p = parent.columns.find((c) => c.id === r.remote[j])
        if (!l || !p || p.kind !== l.kind || p.scale !== l.scale)
          throw Error('Incompatible relationship ' + t.id + '.' + k)
      })
    }
    result.push(t)
  }
  if (!result.length) throw Error('Add a table first')
  return result
}

export function literal(v: Cell) {
  if (v === null) return 'NULL'
  if (typeof v === 'string' && v.length <= 256) return "'" + v.replaceAll("'", "''") + "'"
  if (typeof v === 'boolean' || (typeof v === 'number' && Number.isSafeInteger(v))) return String(v)
  throw Error('Use strings for exact decimals and large integers')
}
export function inserts(model: Table[], data: Data) {
  if (Object.keys(data).length !== model.length) throw Error('Unexpected fixture tables')
  return model.flatMap((t) => {
    const rows = data[t.id]
    if (!Array.isArray(rows) || rows.length > 32)
      throw Error('Supply at most 32 rows per declared table')
    if (!rows.length) return []
    return [
      'INSERT INTO "' +
        t.id +
        '" VALUES ' +
        rows
          .map((row) => {
            if (Object.keys(row).length !== t.columns.length)
              throw Error('Check fixture columns in ' + t.id)
            return '(' + t.columns.map((c) => literal(row[c.id])).join(',') + ')'
          })
          .join(','),
    ]
  })
}
