import { useState } from 'react'
import { tables } from '../../packages/browser-engine/schema'
import type { Config } from '../../packages/browser-engine/types'
import Editor from './Editor'

export function Schema({ c, change }: { c: Config; change: (patch: Partial<Config>) => void }) {
  const [name, setName] = useState('events')
  const [columns, set] = useState(['id INT PRIMARY KEY'])
  const [error, fail] = useState('')
  function accept(ddl: string) {
    try {
      tables(ddl)
      change({ ddl, data: undefined })
      fail('')
    } catch (e) {
      fail(String(e))
    }
  }
  let diagnostic = ''
  try {
    tables(c.ddl)
  } catch (e) {
    diagnostic = String(e)
  }
  return (
    <>
      <Editor title="Schema" value={c.ddl} onChange={(ddl) => change({ ddl, data: undefined })} />
      <details>
        <summary>Build a table</summary>
        <input aria-label="New table name" value={name} onChange={(e) => setName(e.target.value)} />
        {columns.map((v, i) => (
          <div className="actions" key={i}>
            <input
              aria-label={'Column definition ' + (i + 1)}
              value={v}
              onChange={(e) => set(columns.map((s, j) => (j === i ? e.target.value : s)))}
            />
            <button onClick={() => set(columns.filter((_, j) => j !== i))}>Remove</button>
          </div>
        ))}
        <div className="actions">
          <button onClick={() => set([...columns, 'amount INT'])}>Add column</button>
          <button
            onClick={() =>
              accept(c.ddl + '\nCREATE TABLE ' + name + ' (' + columns.join(', ') + ');')
            }
          >
            Add table
          </button>
        </div>
      </details>
      <label className="button">
        Import schema
        <input
          hidden
          type="file"
          accept=".json,.sql"
          onChange={async (e) => {
            const file = e.target.files?.[0]
            if (!file) return
            try {
              if (file.size > 16000) throw Error('Schema file exceeds 16 KB')
              const value = await file.text()
              accept(file.name.endsWith('.json') ? JSON.parse(value).ddl : value)
            } catch (ex) {
              fail(String(ex))
            }
          }}
        />
      </label>
      <div role="alert">{error || diagnostic}</div>
    </>
  )
}
