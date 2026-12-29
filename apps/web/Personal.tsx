import { useState } from 'react'
import { Link } from 'react-router-dom'
import { read, save } from './state'
import type { Config } from '../../packages/browser-engine/types'
export function Personal({ history = false }) {
  const [runs, set] = useState(read<{ date: number; config: Config; status: string }[]>('runs', []))
  function clear(keys: string[]) {
    if (!confirm('Delete ' + keys.join(' and ') + ' from this device?')) return
    keys.forEach((k) => localStorage.removeItem('ce:' + k))
    if (keys.includes('runs')) set([])
  }
  if (history)
    return (
      <>
        <h2>History</h2>
        <p>Last 25 local configurations. Open a run to regenerate its fixtures.</p>
        {!runs.length ? (
          <Link to="/playground">Start your first check →</Link>
        ) : (
          <>
            {runs.map((x) => (
              <Link key={x.date} to={'/playground?run=' + x.date} className="log">
                <b>{x.config.title}</b>
                <span>{x.status}</span>
                <small>{new Date(x.date).toLocaleString()}</small>
              </Link>
            ))}
            <button onClick={() => clear(['runs'])}>Clear history</button>
          </>
        )}
      </>
    )
  return (
    <>
      <h2>Settings</h2>
      <p>Defaults apply when opening a new example.</p>
      <section className="panel">
        {Object.entries({ seed: 42, budget: 12, rows: 4 }).map(([key, value]) => (
          <label key={key}>
            {key}
            <input
              type="number"
              min={key === 'seed' ? 0 : 1}
              max={key === 'seed' ? 4294967295 : key === 'budget' ? 100 : 24}
              defaultValue={read(key, value)}
              onChange={(e) => {
                if (e.target.validity.valid && e.target.value) save(key, +e.target.value)
              }}
            />
          </label>
        ))}
        <label>
          Appearance
          <select
            value={read('theme', 'light')}
            onChange={(e) => {
              save('theme', e.target.value)
              location.reload()
            }}
          >
            <option>light</option>
            <option>dark</option>
          </select>
        </label>
      </section>
      <p>
        Local storage contains SQL, drafts and fixtures in plain text. Anyone with this browser
        profile can read it.
      </p>
      <button onClick={() => clear(['runs', 'draft'])}>Clear saved work</button>
    </>
  )
}
