import { Link } from 'react-router-dom'
import { repo } from './state'
export function Guide({ algorithms = false }) {
  return (
    <article>
      {algorithms ? (
        <>
          <h2>Finding a small witness</h2>
          <h3>Read the structure</h3>
          <p>
            Inspect a SELECT tree to collect constants and table dependencies. A filter like amount
            &gt; 1000 on DECIMAL(8,2) suggests 999.99, 1000 and 1000.01. The first search probes
            empty tables, singletons, repeated children and nulls. A seeded generator explores the
            remaining budget.
          </p>
          <h3>Validate each proposal</h3>
          <p>
            Parents precede children. DuckDB checks the constraints inside a transaction that rolls
            back after the query pair. Rejected inputs consume a proposal. If none work, the result
            is inconclusive.
          </p>
          <h3>Compare the evidence</h3>
          <p>
            Columns align by position. Duplicate counts matter. Each row consumes one matching
            partner. NULL matches NULL for result comparison. Use order only for a total ordering,
            and set absolute tolerance explicitly. Incompatible columns need review.
          </p>
          <h3>Reduce and replay</h3>
          <p>
            The reducer tries deleting chunks, then smaller chunks, keeping valid fixtures with the
            same discrepancy class. It stops after a deletion pass fails or 60 probes. A smaller
            fixture can expose a different cause within that class. Inspect each accepted step.
          </p>
        </>
      ) : (
        <>
          <h2>Test a query pair</h2>
          <p>
            Open an example, run tests and inspect the highlighted difference. In Reduction, compare
            the first and last datasets. Export JSON to replay it or use the generated pytest
            assertion to guard a fix.
          </p>
          <Link className="button primary" to="/playground?case=fanout">
            Open the payment example
          </Link>
          <h3>Choose a contract</h3>
          <p>
            Differential compares two queries. AI evaluation pairs model SQL with a question and a
            trusted query. Invariant checks an output column, numbered from zero. Metamorphic runs
            one query on two related datasets. Declare the relationship yourself. For a split,
            supply a fresh primary key as JSON. Verify that input changes make sense for your
            business rule.
          </p>
          <h3>Accepted SQL</h3>
          <p>
            Use simple names, INT, BIGINT, VARCHAR, DECIMAL, DATE, TIMESTAMP and BOOLEAN. Define
            keys explicitly. Use SELECT, joins, filters, grouping, HAVING, deterministic aggregates
            and supported subqueries. The parser accepts a PostgreSQL-compatible subset of DuckDB.
            Unsupported syntax, LIMIT, dynamic table functions and cycles are rejected.
          </p>
          <h3>Local execution</h3>
          <p>
            Search runs in a dedicated worker. The app terminates it after 25 seconds. Schema,
            queries and fixtures stay on the device. A successful finite run provides sample
            evidence only.
          </p>
          <pre>pip install .{'\n'}counterexample replay examples/fanout.json</pre>
          <Link to="/docs/algorithms">Generation and reduction →</Link>
        </>
      )}
      <p>
        <a href={repo + '/tree/main/docs'}>Engineering documentation ↗</a>
      </p>
    </article>
  )
}
