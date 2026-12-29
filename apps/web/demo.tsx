import { useEffect, useState } from 'react'
import { ArrowRight, Check, RotateCcw, Play, Database, GitCompareArrows } from 'lucide-react'
import { Link } from 'react-router-dom'
import { examples, useRun, configure } from './state'
import { Grid } from './table'
import type { Result } from '../../packages/browser-engine/types'

function total(r: Result) {
  return r.rows.reduce((sum, row) => sum + Number(row[1]), 0)
}
const money = (n: number) => '₹' + n.toLocaleString('en-IN')
function Snippet({ candidate = false }) {
  return (
    <pre>
      <b>SELECT</b> customer, <i>SUM</i>(amount)
      <br />
      <b>FROM</b> orders
      {candidate && (
        <>
          {' '}
          o<br />
          <mark>JOIN payments p ON o.id = p.order_id</mark>
        </>
      )}
      <br />
      <b>GROUP BY</b> customer
    </pre>
  )
}
export function Intro() {
  const [show, reveal] = useState(false)
  const { run, result, busy, error } = useRun()
  const c = examples[0]
  const step = result?.steps[0]
  const same = step && total(step.left) === total(step.right)
  useEffect(() => {
    void run(configure(c), true)
  }, [])
  return (
    <>
      <div className="hero">
        <div className="pitch">
          <label className="kicker">
            <span />
            SQL correctness testing
          </label>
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
            <button
              className="primary"
              onClick={() => {
                reveal(true)
                if (show || error) void run(configure(c), true)
              }}
            >
              {show ? 'Replay comparison' : 'Find a counterexample'} <ArrowRight />
            </button>
            <Link className="button" to="/examples">
              Explore examples
            </Link>
          </div>
          <div className="local">
            <Database /> Runs in your browser · DuckDB-Wasm
          </div>
        </div>
        <section className="demo">
          <div className="toolbar">
            <strong>
              <GitCompareArrows /> Revenue by customer
            </strong>
            <button
              className="icon"
              aria-label="Reset demonstration"
              onClick={() => {
                reveal(false)
                void run(configure(c), true)
              }}
            >
              <RotateCcw />
            </button>
          </div>
          <div className="codepair">
            {['Reference', 'Candidate'].map((label, i) => (
              <div key={i}>
                <small>{label}</small>
                <Snippet candidate={!!i} />
              </div>
            ))}
          </div>
          {error ? (
            <p role="alert">{error}</p>
          ) : !step ? (
            <p aria-live="polite">{busy ? 'Running SQL locally…' : 'Preparing local database…'}</p>
          ) : (
            <>
              <div className="totals">
                {[step.left, step.right].map((v, i) => (
                  <div key={i}>
                    <small>{i ? 'Candidate' : 'Reference'} total</small>
                    <strong>{money(total(v))}</strong>
                  </div>
                ))}
                <span className={same ? 'good' : ''}>{same ? '=' : '≠'}</span>
              </div>
              {show && (
                <div className="reveal">
                  <Grid
                    columns={['Customer', 'Reference', 'Candidate', 'Evidence']}
                    rows={step.left.rows.map(([id, v]) => {
                      const actual = step.right.rows.find((r) => r[0] === id)
                      return [
                        id,
                        money(Number(v)),
                        actual ? money(Number(actual[1])) : '—',
                        actual ? 'Duplicated' : 'Missing',
                      ]
                    })}
                    highlight={[]}
                  />
                  <p>{c.why}</p>
                  <Link to="/playground?case=attribution">
                    Generate another fixture <ArrowRight />
                  </Link>
                </div>
              )}
              <div className="demofoot">
                {same ? (
                  <strong className="good">
                    <Check /> Totals match
                  </strong>
                ) : (
                  <span>Totals differ</span>
                )}
                <button onClick={() => reveal(!show)}>
                  {show ? 'Hide customers' : 'Compare customers'} <Play />
                </button>
              </div>
            </>
          )}
        </section>
      </div>
      <section className="band">
        <h2>Same total. Different customers.</h2>
        <p>
          Two ₹500 orders belong to A and B. A pays ₹300 and ₹200. The inner join counts A twice and
          drops B. Both totals still read ₹1,000.
        </p>
        <div className="flow">
          <div>
            Orders
            <br />
            <b>A · ₹500</b>
            <br />
            <b>B · ₹500</b>
          </div>
          <span>×</span>
          <div>
            Payments
            <br />
            <b>A · ₹300</b>
            <br />
            <b>A · ₹200</b>
          </div>
          <span>→</span>
          <div>
            Joined orders
            <br />
            <em>A · ₹500</em>
            <br />
            <em>A · ₹500</em>
          </div>
        </div>
      </section>
      <section className="band">
        <h2>Try a different failure</h2>
        <Library subset={[1, 2, 6]} />
      </section>
      <section className="band">
        <h2>From SQL to a regression test</h2>
        <p>
          Parse both queries. Build linked rows around their filters. Compare every occurrence, then
          remove rows and rerun the check after each deletion.
        </p>
        <p>
          Queries, fixtures and history stay on your device. Only the public catalog and benchmark
          metadata use the API.
        </p>
        <pre>pip install .{'\n'}counterexample replay examples/fanout.json</pre>
        <Link to="/docs/algorithms">Read the algorithm guide →</Link>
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
