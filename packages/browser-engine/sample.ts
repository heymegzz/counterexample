import type { Table, Column } from './schema'
import type { Data, Cell, Row, Config } from './types'
import type { Observation } from './ast'
import { Decimal } from './exact.ts'

export type Targets = Record<string, string[]>
export function targets(model: Table[], facts: Observation[]) {
  const result: Targets = Object.create(null)
  for (const t of model)
    for (const c of t.columns) {
      result[t.id + '.' + c.id] = [
        ...new Set(
          facts
            .filter((x) => (!x.table || x.table === t.id) && x.column === c.id)
            .flatMap((x) => x.values),
        ),
      ].slice(0, 24)
    }
  for (const t of [...model].reverse())
    for (const r of t.refs) {
      r.local.forEach((k, j) => {
        const id = r.parent + '.' + r.remote[j]
        result[id] = [...new Set([...result[t.id + '.' + k], ...result[id]])].slice(0, 24)
      })
    }
  return result
}

function valid(v: Cell, c: Column) {
  if (v === null) return c.nullable
  return c.checks.every(({ op, value }) => {
    const d = ['VARCHAR', 'DATE', 'TIMESTAMP', 'BOOLEAN'].includes(c.kind)
      ? String(v) > value
        ? 1
        : String(v) < value
          ? -1
          : 0
      : new Decimal(String(v)).cmp(value)
    return (
      {
        '>': d > 0,
        '>=': d >= 0,
        '=': d === 0,
        '<>': d !== 0,
        '!=': d !== 0,
        '<': d < 0,
        '<=': d <= 0,
      } as Record<string, boolean>
    )[op]
  })
}

function pool(c: Column, hints: string[], edge: boolean, custom?: Cell[]) {
  const { id, kind, scale } = c
  const values: Cell[] = []
  const pins = custom?.map(String) ?? [
    ...hints,
    ...c.checks.map((k) => k.value),
    ...(c.fallback == null ? [] : [c.fallback]),
  ]
  const seq = Array.from({ length: 25 }, (_, i) => i + 1)
  if (kind === 'VARCHAR') {
    values.push(...pins)
    if (!custom) {
      if (/name|owner|customer|person/.test(id))
        values.push('Aditi', 'Rahul', 'Customer A', 'Customer B')
      else if (/state|status|stage/.test(id))
        values.push('completed', 'cancelled', 'pending', 'refunded')
      else values.push('A', 'B', 'completed', 'pending')
      if (edge) values.push('', ' ', 'a', '0')
      values.push(...seq.map((n) => id + '-' + n))
    }
  } else if (kind === 'DATE' || kind === 'TIMESTAMP') {
    for (const v of [...pins, ...(custom ? [] : ['2025-01-01'])]) {
      if (!/^\d{4}-\d{2}-\d{2}([T ]\d\d:\d\d:\d\d)?$/.test(v)) continue
      const d = Date.parse(v.replace(' ', 'T') + 'Z')
      if (!Number.isFinite(d)) continue
      for (const jump of custom ? [0] : [0, -1, ...seq, 26, 27, 28]) {
        const date = new Date(d + jump * (kind === 'DATE' ? 86400000 : 1000))
          .toISOString()
          .replace('T', ' ')
        if (/^\d{4}-/.test(date)) values.push(date.slice(0, kind === 'DATE' ? 10 : 19))
      }
    }
  } else if (kind === 'BOOLEAN') {
    values.push(
      ...[true, false].filter((v) => !custom || pins.some((x) => x.toLowerCase() === String(v))),
    )
  } else {
    const fixed = kind === 'DECIMAL'
    const unit = new Decimal(10).pow(-scale)
    const bound = fixed
      ? new Decimal(10).pow(c.precision - scale)
      : new Decimal(2).pow(kind === 'BIGINT' ? 63 : 31)
    const min = fixed ? bound.negated().plus(unit) : bound.negated()
    function add(n: Decimal) {
      if (n.gte(min) && n.lt(bound) && n.dp() <= scale)
        values.push(fixed || n.abs().gt(Number.MAX_SAFE_INTEGER) ? n.toFixed(scale) : n.toNumber())
    }
    for (const pin of pins) {
      if (!/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d{1,3})?$/i.test(pin)) continue
      const n = new Decimal(pin)
      add(n)
      if (!custom) {
        add(n.minus(unit))
        add(n.plus(unit))
        if (c.checks.some((x) => x.value === pin))
          for (let i = 2; i <= 27; i++) {
            add(n.plus(unit.times(i)))
            add(n.minus(unit.times(i)))
          }
      }
    }
    if (!custom) {
      const ordinary = /amount|total|price|debit|fee|paid|cost/.test(id)
        ? [100, 50, 500, 200, 300]
        : [1, 2, 3, 4, 101, 1024]
      ordinary.forEach((v) => add(new Decimal(v)))
      if (edge)
        [
          new Decimal(0),
          new Decimal(-1),
          bound.sub(unit),
          min,
          new Decimal('9007199254740993'),
        ].forEach(add)
      for (let i = 5; i <= 31; i++) add(new Decimal(i))
    }
  }
  return [...new Set(values)].filter((v) => valid(v, c))
}

