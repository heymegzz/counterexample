import { useState } from 'react'
import { Download, Copy } from 'lucide-react'
import type { Config, Report, Step } from '../../packages/browser-engine/types'
import { Dataset, Output } from './table'

function verifyStep(r: Report, s: Step, c: Config) {
  const actual = r.steps[0]
  const equal = (a: Step['left'], b: Step['left']) => {
    const rows = (v: Step['left']) =>
      c.ordered ? v.rows : v.rows.map((r) => JSON.stringify(r)).sort()
    return (
      JSON.stringify([a.columns, a.types, rows(a)]) ===
      JSON.stringify([b.columns, b.types, rows(b)])
    )
  }
  if (
    actual?.signature !== s.signature ||
    !equal(actual.left, s.left) ||
    !equal(actual.right, s.right)
  )
    throw Error('Replay changed the failure')
}

export function Export({ c, s }: { c: Config; s: Step }) {
  const [kind, choose] = useState('JSON'),
    [message, note] = useState(''),
    [model, name] = useState('candidate')
  async function output(copy: boolean) {
    try {
      const { artifact } = await import('../../packages/browser-engine/export')
      const body = artifact(c, s, kind, model)
      {
        const { start } = await import('../../packages/browser-engine/client')
        const r = await start(JSON.parse(kind === 'JSON' ? body : artifact(c, s, 'JSON')), true)
          .promise
        verifyStep(r, s, c)
      }
      if (copy) await navigator.clipboard.writeText(body)
      else {
        const a = document.createElement('a')
        a.href = URL.createObjectURL(new Blob([body], { type: 'text/plain' }))
        a.download =
          'counterexample.' +
          ({ JSON: 'json', SQL: 'sql', Pytest: 'py', dbt: 'yml' } as Record<string, string>)[kind]
        a.click()
        setTimeout(() => URL.revokeObjectURL(a.href), 1000)
      }
      note('Fixture replay verified · ' + (copy ? 'Copied' : 'Downloaded'))
    } catch (e) {
      note(String(e))
    }
  }
  return (
    <div className="actions">
      <select
        aria-label="Export format"
        value={kind}
        onChange={(e) => {
          choose(e.target.value)
          note('')
        }}
      >
        {[
          'JSON',
          'SQL',
          ...(['Invariant', 'Metamorphic'].includes(c.mode || '') ? [] : ['Pytest', 'dbt']),
        ].map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
      {kind === 'dbt' && (
        <input aria-label="dbt model" value={model} onChange={(e) => name(e.target.value)} />
      )}
      <button onClick={() => output(false)}>
        <Download /> Export
      </button>
      <button onClick={() => output(true)}>
        <Copy /> Copy
      </button>
      <small role="status">{message}</small>
    </div>
  )
}
export function Evidence({ r, c }: { r: Report; c: Config }) {
  const [rerun, note] = useState(''),
    [testing, setTesting] = useState(false)
  const [tab, select] = useState('Difference'),
    [index, set] = useState(r.steps.length - 1)
  const s = r.steps[index]
  const size = (step: Step) => Object.values(step.data).flat().length
  const first = r.steps[0],
    last = r.steps.at(-1)
  return (
    <section className="panel evidence" aria-live="polite">
      <div className="toolbar">
        <h3 className={r.outcome.includes('found') && first?.signature !== 'match' ? 'bad' : ''}>
          {r.outcome}
        </h3>
        <small>
          {r.proposed ?? r.tested + r.skipped} proposed · {r.tested} tested · {r.skipped} rejected ·{' '}
          {r.duplicates || 0} repeats · {r.ms} ms · seed {c.seed}
        </small>
      </div>
      <div className="tabs">
        {['Difference', 'Fixture', 'Reduction', 'Analysis', 'Export'].map((t) => (
          <button key={t} aria-pressed={tab === t} onClick={() => select(t)}>
            {t}
          </button>
        ))}
      </div>
      <details className="ledger-note">
        <summary>Execution details · {r.startupMs ?? 0} ms startup</summary>
        <p>
          {r.tested} valid fixtures ran. {r.skipped} assignments were rejected by constraints or
          relation preconditions. {r.duplicates ?? 0} proposals repeated a previous input.
        </p>
        <p>
          {r.tested + r.skipped + (r.duplicates || 0) >= c.budget
            ? 'Test budget consumed.'
            : r.outcome}{' '}
          {r.skipped > r.tested ? 'Inspect checks and narrow the column domains.' : ''}
        </p>
      </details>
      {s && (
        <>
          {tab === 'Difference' && (
            <>
              <p>
                {s.signature} · {s.missing.length} reference only · {s.extra.length} candidate only
              </p>
              <div className="split">
                <Output
                  title={
                    s.transformed
                      ? 'Expected after change'
                      : c.mode === 'Invariant'
                        ? 'Query output'
                        : 'Reference'
                  }
                  value={s.left}
                  marked={s.missing}
                />
                <Output
                  title={
                    s.transformed
                      ? 'After change'
                      : c.mode === 'Invariant'
                        ? 'Assertion'
                        : 'Candidate'
                  }
                  value={s.right}
                  marked={s.extra}
                />
              </div>
              {r.diagnosis?.observations.length ? (
                <div className="observation">
                  <strong>Observed on the selected input</strong>
                  <ul>
                    {r.diagnosis.observations.slice(0, 4).map((line, i) => (
                      <li key={i}>{line}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
              <p>{r.reason || 'Finite samples cannot prove equivalence.'}</p>
            </>
          )}
          {tab === 'Fixture' && (
            <>
              <Dataset data={s.data} />
              {s.transformed && (
                <>
                  <h3>After transformation</h3>
                  <Dataset data={s.transformed} />
                </>
              )}
            </>
          )}
          {tab === 'Reduction' && (
            <>
              <p>
                {size(first)} → {size(last!)} rows ·{' '}
                {Math.round(100 * (1 - size(last!) / Math.max(1, size(first))))}% removed ·{' '}
                {r.iterations} probes · {r.reductionMs ?? 0} ms · {r.status || 'Supplied witness'}
              </p>
              <div className="actions">
                {r.steps.map((step, i) => (
                  <button
                    aria-pressed={index === i}
                    key={i}
                    onClick={() => {
                      note('')
                      set(i)
                    }}
                    disabled={testing}
                  >
                    Step {i} · {size(step)} rows
                  </button>
                ))}
              </div>
              <button
                disabled={testing}
                onClick={async () => {
                  setTesting(true)
                  note('Replaying step ' + index + '…')
                  try {
                    const { start } = await import('../../packages/browser-engine/client')
                    const r = await start({ ...c, data: s.data }, true).promise
                    verifyStep(r, s, c)
                    note('Verified step ' + index + ' · ' + s.signature + ' · ' + r.ms + ' ms')
                  } catch (e) {
                    note(String(e))
                  } finally {
                    setTesting(false)
                  }
                }}
              >
                Replay selected step
              </button>{' '}
              <small role="status">{rerun}</small>
              <p>
                Probe {index} · {s.change || 'Initial failure'} · {s.signature}
              </p>
              <details open className="witness-pair">
                <summary>Compare original and selected rows</summary>
                <div className="split">
                  <div>
                    <h4>Original · {size(first)} rows</h4>
                    <Dataset data={first.data} />
                  </div>
                  <div>
                    <h4>Selected · {size(s)} rows</h4>
                    <Dataset data={s.data} />
                  </div>
                </div>
              </details>
              <details className="ledger-note">
                <summary>Probe log · {r.trace?.length || 0} attempted changes</summary>
                <ol>
                  {r.trace?.map((v, i) => (
                    <li key={i}>{v}</li>
                  ))}
                </ol>
              </details>
              <div className="split">
                <Output title="Reference" value={s.left} marked={s.missing} />
                <Output title="Candidate" value={s.right} marked={s.extra} />
              </div>
            </>
          )}
          {tab === 'Export' && (
            <>
              <p>
                Step {index} · {size(s)} rows. Every fixture runs again before download.
              </p>
              <Export c={c} s={s} />
            </>
          )}
        </>
      )}
      {tab === 'Analysis' && (
        <>
          {r.diagnosis && (
            <>
              <h4>Verified observations · final step</h4>
              {r.diagnosis.observations.length ? (
                <ul>
                  {r.diagnosis.observations.map((v, i) => (
                    <li key={i}>{v}</li>
                  ))}
                </ul>
              ) : (
                <p>Root cause unresolved. Inspect the two result sets.</p>
              )}
              {r.diagnosis.assumptions.map((v, i) => (
                <p key={i}>Hypothesis · {v}</p>
              ))}
              <h4>Relevant expressions</h4>
              {r.diagnosis.expressions.map((expr, i) => (
                <pre key={i}>{expr}</pre>
              ))}
            </>
          )}
          <p>Literal targets · {r.hints.join(', ') || 'none'}</p>
          {r.analysis.map((v, i) => (
            <pre key={i}>{v}</pre>
          ))}
        </>
      )}
    </section>
  )
}
