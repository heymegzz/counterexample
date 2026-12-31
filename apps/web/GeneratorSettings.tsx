import { useState } from 'react'
import type { Config } from '../../packages/browser-engine/types'
import { exactJSON } from '../../packages/browser-engine/exact'
import { tables } from '../../packages/browser-engine/schema'
import { plan } from '../../packages/browser-engine/sample'
import { correlate } from '../../packages/browser-engine/contracts'

export default function GeneratorSettings({
  c,
  change,
}: {
  c: Config
  change: (v: Partial<Config>) => void
}) {
  const snapshot = JSON.stringify({ domains: c.domains || {}, rules: c.rules || [] }, null, 2)
  const [body, set] = useState<string>(),
    [err, fail] = useState('')
  function apply() {
    try {
      const value = exactJSON(body ?? snapshot)
      const model = tables(c.ddl)
      const job = { ...c, domains: value.domains || {}, rules: value.rules || [] }
      const generate = plan(model, {}, job)
      correlate(model, generate(2), job.rules)
      change({ domains: job.domains, rules: job.rules })
      set(undefined)
      fail('')
    } catch (e) {
      fail(String(e))
    }
  }
  return (
    <details className="domain-options">
      <summary>
        Generation rules{c.rules?.length || Object.keys(c.domains || {}).length ? ' · custom' : ''}
      </summary>
      <label>
        Input profile
        <select
          value={c.profile || 'edge'}
          onChange={(e) => change({ profile: e.target.value as Config['profile'] })}
        >
          <option value="edge">Edge cases</option>
          <option value="realistic">Realistic</option>
        </select>
      </label>
      <p>
        Choose domain values per column. Proposals still need to pass every database constraint.
      </p>
      <textarea
        aria-label="Generation rules JSON"
        value={body ?? snapshot}
        onChange={(e) => set(e.target.value)}
        rows={7}
        spellCheck={false}
      />
      <div className="actions">
        <button onClick={apply}>Apply rules</button>
        <button
          onClick={() => {
            set(undefined)
            change({ domains: undefined, rules: undefined })
            fail('')
          }}
        >
          Reset
        </button>
      </div>
      {err && <p role="alert">{err}</p>}
      <small>
        For example, set orders.status to ["completed", "pending"]. Use after, copy, cap or split to
        relate columns. See the generation guide for field names.
      </small>
      <label>
        Reduction probes · 1–100
        <input
          aria-label="Reduction probes"
          type="number"
          min={1}
          max={100}
          value={c.probes ?? 60}
          onChange={(e) => change({ probes: e.target.valueAsNumber })}
        />
      </label>
    </details>
  )
}
