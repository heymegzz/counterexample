import report from '../../benchmarks/results.json'
import { repo } from './state'
import { Grid } from './table'
export default function Bench() {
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
      <section className="panel">
        {Object.entries(report.byFamily).map(([key, [n, total]]) => (
          <div className="bar" key={key}>
            <span>{key}</span>
            <meter min="0" max={total} value={n} />
            <b>
              {n}/{total}
            </b>
          </div>
        ))}
      </section>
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
