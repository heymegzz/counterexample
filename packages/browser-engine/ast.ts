import { parse, toSql } from 'pgsql-ast-parser'

import { Decimal } from 'decimal.js'

const functions = new Set(
  'count min max sum avg abs round lower upper coalesce nullif length exists'.split(' '),
)
const names = /^[a-zA-Z_][a-zA-Z_0-9]*$/
export function name(s: string) {
  if (!names.test(s) || s.length > 48) throw Error('Use simple table and column names')
  return s.toLowerCase()
}
// pgsql-ast-parser coerces numeric nodes to Number. Only the source range of a
// validated numeric leaf is allowed back into the printer. Never splice raw SQL.
// The parser treats 1e5 as "1 AS e5". Mask exponent literals with equal-width
// integer tokens so that offsets (including those in later statements) survive.
const token = /'(?:''|[^'])*'|"(?:""|[^"])*"|[a-z_]\w*|(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?/gi
const numberToken = /^-?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i

function restore(value: unknown, source: string) {
  if (!value || typeof value !== 'object') return
  const node = value as {
    type?: string
    value?: unknown
    _location?: { start: number; end: number }
  }
  const range = node._location
  delete node._location
  if (node.type === 'integer' || node.type === 'numeric') {
    const raw = range && source.slice(range.start, range.end)
    if (!raw || !numberToken.test(raw) || raw.length > 128)
      throw Error('Unsupported numeric literal')
    if (/e/i.test(raw)) {
      const magnitude = new Decimal(raw).abs()
      if (!magnitude.isZero() && (magnitude.lt('1e-307') || magnitude.gt('1e308')))
        throw Error('Scientific literal outside the supported DOUBLE range')
    } else if (raw.replace(/^[+-]?0*/, '').replace('.', '').length > 38) {
      throw Error('Use at most 38 digits for exact DuckDB literals')
    }
    node.value = raw
  }
  for (const child of Object.values(value)) restore(child, source)
}

function maskExponents(source: string) {
  return source.replace(token, (raw: string, offset: number) => {
    if (!numberToken.test(raw)) return raw
    if (/[A-Za-z_]/.test(source[offset + raw.length] || ''))
      throw Error('Separate numbers and identifiers')
    if (!/e/i.test(raw)) return raw
    const prefix = source.slice(0, offset).trimEnd()
    if (/\b(?:numeric|decimal|varchar)\s*\(\s*(?:\d+\s*,\s*)?$/i.test(prefix))
      throw Error('Use integral type parameters')
    return '1'.repeat(raw.length)
  })
}

export function parseInput(sql: string) {
  if (!sql.trim() || sql.length > 8000 || /--|\/\*|[$\\]|[^\x20-\x7E\n\r\t\u0080-\uffff]/.test(sql))
    throw Error('Enter 1–8000 characters without comments or escape syntax')
  try {
    const ast = parse(maskExponents(sql), { locationTracking: true })
    restore(ast, sql)
    return ast
  } catch (e) {
    throw Error('SQL parsing failed. ' + String(e).split('\n').slice(0, 5).join('\n').slice(0, 280))
  }
}
export type Observation = { table?: string; column: string; values: string[]; op: string }

function literal(x: import('pgsql-ast-parser').Expr): string[] {
  switch (x.type) {
    case 'string':
    case 'boolean':
    case 'integer':
    case 'numeric':
      return [String(x.value)]
    case 'cast':
      return literal(x.operand)
    case 'list':
      return x.expressions.flatMap(literal)
    case 'unary':
      return x.op === '-' ? literal(x.operand).map((v) => '-' + v) : []
    default:
      return []
  }
}

export function inspect(sql: string) {
  const ast = parseInput(sql)
  if (ast.length !== 1 || !['select', 'with'].includes(ast[0].type))
    throw Error('Expected one SELECT or nonrecursive WITH')
  const hints: string[] = [],
    structure: string[] = []
  const facts: Observation[] = []
  const aliases = new Map<string, string>()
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
    const expr = node as import('pgsql-ast-parser').Expr
    if (expr.type === 'binary' || expr.type === 'ternary') {
      const sides =
        expr.type === 'binary' ? [expr.left, expr.right] : [expr.value, expr.lo, expr.hi]
      for (const part of sides) {
        if (part.type !== 'ref') continue
        facts.push({
          table: part.table?.name.toLowerCase(),
          column: part.name.toLowerCase(),
          op: expr.op,
          values: sides.flatMap(literal),
        })
      }
    }
    if (x.type === 'table' && x.name.alias)
      aliases.set(x.name.alias.toLowerCase(), name(x.name.name))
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
  for (const fact of facts) if (fact.table) fact.table = aliases.get(fact.table) ?? fact.table
  return { facts, sql: toSql.statement(ast[0]), hints, structure }
}
