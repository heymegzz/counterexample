import { useEffect, useState, useRef } from 'react'
import {
  ArrowRight,
  Check,
  RotateCcw,
  Play,
  Database,
  ArrowUpRight,
  Table2,
  CodeXml,
  GitCompareArrows,
  Clipboard,
  Terminal,
  ChevronsRight,
  Fingerprint,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { examples, useRun, configure } from './state'
import { Grid } from './table'
import type { Result } from '../../packages/browser-engine/types'
import { JoinTrace } from './JoinTrace'
import summary from '../../benchmarks/results.json'

function total(r: Result) {
  return r.rows.reduce((sum, row) => sum + Number(row[1]), 0)
}
const money = (n: number) => '₹' + n.toLocaleString('en-IN')

function Query({ source }: { source: string }) {
  const lines = source.replace(/ (FROM|JOIN|GROUP BY) /g, '\n$1 ').split('\n')
  return (
    <pre>
      {lines.map((line, i) => (
        <span key={line} className={line.startsWith('JOIN') ? 'changed-line' : ''}>
          <small>{i + 1}</small>
          <code>
            {line.split(/\b(SELECT|AS|FROM|GROUP BY|SUM|JOIN|ON)\b/g).map((v, k) =>
              k % 2 === 0 ? (
                v
              ) : (
                <b key={k} className={v === 'SUM' ? 'aggregate' : ''}>
                  {v}
                </b>
              ),
            )}
          </code>
        </span>
      ))}
    </pre>
  )
}

function Copy({ text }: { text: string }) {
  const [status, note] = useState('')
  return (
    <button
      aria-label="Copy code"
      className="copy-code"
      onClick={() =>
        navigator.clipboard.writeText(text).then(
          () => note('Copied'),
          () => note('Select the text to copy'),
        )
      }
    >
      {status || (
        <>
          <Clipboard /> Copy
        </>
      )}
    </button>
  )
}

function FreshCase() {
  const { run, result, busy, error, cancel } = useRun()
  const c = examples[0]
  const [seed, setSeed] = useState(42)
  const witness = result?.steps.at(-1)
  return (
    <div className="fresh">
      <div className="actions">
        <button
          onClick={() => {
            if (busy) return cancel()
            const next = result ? seed + 1 : seed
            setSeed(next)
            void run(
              { ...configure(c), budget: 12, rows: 4, data: undefined, seed: next },
              false,
              true,
            )
          }}
        >
          {busy ? 'Cancel' : result ? 'Try the next seed' : 'Generate a different failure'}
          <ArrowRight />
        </button>
        {busy && <small role="status">Running the join against fresh fixtures…</small>}
        {error && <small role="alert">{error}</small>}
      </div>
      {result && (
        <div aria-live="polite" className="generated">
          <strong>
            {result.outcome} · seed {seed}
          </strong>
          <small>
            {result.tested} valid fixtures · {result.iterations} reduction probes
          </small>
          {witness && (
            <>
              <div className="split">
                <div>
                  <h4>Orders</h4>
                  <Grid
                    columns={['Order', 'Customer', 'Amount']}
                    rows={witness.data.orders.map((r) => [r.id, r.customer, r.amount])}
                  />
                </div>
                <div>
                  <h4>Payments</h4>
                  <Grid
                    columns={['Payment', 'Order', 'Paid']}
                    rows={witness.data.payments.map((r) => [r.id, r.order_id, r.paid])}
                  />
                </div>
              </div>
              <div className="split">
                <div>
                  <h4>Reference</h4>
                  <Grid {...witness.left} />
                </div>
                <div>
                  <h4>Candidate</h4>
                  <Grid {...witness.right} />
                </div>
              </div>
            </>
          )}
          <Link to="/history">
            Reopen the saved configuration <ArrowRight />
          </Link>
        </div>
      )}
    </div>
  )
}

export function Intro() {
  const [show, reveal] = useState(false)
  const [mode, select] = useState('SQL')
  const [owner, assign] = useState(1)
  const [playing, motion] = useState(false)
  const demo = useRef<HTMLElement>(null)
  const c = examples[0]
  const { run, result, busy, error } = useRun()
  const step = result?.steps[0]
  const same = step && total(step.left) === total(step.right)
  function runCase(id: number) {
    const data = structuredClone(c.data!)
    data.payments[1].order_id = id
    return run({ ...configure(c), data }, true)
  }
  useEffect(() => {
    void runCase(1)
  }, [])
  function toggle() {
    assign(owner === 1 ? 2 : 1)
    reveal(true)
    void runCase(owner === 1 ? 2 : 1)
  }
  function inspect() {
    if (show || error) void runCase(owner)
    reveal(true)
    select('SQL')
    motion(true)
    requestAnimationFrame(() =>
      demo.current?.scrollIntoView({
        block: 'center',
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      }),
    )
  }
  const linked = owner === 2
  const command = 'pip install .\ncounterexample replay examples/fanout.json'
  return (
    <>
      <div className="stage">
        <div className="hero">
          <div className="pitch">
            <div className="kicker">
              <span />
              SQL correctness testing
            </div>
            <h1>
              Your SQL runs.
              <br />
              But is it <em>right?</em>
            </h1>
            <p>
              Generate the data that exposes hidden SQL errors. Compare queries, isolate failing
              examples and turn mistakes into regression tests.
            </p>
            <div className="actions">
              <button className="primary" onClick={inspect}>
                {show ? 'Replay comparison' : 'Find a counterexample'} <ArrowRight />
              </button>
              <Link className="button" to="/examples">
                Explore examples <ArrowUpRight />
              </Link>
            </div>
            <div className="local">
              <Database /> Runs locally in your browser <span /> DuckDB-Wasm
            </div>
          </div>
          <JoinTrace linked={linked} customer={linked ? 'B' : 'A'} onSelect={toggle} />
        </div>
        <section ref={demo} className="demo" aria-label="Live SQL comparison">
          <div className="labtop">
            <div className="labtitle">
              <span className="livelight" /> Live example <i /> <b>Revenue by customer</b>
            </div>
            <div className="labtools">
              {['SQL', 'Data'].map((label, i) => (
                <button key={label} aria-pressed={mode === label} onClick={() => select(label)}>
                  {i ? <Table2 /> : <CodeXml />}
                  {label}
                </button>
              ))}
              <button
                className="icon"
                aria-label="Reset demonstration"
                onClick={() => {
                  assign(1)
                  select('SQL')
                  reveal(false)
                  void runCase(1)
                }}
              >
                <RotateCcw />
              </button>
            </div>
          </div>
          {mode === 'SQL' ? (
            <div className="codepair">
              {[c.reference, c.candidate].map((q, i) => (
                <div key={q}>
                  <div className="query-label">
                    <strong>
                      <span>{i ? 'B' : 'A'}</span>
                      {i ? 'Candidate' : 'Reference'}
                    </strong>
                    <Copy text={q} />
                  </div>
                  <Query source={q} />
                </div>
              ))}
            </div>
          ) : (
            <div className="inputs">
              <div>
                <h4>Orders</h4>
                <Grid
                  columns={['Order', 'Customer', 'Amount']}
                  rows={c.data!.orders.map((r) => [r.id, r.customer, money(Number(r.amount))])}
                />
              </div>
              <div>
                <h4>Payments</h4>
                <Grid
                  columns={['Payment', 'For order', 'Paid']}
                  rows={c.data!.payments.map((p, i) => [
                    p.id,
                    i ? owner : p.order_id,
                    money(Number(p.paid)),
                  ])}
                />
              </div>
            </div>
          )}
          {error ? (
            <pre role="alert">{error}</pre>
          ) : step ? (
            <>
              <div className="totals">
                {[step.left, step.right].map((s, i) => (
                  <div key={i}>
                    <small>{i ? 'Candidate' : 'Reference'} total</small>
                    <strong>{money(total(s))}</strong>
                  </div>
                ))}
                <div className="equal">{same ? '=' : '≠'}</div>
              </div>
              {show && (
                <div
                  className={'reveal ' + (playing ? 'replaying' : '')}
                  onAnimationEnd={() => motion(false)}
                  aria-live="polite"
                >
                  <div className="explanation">
                    <h3>
                      {step.signature === 'match'
                        ? 'Each customer appears once.'
                        : 'Same total. Different customers.'}
                    </h3>
                    <p>
                      {step.signature === 'match'
                        ? 'Each order now has one matching payment. The join preserves both order amounts in this fixture.'
                        : c.why}
                    </p>
                    <Link to={'/playground?case=' + c.id + (linked ? '&owner=2' : '')}>
                      Open in playground <ArrowUpRight />
                    </Link>
                  </div>
                  <Grid
                    columns={['Customer', 'Reference', 'Candidate', 'Evidence']}
                    rows={step.left.rows.map(([id, v]) => {
                      const actual = step.right.rows.find((r) => r[0] === id)
                      return [
                        id,
                        money(Number(v)),
                        actual ? money(Number(actual[1])) : '—',
                        !actual ? 'Missing' : v === actual[1] ? 'Retained' : 'Duplicated',
                      ]
                    })}
                    highlight={[]}
                  />
                </div>
              )}
              <div className="demofoot">
                {same ? (
                  <strong className="good">
                    <Check /> Totals match
                  </strong>
                ) : (
                  <strong>Totals differ</strong>
                )}
                <div className="actions">
                  <button onClick={toggle}>
                    {linked ? 'Recreate the error' : 'Move payment #2 to B'} <GitCompareArrows />
                  </button>
                  <button onClick={() => reveal(!show)}>
                    {show ? 'Hide customers' : 'Compare customers'} <Play />
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="wait" role="status">
              <Database />
              {busy ? 'Executing both queries in DuckDB…' : 'Preparing the local database…'}
            </div>
          )}
        </section>
      </div>
      <section className="band trace-story">
        <div>
          <label className="kicker">Trace the join</label>
          <h2>Follow the ₹500 order.</h2>
          <p>
            Customer A splits one payment into ₹300 and ₹200. Joining on the order ID repeats the
            full order amount for each payment. B has no payment, so the join leaves B out.
          </p>
          <button
            onClick={() => {
              select('Data')
              inspect()
              select('Data')
            }}
          >
            Inspect input rows <ArrowRight />
          </button>
        </div>
        <div className="ledger">
          {c.data!.orders.map((r, i) => (
            <div key={i}>
              <strong>{r.customer} · ₹500</strong>
              <span>
                <ChevronsRight />
              </span>
              <div>
                {i === 0 ? (
                  <>
                    <b>₹300</b>
                    <b>₹200</b>
                  </>
                ) : (
                  <small>0 payments</small>
                )}
              </div>
              <span>
                <ChevronsRight />
              </span>
              <em>{i === 0 ? '2 × ₹500' : '0 × ₹500'}</em>
            </div>
          ))}
        </div>
        <FreshCase />
      </section>
      <section className="band">
        <div className="sectiontitle">
          <h2>Try a different failure</h2>
          <Link to="/examples">
            All {examples.length} cases <ArrowRight />
          </Link>
        </div>
        <Library subset={[1, 2, 6]} />
      </section>
      <section className="band closing">
        <div>
          <label className="kicker">Under the hood</label>
          <h2>From queries to a regression test</h2>
          <p>
            Start with the constants in your SQL. Generate related rows, compare both outputs and
            rerun the failure with fewer records until further deletions stop helping or the budget
            runs out.
          </p>
          <Link to="/docs/algorithms">
            Explore the search algorithm <ArrowRight />
          </Link>
        </div>
        <div>
          <div className="benchmini">
            <strong>{((100 * summary.detected) / summary.runs).toFixed(1)}%</strong>
            <Link to="/benchmarks">
              {summary.detected} of {summary.runs} faulty runs detected <ArrowUpRight />
            </Link>
          </div>
          <div className="cli">
            <div>
              <Terminal /> Local CLI <Copy text={command} />
            </div>
            <pre>{command}</pre>
          </div>
          <p className="privacy">
            <Fingerprint />
            Private queries and generated rows stay on your device.
          </p>
        </div>
      </section>
    </>
  )
}

export function Library({
  subset = examples.map((_, i) => i),
  catalog = examples,
}: {
  subset?: number[]
  catalog?: typeof examples
}) {
  return (
    <div className="library">
      {subset.map((i) => {
        const c = catalog[i]
        return (
          <Link key={c.id} to={'/playground?case=' + c.id}>
            <strong>{c.title}</strong>
            <span>{c.why}</span>
            <ArrowRight />
          </Link>
        )
      })}
    </div>
  )
}
