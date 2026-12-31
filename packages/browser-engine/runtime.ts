import * as duck from 'duck-block'
import wasm from '@duckdb/duckdb-wasm/dist/duckdb-eh.wasm?url'
import type { Table } from './schema'
import { inserts } from './schema'
import type { Data, Result } from './types'

export async function open(model: Table[]) {
  const db = await duck.createDuckDB(
    { mvp: { mainModule: wasm, mainWorker: '' }, eh: { mainModule: wasm, mainWorker: '' } },
    new duck.VoidLogger(),
    duck.BROWSER_RUNTIME,
  )
  await db.instantiate(() => {})
  db.open({
    allowUnsignedExtensions: false,
    query: { castBigIntToDouble: false, castDecimalToDouble: false },
  })
  const conn = db.connect()
  const run = (sql: string) => conn.query(sql)
  run('SET enable_external_access=false')
  run("SET memory_limit='96MB'")
  run('SET threads=1')
  run('SET lock_configuration=true')
  model.forEach((t) => run(t.sql))
  function query(sql: string): Result {
    const meta = run('DESCRIBE ' + sql).toArray()
    if (meta.length > 32) throw Error('Maximum 32 result columns')
    const types: string[] = meta.map((x) => x.column_type)
    if (
      types.some(
        (t) =>
          !/^(U?(BIGINT|INTEGER|HUGEINT|TINYINT|SMALLINT)|DOUBLE|DECIMAL.*|FLOAT|BOOLEAN|DATE|TIMESTAMP|VARCHAR|NULL)$/.test(
            t,
          ),
      )
    )
      throw Error('Unsupported output type')
    const aliases = types.map((_, i) => 'v' + i)
    const projections = aliases.map((k) => 'CAST(' + k + ' AS VARCHAR) AS ' + k)
    const values = run(
      'SELECT ' +
        projections.join(',') +
        ' FROM (' +
        sql +
        ') AS answer(' +
        aliases.join(',') +
        ') LIMIT 201',
    )
    const rows = values.toArray().map((r) => aliases.map((k) => r[k] as string | null))
    if (rows.length > 200 || JSON.stringify(rows).length > 64000)
      throw Error('Output exceeds 200 rows or 64 KB')
    return { columns: meta.map((x) => x.column_name), types, rows }
  }
  return (data: Data, queries: string[]) => {
    run('BEGIN TRANSACTION')
    try {
      try {
        for (const sql of inserts(model, data)) run(sql)
      } catch (e) {
        if (/Constraint Error|Conversion Error|Out of Range Error/.test(String(e)))
          throw Error('Fixture constraint: ' + String(e).slice(0, 300))
        throw e
      }
      return queries.map(query)
    } finally {
      run('ROLLBACK')
    }
  }
}
