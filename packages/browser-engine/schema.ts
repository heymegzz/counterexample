import { name, parseInput } from './ast.ts'
import { toSql } from 'pgsql-ast-parser'
import type { Cell, Data } from './types'
export type Column = { id: string; kind: string; nullable: boolean; key: boolean; scale: number }
export type Table = {
  id: string
  columns: Column[]
  refs: { local: string[]; parent: string; remote: string[] }[]
  sql: string
}

export function tables(ddl: string) {
  const pending: Table[] = []
  for (const s of parseInput(ddl)) {
    if (s.type !== 'create table' || s.name.schema || s.temporary || s.ifNotExists)
      throw Error('Use plain CREATE TABLE statements')
    const id = name(s.name.name)
    if (pending.some((t) => t.id === id) || pending.length >= 8)
      throw Error('Repeated name or more than 8 tables')
    const t: Table = { id, columns: [], refs: [], sql: toSql.statement(s) }
    const keys = new Set<string>()
    function constraint(
      c: import('pgsql-ast-parser').ColumnConstraint | import('pgsql-ast-parser').TableConstraint,
      cols: string[],
    ) {
      const ids = (xs: { name: string }[]) => xs.map((x) => name(x.name))
      switch (c.type) {
        case 'primary key':
        case 'unique':
          ;('columns' in c ? ids(c.columns) : cols).forEach((k: string) => keys.add(k))
          break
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
          break
        case 'default':
          if (!['integer', 'numeric', 'boolean', 'string', 'null'].includes(c.default.type))
            throw Error('Literal defaults only')
          break
        default:
          throw Error('Unsupported constraint ' + c.type)
      }
    }
    for (const c of s.columns) {
      if (c.kind !== 'column' || !('name' in c.dataType) || c.dataType.schema)
        throw Error('Use ordinary columns')
      const col = name(c.name.name),
        kind = c.dataType.name.toUpperCase()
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
        nullable: !c.constraints?.some((k) => ['primary key', 'not null'].includes(k.type)),
        scale: c.dataType.config?.[1] ?? (kind === 'DECIMAL' ? 3 : 0),
      })
    }
    s.constraints?.forEach((k) => constraint(k, []))
    t.columns.forEach((c) => (c.key = keys.has(c.id)))
    pending.push(t)
  }
  const result: Table[] = []
  while (pending.length) {
    const i = pending.findIndex((t) => t.refs.every((r) => result.some((p) => p.id === r.parent)))
    if (i < 0) throw Error('Missing parent table or circular reference')
    result.push(...pending.splice(i, 1))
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
