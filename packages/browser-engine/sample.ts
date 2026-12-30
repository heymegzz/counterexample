import type { Table } from './schema'
import type { Data, Cell, Row, Config } from './types'
import { Decimal } from './exact.ts'

function domain(kind: string, hints: string[], scale: number, i: number): Cell[] {
  if (kind === 'BOOLEAN') return [true, false]
  if (kind === 'VARCHAR') return [...hints, 'completed', 'cancelled', 'A', 'B', '', 'user' + i]
  if (kind === 'DATE' || kind === 'TIMESTAMP')
    return [...hints, '2025-01-01']
      .filter((h) => /^\d{4}-\d\d-\d\d$/.test(h) && Number.isFinite(Date.parse(h)))
      .flatMap((h) =>
        [0, -1, 1].map((delta) =>
          new Date(Date.parse(h) + delta * 86400000).toISOString().slice(0, 10),
        ),
      )
  const step = new Decimal(10).pow(-scale)
  return [
    ...hints
      .filter(
        (h) =>
          /^-?\d+(\.\d+)?$/.test(h) && Math.abs(Number(h)) < 1e12 && new Decimal(h).dp() <= scale,
      )
      .flatMap((h) => [h, new Decimal(h).sub(step).toFixed(), new Decimal(h).add(step).toFixed()]),
    100,
    50,
    0,
    1,
    -1,
    500,
    200,
    300,
    i,
  ]
}

export function sample(tables: Table[], hints: string[], job: Config, n: number) {
  const data: Data = {}
  let state = (job.seed + n * 7919) >>> 0
  function draw(k: number) {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    return state % k
  }
  for (const t of tables) {
    const rows: Row[] = []
    data[t.id] = rows
    if (t.refs.some((r) => !data[r.parent].length)) continue
    const count = [0, 1, job.rows, Math.min(job.rows, 2), job.rows][n] ?? draw(job.rows + 1)
    for (let i = 0; i < count; i++) {
      const row: Row = {}
      for (const c of t.columns) {
        const values = domain(c.kind, hints, c.scale, i + 1)
        let v = n >= 5 ? values[draw(values.length)] : values[(i + n - 1) % values.length]
        if (c.key)
          v =
            (
              {
                VARCHAR: 'k' + (i + 1),
                BOOLEAN: !!(i % 2),
                DATE: '2025-01-' + String(i + 1).padStart(2, '0'),
                TIMESTAMP: '2025-01-' + String(i + 1).padStart(2, '0'),
              } as Row
            )[c.kind] ?? i + 1
        else if (c.nullable && ((n === 3 && i === 0) || (n > 4 && draw(5) === 0))) v = null
        row[c.id] = v
      }
      for (const ref of t.refs) {
        const parent = data[ref.parent]
        const target = parent[n === 2 || n === 3 ? 0 : draw(parent.length)]
        const nullable = ref.local.every((k) =>
          t.columns.some((c) => c.id === k && c.nullable && !c.key),
        )
        ref.local.forEach(
          (k, j) => (row[k] = n === 3 && i === 0 && nullable ? null : target[ref.remote[j]]),
        )
      }
      rows.push(row)
    }
  }
  return data
}
