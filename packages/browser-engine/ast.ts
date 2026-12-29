import { parse, toSql } from 'pgsql-ast-parser'

const functions = new Set(
  'count min max sum avg abs round lower upper coalesce nullif length exists'.split(' '),
)
const names = /^[a-zA-Z_][a-zA-Z_0-9]*$/
export function name(s: string) {
  if (!names.test(s) || s.length > 48) throw Error('Use simple table and column names')
  return s.toLowerCase()
}
export function parseInput(sql: string) {
  if (!sql.trim() || sql.length > 8000 || /--|\/\*|[$\\]|[^\x20-\x7E\n\r\t\u0080-\uffff]/.test(sql))
    throw Error('Enter 1–8000 characters without comments or escape syntax')
  try {
    return parse(sql)
  } catch (e) {
    throw Error('SQL parsing failed. ' + String(e).split('\n').slice(0, 5).join('\n').slice(0, 280))
  }
}
export function inspect(sql: string) {
  const ast = parseInput(sql)
  if (ast.length !== 1 || !['select', 'with'].includes(ast[0].type))
    throw Error('Expected one SELECT or nonrecursive WITH')
  const hints: string[] = [],
    structure: string[] = []
  let size = 0
  function visit(node: unknown) {
    if (!node || typeof node !== 'object') return
    if (++size > 400) throw Error('Query exceeds AST limit')
    const x = node as Record<string, unknown> & {
      type?: string
      name: { name: string; alias?: string; schema?: string }
      to: { name: string }
      function: { name: string; schema?: string }
      join?: { type: string }
      value?: unknown
    }
    if (
      x.type &&
      ![
        'INNER JOIN',
        'LEFT JOIN',
        'RIGHT JOIN',
        'FULL JOIN',
        'with',
        'select',
        'table',
        'ref',
        'binary',
        'unary',
        'integer',
        'numeric',
        'string',
        'boolean',
        'null',
        'call',
        'case',
        'cast',
        'list',
        'statement',
        'constant',
        'ternary',
      ].includes(x.type)
    )
      throw Error('Unsupported SQL node: ' + x.type)
    if (x.limit || x.for || x.over || x.into || x.schema || (x.type === 'table' && x.name.schema))
      throw Error('Unsupported window, lock, namespace or ambiguous limit')
    if (x.type === 'call' && (!functions.has(x.function.name.toLowerCase()) || x.function.schema))
      throw Error('Unsupported function: ' + x.function.name)
    if (
      x.type === 'cast' &&
      !/^(date|timestamp|int|integer|bigint|decimal|numeric|varchar|boolean)$/i.test(x.to.name)
    )
      throw Error('Unsupported cast')
    if (x.type === 'ref' && /^(current_|today|now|localtime)/i.test(String(x.name)))
      throw Error('Use a deterministic literal')
    if (['integer', 'numeric', 'string'].includes(x.type || '')) hints.push(String(x.value))
    if (x.type === 'table')
      structure.push(
        (x.join?.type ?? 'FROM') +
          ' ' +
          name(x.name.name) +
          (x.name.alias ? ' AS ' + x.name.alias : ''),
      )
    if (x.type === 'select')
      for (const key of ['columns', 'distinct', 'where', 'groupBy', 'having', 'orderBy'])
        if (x[key]) structure.push(key + ' · ' + JSON.stringify(x[key]).slice(0, 400))
    if (x.type === 'call') structure.push(x.function.name + '(…)')
    for (const v of Object.values(x)) visit(v)
  }
  visit(ast)
  return { sql: toSql.statement(ast[0]), hints, structure }
}
