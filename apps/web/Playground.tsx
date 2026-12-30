import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Play, Square, History } from 'lucide-react'
import { useRun, configure, examples, read, save } from './state'
import { Schema } from './Schema'
import Editor from './Editor'
import { Evidence } from './Evidence'
import { Options } from './Options'
import type { Config } from '../../packages/browser-engine/types'

export default function Workbench() {
  const [params, route] = useSearchParams()
  const preset = examples.find((c) => c.id === params.get('case'))
  const saved = read<{ date: number; config: Config }[]>('runs', []).find(
    (s) => String(s.date) === params.get('run'),
  )
  function initial() {
    if (saved) return saved.config
    if (!preset) return read('draft', configure(examples[1]))
    const cfg = configure(preset)
    if (cfg.id === examples[0].id && params.get('owner') === '2' && cfg.data) {
      cfg.data = structuredClone(cfg.data)
      cfg.data.payments[1].order_id = 2
    }
    return cfg
  }
  const [c, set] = useState<Config>(initial)
  const [width, resize] = useState(302),
    [issue, fail] = useState('')
  const { run, busy, result, error, cancel, reset } = useRun()
  const single = ['Invariant', 'Metamorphic'].includes(c.mode || '')
  const results = useRef<HTMLDivElement>(null)
  function change(v: Partial<Config>) {
    reset()
    set({ ...c, ...v })
    fail('')
  }
  function execute(replay = false) {
    if (busy) return
    void run(c, replay, true).then((r) => {
      if (r) requestAnimationFrame(() => results.current?.scrollIntoView({ block: 'nearest' }))
    })
  }
  useEffect(() => {
    save('draft', c)
  }, [c])
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault()
        execute()
      }
      if (e.key === 'Escape') cancel()
    }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  })
  async function load(file: File) {
    try {
      if (file.size > 75000) throw Error('Maximum import 75 KB')
      const raw = JSON.parse(await file.text())
      if (!['ddl', 'reference', 'candidate'].every((k) => typeof raw[k] === 'string') || !raw.data)
        throw Error('Expected a Counterexample fixture')
      change({ ...configure(examples[1]), ...raw, title: 'Imported case', id: 'import' })
    } catch (e) {
      fail(String(e))
    }
  }
  return (
    <>
      <div className="pagehead">
        <h2>Playground</h2>
        <div className="actions">
          <select
            aria-label="Load example"
            value={c.id}
            onChange={(e) => {
              const id = e.target.value
              change(configure(examples.find((x) => x.id === id)!))
              route({ case: id })
            }}
          >
            {c.id === 'import' && <option value="import">Imported case</option>}
            {examples.map((x) => (
              <option key={x.id} value={x.id}>
                {x.title}
              </option>
            ))}
          </select>
          <label className="button">
            Import fixture
            <input
              type="file"
              accept=".json"
              hidden
              onChange={(e) => {
                if (e.target.files?.[0]) void load(e.target.files[0])
                e.target.value = ''
              }}
            />
          </label>
          {c.data && (
            <button disabled={busy} onClick={() => execute(true)}>
              <History /> Replay
            </button>
          )}
          <button className="primary" onClick={() => (busy ? cancel() : execute())}>
            {busy ? (
              <>
                <Square /> Cancel
              </>
            ) : (
              <>
                <Play /> Run tests
              </>
            )}
          </button>
        </div>
      </div>
      <div className="desk" style={{ gridTemplateColumns: width + 'px 10px minmax(0,1fr)' }}>
        <aside>
          <Schema c={c} change={change} />
        </aside>
        <div
          className="grip"
          role="separator"
          tabIndex={0}
          aria-label="Schema width"
          aria-valuenow={width}
          aria-valuemin={240}
          aria-valuemax={460}
          aria-orientation="vertical"
          onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId))
              resize(
                Math.min(
                  460,
                  Math.max(
                    240,
                    e.clientX - e.currentTarget.parentElement!.getBoundingClientRect().left,
                  ),
                ),
              )
          }}
          onKeyDown={(e) => {
            if (e.key.startsWith('Arrow'))
              resize(Math.min(460, Math.max(240, width + (e.key === 'ArrowLeft' ? -10 : 10))))
          }}
        />
        <div className="workspace">
          <div className="params">
            <Options c={c} change={change} />
          </div>
          <div className={single ? '' : 'split'}>
            <Editor
              title={single ? 'SQL under test' : 'Reference SQL'}
              value={c.reference}
              onChange={(reference) => change({ reference })}
            />
            {!single && (
              <Editor
                title={c.mode === 'AI evaluation' ? 'Generated SQL' : 'Candidate SQL'}
                value={c.candidate}
                onChange={(candidate) => change({ candidate })}
              />
            )}
          </div>
          <div ref={results}>
            {(issue || error) && <pre role="alert">{issue || error}</pre>}
            {busy ? (
              <p role="status">Running local DuckDB checks… Escape to stop.</p>
            ) : result ? (
              <Evidence r={result} c={c} />
            ) : (
              <p className="note">
                ⌘ / Ctrl + Enter to run. Test results appear here. Valid fixtures must satisfy the
                declared constraints.
              </p>
            )}
          </div>
        </div>
      </div>
    </>
  )
}
