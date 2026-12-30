import { useState } from 'react'
import logs from '../../benchmarks/runs.json'
import report from '../../benchmarks/results.json'
import { repo } from './state'
import { Grid } from './table'
export default function Bench() {
  const [max, setMax] = useState(report.budget)
  const [seed, filter] = useState('Both')
  const current = logs.filter((r) => seed === 'Both' || String(r.seed) === seed)
  const faults = current.filter((r) => !r.control)
  const controls = current.filter((r) => r.control)
  const hit = (r: (typeof logs)[number], n: number) => r.trials.slice(0, n).some((t) => t.detected)
  const count = (n: number) => faults.filter((r) => hit(r, n)).length
  const bars = Array.from({ length: report.budget }, (_, i) => count(i + 1))
  return (
    <>
      <label className="kicker">Counterexample Bench</label>
      <h2>How often does search find the bug?</h2>
      <p>
        On {report.mutations} confirmed SQL mutations, two seeds and {report.budget} proposals each,
        the engine exposed {report.detected} of {report.runs} failures (
        {((100 * report.detected) / report.runs).toFixed(1)}%). {report.falsePositives} false
        positives in {report.controls * 2} control runs.
      </p>
      <div className="explorer">
        <section className="curve">
          <div className="toolbar">
            <b>Search budget</b>
            <div className="actions">
              {['Both', ...report.seeds.map(String)].map((n) => (
                <button aria-pressed={seed === n} key={n} onClick={() => filter(n)}>
                  {n === 'Both' ? 'Both seeds' : n}
                </button>
              ))}
            </div>
          </div>
          <div className="measure" aria-live="polite">
            <strong>{((100 * count(max)) / faults.length).toFixed(1)}%</strong>
            <span>
              {count(max)} of {faults.length} faulty runs exposed
              <br />
              {controls.filter((r) => hit(r, max)).length} of {controls.length} control runs flagged
            </span>
          </div>
          <div className="histogram">
            {bars.map((n, i) => (
              <button
                key={i}
                title={'Through ' + (i + 1) + ' tests · ' + n + ' hits'}
                aria-label={'Through ' + (i + 1) + ' tests'}
                aria-pressed={i + 1 === max}
                onClick={() => setMax(i + 1)}
              >
                <i style={{ height: (100 * n) / faults.length + '%' }} data-in={i + 1 <= max} />
                <small>{i + 1}</small>
              </button>
            ))}
          </div>
          <label>
            Maximum fixtures per query pair · {max}
            <input
              type="range"
              min={1}
              max={report.budget}
              value={max}
              onChange={(e) => setMax(+e.target.value)}
            />
          </label>
          <small>Move the slider to replay the saved trials in generation order.</small>
        </section>
        <section className="perfamily">
          <b>Detection by family</b>
          {Object.keys(report.byFamily).map((k) => {
            const rows = faults.filter((r) => r.family === k)
            const n = rows.filter((r) => hit(r, max)).length
            return (
              <div key={k}>
                <div className="toolbar">
                  <span>{k}</span>
                  <small>
                    {n}/{rows.length}
                  </small>
                </div>
                <meter
                  className="sr-only"
                  min={0}
                  max={rows.length}
                  value={n}
                  aria-label={k + ' detected runs'}
                />
                <div className="barline" aria-hidden="true">
                  <i style={{ width: (100 * n) / rows.length + '%' }} />
                </div>
              </div>
            )
          })}
        </section>
      </div>
      <h3>Full search budget</h3>
      <p>
        Among hits, median {report.medianMs.toFixed(1)} ms · p95 {report.p95Ms.toFixed(1)} ms ·{' '}
        {report.meanCases.toFixed(2)} valid cases per hit · {(report.reduction * 100).toFixed(1)}%
        mean reduction.
      </p>
      <h2>Can a learned ordering help?</h2>
      <p>
        Each scheduler sees the same fixtures. The validation families cover NULLs and logic. The
        test families cover sign and grouping errors. Times sum measured database calls, excluding
        ranking and generation.
      </p>
      {Object.entries(report.experiments).map(([split, rows]) => (
        <section key={split}>
          <h4>{split}</h4>
          <Grid
            columns={['Method', 'Hits', 'Cases / hit', 'Median ms', 'Fit ms', 'Rank ms / run']}
            rows={rows.map((r) => [
              r.name,
              r.found + '/' + r.runs,
              r.mean?.toFixed(2) ?? null,
              r.medianMs?.toFixed(2) ?? null,
              'trainMs' in r ? Number(r.trainMs).toFixed(2) : null,
              r.inferenceMs.toFixed(3),
            ])}
          />
        </section>
      ))}
      <p>
        These synthetic families share a single-table shape. Model scores are exploratory. The
        playground uses deterministic scheduling.
      </p>
      <a href={repo + '/tree/main/benchmarks'}>Inspect traces and methodology →</a>
    </>
  )
}
