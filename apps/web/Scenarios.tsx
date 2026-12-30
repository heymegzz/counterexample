import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Check, GitMerge, Filter, Sigma, Search, Box } from 'lucide-react'
import { examples } from './state'
import { Grid } from './table'

const categories = ['Joins', 'Aggregates', 'Predicates', 'Ordering'] as const
const groups = [0, 0, 2, 1, 0, 1, 2, 1, 2, 1, 1, 2, 0, 3, 2]
const icons = [GitMerge, Sigma, Filter, Box]
export default function Scenarios({ catalog }: { catalog: typeof examples }) {
  const [filter, set] = useState('All')
  const [term, search] = useState('')
  const [focus, pick] = useState(0)
  const visible = catalog
    .map((c, i) => ({ ...c, i }))
    .filter(
      (c) =>
        (filter === 'All' || categories[groups[c.i]] === filter) &&
        [c.title, c.why, c.reference, c.candidate]
          .join(' ')
          .toLowerCase()
          .includes(term.toLowerCase().trim()),
    )
  const active = visible.find((c) => c.i === focus) || visible[0]
  return (
    <div className="collection">
      <div className="sectiontitle">
        <div>
          <small className="kicker">Regression library</small>
          <h2>Examples</h2>
        </div>
        <label className="lookfor">
          <Search />
          <input
            type="search"
            aria-label="Filter examples"
            placeholder="Search by query or title"
            value={term}
            onChange={(e) => search(e.target.value)}
          />
        </label>
      </div>
      <div className="families">
        {['All', ...categories].map((x, i) => (
          <button key={x} aria-pressed={filter === x} onClick={() => set(x)}>
            {x}
            <small>{i ? groups.filter((g) => g === i - 1).length : examples.length}</small>
          </button>
        ))}
      </div>
      {active ? (
        <div className="catalog">
          <div className="indexlist">
            {visible.map((c) => {
              const Icon = icons[groups[c.i]]
              return (
                <button key={c.id} aria-pressed={active.id === c.id} onClick={() => pick(c.i)}>
                  <Icon /> {c.title}
                  <ArrowRight />
                </button>
              )
            })}
          </div>
          <section className="casefile" key={active.id}>
            <div className="toolbar">
              <span className="kicker">{categories[groups[active.i]]}</span>
              <Link className="button primary" to={'/playground?case=' + active.id}>
                Open in playground <ArrowRight />
              </Link>
            </div>
            <h3>{active.title}</h3>
            <p>{active.why}</p>
            {active.question && (
              <p>
                <b>Question</b> · {active.question}
              </p>
            )}
            <div className="query-strip">
              <b>Reference</b>
              <pre>{active.reference}</pre>
              <b>Candidate</b>
              <pre>{active.candidate}</pre>
            </div>
            <details>
              <summary>Inspect input data</summary>
              {Object.entries(active.data || {}).map(([t, rows]) => (
                <section key={t}>
                  <h4>{t}</h4>
                  {rows.length ? (
                    <Grid columns={Object.keys(rows[0])} rows={rows.map(Object.values)} />
                  ) : (
                    <small>Empty table</small>
                  )}
                </section>
              ))}
            </details>
          </section>
        </div>
      ) : (
        <div className="panel">
          <p>No examples match this search.</p>
          <button
            onClick={() => {
              set('All')
              search('')
            }}
          >
            Reset filters <Check />
          </button>
        </div>
      )}
    </div>
  )
}
