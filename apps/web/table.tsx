import type { Data, Result, Cell } from '../../packages/browser-engine/types'
export function Grid({
  columns,
  rows,
  highlight = [],
}: {
  columns: string[]
  rows: Cell[][]
  highlight?: Cell[][]
}) {
  const marks = highlight.map((r) => JSON.stringify(r))
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            {columns.map((k, i) => (
              <th key={i}>{k}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const index = marks.indexOf(JSON.stringify(r))
            if (index >= 0) marks.splice(index, 1)
            return (
              <tr key={i} className={index >= 0 ? 'changed' : ''}>
                {r.map((v, j) => (
                  <td key={j}>{v === null ? <em>NULL</em> : String(v)}</td>
                ))}
              </tr>
            )
          })}
        </tbody>
      </table>
      {!rows.length && <p className="small">0 rows</p>}
    </div>
  )
}
export function Dataset({ data }: { data: Data }) {
  return (
    <>
      {Object.entries(data).map(([key, rows]) => (
        <section key={key}>
          <h4>
            {key} · {rows.length} {rows.length === 1 ? 'row' : 'rows'}
          </h4>
          {!!rows.length && <Grid columns={Object.keys(rows[0])} rows={rows.map(Object.values)} />}
        </section>
      ))}
    </>
  )
}
export function Output({
  title,
  value,
  marked,
}: {
  title: string
  value: Result
  marked: Cell[][]
}) {
  return (
    <section>
      <h4>
        {title} · {value.rows.length} {value.rows.length === 1 ? 'row' : 'rows'}
      </h4>
      <Grid {...value} highlight={marked} />
      <small>{value.types.join(' · ')}</small>
    </section>
  )
}