export function plan(model: Table[], hints: Targets, job: Config) {
  const pools: Record<string, Cell[]> = {}
  const edge = job.profile !== 'realistic'
  for (const t of model)
    for (const c of t.columns) {
      const path = t.id + '.' + c.id
      const custom = job.domains?.[path]
      if (custom && (!Array.isArray(custom) || !custom.length || custom.length > 64))
        throw Error('Supply 1–64 choices for ' + path)
      pools[path] = pool(c, hints[path], edge, custom)
      if (!pools[path].length) throw Error('No admissible domain for ' + path)
    }
  if (Object.keys(job.domains || {}).some((k) => !Object.hasOwn(pools, k)))
    throw Error('Unknown domain column')
  return function sample(n: number) {
    const data: Data = {}
    let state = (job.seed + n * 7919) >>> 0
    function draw(k: number) {
      state = (Math.imul(1664525, state) + 1013904223) >>> 0
      return Math.floor((state * k) / 4294967296)
    }
    for (const t of model) {
      const rows: Row[] = []
      data[t.id] = rows
      if (!n) continue
      const column = (id: string) => t.columns.find((c) => c.id === id)!
      const drivers = new Set(t.keys.filter((k) => k.length === 1).flat())
      for (const key of t.keys)
        if (!key.some((a) => drivers.has(a))) drivers.add(key[(n - 1) % key.length])
      let count =
        [
          0,
          1,
          job.rows,
          Math.min(2, job.rows),
          job.rows,
          job.rows,
          job.rows,
          job.rows,
          job.rows,
          job.rows,
        ][n] ?? draw(job.rows + 1)
      if (
        n === 2 &&
        model.length === 2 &&
        !t.refs.length &&
        model.some((a) => a.refs.some((r) => r.parent === t.id))
      )
        count = 1
      if (n === 5 && !t.refs.length && model.some((a) => a.refs.some((r) => r.parent === t.id)))
        count = 0
      if (n === 6 && t.refs.length) count = 0
      if (t.refs.some((r) => !data[r.parent].length && r.local.some((k) => !column(k).nullable)))
        continue
      const used = t.keys.map(() => new Set())
      for (let i = 0; i < count; i++) {
        for (let attempt = 0; attempt < Math.min(32, Math.max(2, job.rows * 2)); attempt++) {
          const row: Row = {}
          for (const c of t.columns) {
            const values = pools[t.id + '.' + c.id]
            let idx = [0, 0, 0, 0, 1, 2, 0, 0, 1, 2][n] ?? draw(values.length)
            if (drivers.has(c.id)) idx = n < 10 ? i + attempt + (n <= 3 ? 0 : n - 3) : idx + attempt
            else if (n === 2 || n === 7) idx = i
            else if (c.nullable && edge && ((n === 3 && !i) || (n > 9 && !draw(6)))) {
              row[c.id] = null
              continue
            }
            row[c.id] = values[idx % values.length]
          }
          let possible = true
          for (const [j, r] of t.refs.entries()) {
            const parents = data[r.parent].filter((p) => r.remote.every((k) => p[k] != null))
            const optional = r.local.every((k) => column(k).nullable)
            if (optional && (!parents.length || (n === 3 && !i && edge))) {
              for (const key of r.local) row[key] = null
              continue
            }
            if (!parents.length) {
              possible = false
              break
            }
            const repeat = [2, 3].includes(n) && !r.local.some((k) => drivers.has(k))
            let index = n < 10 ? (repeat ? 0 : i) : draw(parents.length)
            if ([7, 8].includes(n)) index = (j + n) % 2 ? i : 0
            if (attempt) index += Math.floor(attempt / parents.length ** j)
            const parent = parents[index % parents.length]
            r.local.forEach((key, m) => {
              row[key] = parent[r.remote[m]]
            })
          }
          if (!possible) break
          const keys = t.keys.map((tuple) =>
            tuple.some((k) => row[k] === null) ? null : JSON.stringify(tuple.map((k) => row[k])),
          )
          if (keys.some((v, j) => v != null && used[j].has(v))) continue
          if (t.columns.some((c) => !valid(row[c.id], c))) continue
          keys.forEach((v, j) => used[j].add(v))
          rows.push(row)
          break
        }
      }
    }
    return data
  }
}
