import { exactJSON } from '../../packages/browser-engine/exact'
import { useState } from 'react'
import type { Config, Data } from '../../packages/browser-engine/types'
import { tables } from '../../packages/browser-engine/schema'
import { Dataset } from './table'
import { ArrowDown, Braces, Database, GripHorizontal, KeyRound } from 'lucide-react'

export function Inputs({ c, change }: { c: Config; change: (v: Partial<Config>) => void }) {
  const [draft, set] = useState<string>()
  const [error, fail] = useState('')
  function apply() {
    try {
      const data: Data = exactJSON(draft || '')
      const model = tables(c.ddl)
      if (
        !data ||
        Object.keys(data).length !== model.length ||
        model.some(
          (t) =>
            !Array.isArray(data[t.id]) ||
            data[t.id].length > 32 ||
            data[t.id].some(
              (row) =>
                !row ||
                Object.keys(row).length !== t.columns.length ||
                t.columns.some(
                  (col) =>
                    !(col.id in row) ||
                    (row[col.id] !== null &&
                      !['boolean', 'number', 'string'].includes(typeof row[col.id])),
                ),
            ),
        )
      )
        throw Error('Use one array per table, at most 32 rows and exactly one scalar per column.')
      change({ data })
      set(undefined)
      fail('')
    } catch (e) {
      fail(String(e))
    }
  }
  if (draft !== undefined)
    return (
      <div className="fixture-edit">
        <label>
          Fixture JSON
          <textarea
            rows={16}
            spellCheck={false}
            value={draft}
            onChange={(e) => set(e.target.value)}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <div className="actions">
          <button className="primary" onClick={apply}>
            Apply rows
          </button>
          <button onClick={() => set(undefined)}>Discard edits</button>
        </div>
      </div>
    )
  return (
    <div className="fixture-edit">
      {c.data ? (
        <Dataset data={c.data} />
      ) : (
        <p>
          Search will generate rows from the schema and both queries. Add a fixture to test your own
          records first.
        </p>
      )}
      <button
        onClick={() => {
          try {
            set(
              JSON.stringify(
                c.data ?? Object.fromEntries(tables(c.ddl).map((t) => [t.id, []])),
                null,
                2,
              ),
            )
          } catch (e) {
            fail(String(e))
          }
        }}
      >
        <Braces />
        {c.data ? 'Edit rows' : 'Create fixture'}
      </button>
      {error && <p role="alert">{error}</p>}
    </div>
  )
}

export function MapView({ ddl }: { ddl: string }) {
  const [positions, move] = useState<Record<string, number>>({})
  let model
  try {
    model = tables(ddl)
  } catch (e) {
    return <p role="alert">{String(e)}</p>
  }
  return (
    <div className="mapview">
      {model.map((t) => (
        <section key={t.id} style={{ marginLeft: (positions[t.id] || 0) + '%' }}>
          {t.refs.map((r) => (
            <div className="connector" key={r.local.join()}>
              <ArrowDown />
              {r.parent}.{r.remote.join(', ')} → {r.local.join(', ')}
            </div>
          ))}
          <div className="entity">
            <button
              aria-label={'Position table ' + t.id}
              onKeyDown={(e) => {
                if (e.key === 'ArrowLeft' || e.key === 'ArrowRight')
                  move({
                    ...positions,
                    [t.id]: Math.min(
                      24,
                      Math.max(0, (positions[t.id] || 0) + (e.key === 'ArrowLeft' ? -3 : 3)),
                    ),
                  })
              }}
              onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
              onPointerMove={(e) => {
                if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                  const rect = e.currentTarget.closest('.mapview')!.getBoundingClientRect()
                  move({
                    ...positions,
                    [t.id]: Math.max(
                      0,
                      Math.min(24, (100 * (e.clientX - rect.left)) / rect.width - 40),
                    ),
                  })
                }
              }}
            >
              <Database />
              {t.id}
              <GripHorizontal />
            </button>
            {t.columns.map((k) => (
              <div key={k.id}>
                {k.key ? (
                  <KeyRound />
                ) : t.refs.some((r) => r.local.includes(k.id)) ? (
                  <ArrowDown />
                ) : (
                  <i />
                )}
                <b>{k.id}</b>
                <small>
                  {k.kind}
                  {k.nullable && !k.key ? ' ?' : ''}
                </small>
              </div>
            ))}
          </div>
        </section>
      ))}
      <small>Parents first · ? nullable · drag table headers</small>
    </div>
  )
}
