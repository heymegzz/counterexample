import type { Result, Config, Cell } from './types'
import { Decimal } from 'decimal.js'
const numeric = /^(U?(TINYINT|SMALLINT|INTEGER|BIGINT|HUGEINT)|DECIMAL|FLOAT|DOUBLE)/
export function compare(left: Result, right: Result, c: Config) {
  const eps = new Decimal(c.tolerance || 0)
  if (!eps.isFinite() || eps.isNegative()) throw Error('Use a finite non-negative tolerance')
  if (
    left.types.length !== right.types.length ||
    left.types.some(
      (t, i) => t !== right.types[i] && !(numeric.test(t) && numeric.test(right.types[i])),
    )
  )
    return { missing: [], extra: [], signature: 'incompatible' }
  function same(a: Cell[], b: Cell[]) {
    return a.every(
      (v, i) =>
        v === b[i] ||
        (numeric.test(left.types[i]) &&
          v !== null &&
          b[i] !== null &&
          new Decimal(String(v)).minus(String(b[i])).abs().lte(eps)),
    )
  }
  const matches = new Map<number, number>()
  function assign(i: number, seen: Set<number>): boolean {
    return right.rows.some((r, j) => {
      if (seen.has(j) || (c.ordered && i !== j) || !same(left.rows[i], r)) return false
      seen.add(j)
      if (matches.has(j) && !assign(matches.get(j)!, seen)) return false
      matches.set(j, i)
      return true
    })
  }
  const missing = left.rows.filter((_, i) => !assign(i, new Set()))
  const extra = right.rows.filter((_, j) => !matches.has(j))
  let signature = missing.length
    ? extra.length
      ? 'changed'
      : 'missing'
    : extra.length
      ? 'extra'
      : 'match'
  if (
    signature === 'changed' &&
    left.rows.length === 1 &&
    right.rows.length === 1 &&
    left.types.length === 1 &&
    numeric.test(left.types[0])
  ) {
    const a = missing[0][0],
      b = extra[0][0]
    signature =
      a === null
        ? 'null-left'
        : b === null
          ? 'null-right'
          : new Decimal(String(a)).lt(String(b))
            ? 'increase'
            : 'decrease'
  }
  return { missing, extra, signature }
}
