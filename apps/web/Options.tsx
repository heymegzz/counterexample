import GeneratorSettings from './GeneratorSettings'
import { modes, type Config } from '../../packages/browser-engine/types'
export function Options({ c, change }: { c: Config; change: (v: Partial<Config>) => void }) {
  const inv = c.mode === 'Invariant',
    meta = c.mode === 'Metamorphic'
  const rules = inv
    ? ['Non-negative', 'Unique IDs', 'Expected total', 'Entity count', 'Retain ID', 'Metric ≤ next']
    : ['Permute rows', 'Append record', 'Split payment', 'Double amounts']
  return (
    <>
      <label>
        Mode
        <select value={c.mode} onChange={(e) => change({ mode: e.target.value, rule: undefined })}>
          {modes.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </label>
      {c.mode === 'AI evaluation' && (
        <label>
          Question
          <textarea
            value={c.question || ''}
            onChange={(e) => change({ question: e.target.value })}
          />
        </label>
      )}
      {(inv || meta) && (
        <>
          <label>
            Expected property
            <select value={c.rule || rules[0]} onChange={(e) => change({ rule: e.target.value })}>
              {rules.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label>
            Output column (0-based)
            <input
              type="number"
              min={0}
              value={c.column || 0}
              onChange={(e) => change({ column: +e.target.value })}
            />
          </label>
          {meta && c.rule && c.rule !== 'Permute rows' && (
            <>
              <label>
                Table
                <input value={c.table || ''} onChange={(e) => change({ table: e.target.value })} />
              </label>
              <label>
                Amount column
                <input value={c.field || ''} onChange={(e) => change({ field: e.target.value })} />
              </label>
              <label>
                Row or new key JSON
                <textarea
                  value={c.record || ''}
                  onChange={(e) => change({ record: e.target.value })}
                />
              </label>
            </>
          )}
          {(inv || c.rule === 'Split payment') && (
            <label>
              {inv ? 'Expected value' : 'Primary key column'}
              <input
                value={c.expected || ''}
                onChange={(e) => change({ expected: e.target.value })}
              />
            </label>
          )}
        </>
      )}
      <div className="numbers">
        {(['seed', 'budget', 'rows'] as const).map((k) => (
          <label key={k}>
            {k}
            <input
              type="number"
              min={k === 'seed' ? 0 : 1}
              max={k === 'seed' ? 4294967295 : k === 'budget' ? 100 : 24}
              value={c[k]}
              onChange={(e) => change({ [k]: +e.target.value })}
            />
          </label>
        ))}
      </div>
      {!inv && (
        <>
          <label>
            Absolute tolerance
            <input
              type="number"
              step="any"
              min={0}
              value={c.tolerance || '0'}
              onChange={(e) => change({ tolerance: e.target.value })}
            />
          </label>
          <label>
            <input
              type="checkbox"
              checked={!!c.ordered}
              onChange={(e) => change({ ordered: e.target.checked })}
            />{' '}
            Compare in order
          </label>
        </>
      )}
      <label title="After deleting rows, attempt simpler values under the same probe limit">
        <input
          type="checkbox"
          checked={!!c.simplify}
          onChange={(e) => change({ simplify: e.target.checked })}
        />{' '}
        Simplify values
      </label>
      <GeneratorSettings c={c} change={change} />
      {c.data && (
        <div className="note">
          Start with supplied fixture
          <button onClick={() => change({ data: undefined })}>Generate fresh rows</button>
        </div>
      )}
    </>
  )
}
