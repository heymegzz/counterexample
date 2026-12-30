import { Inputs, MapView } from './Fixture'
import {
  Workflow,
  Braces,
  Table2,
  Terminal,
  Database,
  CircleDot,
  ChevronRight,
  Shuffle,
} from 'lucide-react'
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
  const [view, display] = useState('Schema')
  const entries = [
    ['Schema', Braces],
    ['Data', Table2],
    ['Relations', Workflow],
  ] as const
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
        <div className="desk-title">
          <span>
            <Terminal />
          </span>
          <div>
            <small>SQL workspace</small>
            <h2>Playground</h2>
          </div>
        </div>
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
        <aside data-view={view}>
          <div className="side-tabs">
            {entries.map(([v, Icon]) => (
              <button key={v} aria-pressed={view === v} onClick={() => display(v)}>
                <Icon />
                {v}
              </button>
            ))}
          </div>
          <div hidden={view !== 'Schema'}>
            <Schema c={c} change={change} />
          </div>
          {view === 'Data' && <Inputs c={c} change={change} />}
          {view === 'Relations' && <MapView ddl={c.ddl} />}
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
          <div className="case-intent">
            <span>
              <CircleDot /> {c.title}
            </span>
            <p>{c.why || 'Inspect the difference between the expected and actual result.'}</p>
          </div>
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
          <div ref={results} className="result-area">
            {(issue || error) && <pre role="alert">{issue || error}</pre>}
            {busy ? (
              <div className="running" role="status">
                <span className="activity" />
                Running local DuckDB checks… Escape to stop.
              </div>
            ) : result ? (
              <Evidence r={result} c={c} />
            ) : (
              <div className="ready-block">
                <div>
                  <Database /> <strong>Ready to test</strong> <small>DuckDB-Wasm</small>
                </div>
                <div>
                  <button onClick={() => display(c.data ? 'Data' : 'Relations')}>
                    {c.data ? 'Inspect the input rows' : 'Inspect relationships'}
                    <ChevronRight />
                  </button>
                  <button
                    onClick={() => change({ seed: (c.seed + 1) % 4294967296, data: undefined })}
                  >
                    <Shuffle /> Next seed
                  </button>
                  <kbd>⌘ / Ctrl + Enter</kbd>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  )
}
