[![Counterexample · SQL correctness testing](public/preview.png)](https://counterexample-sql.vercel.app)

# Counterexample

[![Verify](https://github.com/heymegzz/counterexample/actions/workflows/verify.yml/badge.svg?branch=main)](https://github.com/heymegzz/counterexample/actions/workflows/verify.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-2f694b)](LICENSE)

**Find a small dataset that makes two SQL queries disagree.** Counterexample generates rows, runs both queries against the same valid input, removes unnecessary records and saves the failure as a regression test.

[Live demo](https://counterexample-sql.vercel.app/) · [Playground](https://counterexample-sql.vercel.app/playground) · [15 examples](https://counterexample-sql.vercel.app/examples) · [Measured results](https://counterexample-sql.vercel.app/benchmarks) · [Docs](https://counterexample-sql.vercel.app/docs) · [API](https://counterexample-catalog.onrender.com/docs) · [31-second walkthrough](https://github.com/heymegzz/counterexample/releases/download/v0.1.0/counterexample-demo.webm) · [Release checks](docs/QA.md)

## The ₹1,000 reconciliation that passes

Customers A and B each place a ₹500 order. A pays in two installments, ₹300 and ₹200. B has no payment. Run these two queries on the [same four rows](https://counterexample-sql.vercel.app/playground?case=attribution).

~~~sql
SELECT customer, SUM(amount) AS revenue
FROM orders
GROUP BY customer;

SELECT customer, SUM(amount) AS revenue
FROM orders o
JOIN payments p ON o.id = p.order_id
GROUP BY customer;
~~~

| Customer | Orders | Joined orders |
|---|---:|---:|
| A | ₹500 | ₹1,000 |
| B | ₹500 | Missing |
| Total | ₹1,000 | ₹1,000 |

The join counts A twice and loses B. The total and the number of rows before grouping both agree. **Click the stack to move the second payment to B.** The browser executes the SQL again. Then select **Generate a different failure** to search without the supplied rows.

[![A reduced witness, failing rows and the SQL that produced it](docs/screenshots/playground.png)](https://counterexample-sql.vercel.app/playground?case=attribution)

## Try it locally

Use Node.js 24 and Python 3.12–3.14 for the tested toolchain. The playground can run by itself. On the first run, the browser downloads a self-hosted WebAssembly module.

~~~sh
git clone https://github.com/heymegzz/counterexample.git
cd counterexample
npm ci
npm run dev
~~~

Open [localhost:5173](http://localhost:5173). Use **Ctrl/⌘ + K** to find an example. Run with **Ctrl/⌘ + Enter**. Press **Escape** to cancel. Choose **Replay** to run only a supplied fixture. Choose **Run tests** to continue searching and reduce a failure.

### Reproduce a failure from the terminal

From the repository root, use a virtual environment. The package installs from source.

~~~sh
python3.14 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.lock
python -m pip install --no-deps -e .
counterexample replay examples/fanout.json
~~~

Expect **100 versus 200** and exit code **1**. One ₹100 order and two ₹50 payments are enough. To discover this class of error without reading the supplied rows, run the following command.

~~~sh
counterexample compare examples/fanout.json --seed 42 --budget 12 --rows 4 --json -o failing.json
~~~

The recorded native run tested three valid proposals. It removed five of eight input rows in 13 reduction probes. The final input retained a parent and two children. The reducer preserves a discrepancy class, so verify the specific business cause in the saved case. [CLI, exit codes and CI integration](docs/USAGE.md)

## What can I test?

| Contract | Inputs | Failure signal |
|---|---|---|
| Differential | Schema and two queries | Rows, multiplicity, order or compatible values differ |
| Invariant | One query and a configured column rule | A declared property fails, such as ID uniqueness or an expected total |
| Metamorphic | One query and a constrained change to its input | The output fails a declared relation, such as total preservation after splitting a payment |
| AI evaluation | Question, model output and trusted query | Generated SQL disagrees with the trusted query on a valid dataset |

The question records intent. You supply both SQL statements. There is no paid inference, model call or interpretation of natural language as ground truth.

Inspect the reference and candidate, step through reductions and replay a selected step. Export JSON, DuckDB SQL or, for supported paired queries, pytest and dbt unit-test YAML. Each export rechecks the associated fixture in a new worker. See the [fixture and export contract](docs/USAGE.md#regression-files) for adapter restrictions.

## How it works

```mermaid
flowchart LR
  U[Developer] --> P[React playground]
  P --> W[Dedicated worker]
  W --> A[Parse SQL and order tables]
  A --> G[Propose rows near query literals]
  G --> D[(In-memory DuckDB-Wasm)]
  D --> C[Compare outputs]
  C -->|still within budget| G
  C -->|mismatch| M[Remove rows and replay]
  M --> D
  M --> E[Local fixture and regression test]
  P -->|GET public catalog| F[FastAPI on Render]
  F -->|SELECT| N[(Neon PostgreSQL)]
  CLI[Python CLI] --> L[Native DuckDB on local files]
```

- **Generation.** Try empty relations, singletons, repeated children, NULLs, duplicates and typed values around constants. Insert in foreign-key order. The database checks each candidate before comparison.
- **Comparison.** Match columns by position. Count duplicate rows. Apply optional absolute tolerance and opt into ordering when the query has a total order. Examine type conflicts separately.
- **Reduction.** Replay smaller proposed inputs and reject invalid assignments. Browser value simplification is optional. The result is the smallest observed case within the reduction budget.
- **Privacy.** The metadata API receives catalog requests. Queries, schema, fixtures and history stay on the device. History is stored in plain text in this browser profile. Clear it in Settings. Only run trusted inputs through the local CLI.

Supported features include explicit tables, primary and foreign keys, basic checks, deterministic projections, filters, joins, GROUP BY, HAVING, aggregates and selected subqueries. The browser accepts a PostgreSQL-compatible subset of DuckDB. Functions, types and limits differ by runtime. A finite search can miss a real difference. See [SQL and safety boundaries](docs/ARCHITECTURE.md#execution-boundaries).

## Measured search outcomes

**88.6%** of faulty pair–seed runs produced a counterexample in the blind search. This represents 273 of 308 runs with a 12-case budget on 154 synthetic mutations. The 14 controls raised zero alarms across 28 runs. All 154 mutations have a separate known witness. Some fail only on one search seed.

Among detections, median time in execution and comparison was 28.8 ms and p95 was 110.8 ms. These measurements exclude generation, worker initialization and reduction. The learned orderings were evaluated offline. The shipped generator is deterministic.

[Method, schedule splits and misses](benchmarks/README.md) · [Raw trials](benchmarks/runs.json) · [Witnesses](benchmarks/witnesses.json) · [Reproduce the dashboard](https://counterexample-sql.vercel.app/benchmarks)

## Development

~~~sh
npm run lint
npm run test:unit
npm run build
npx playwright install chromium
CI=1 npm test
pytest --cov=counterexample --cov-branch
python tests/parity.py
counterexample benchmark benchmarks/witnesses.json --budget 8 --json
~~~

For a local catalog run `alembic upgrade head`, `python -m apps.api.seed`, then `uvicorn apps.api.main:api --port 8000`. Start Vite with `VITE_API_URL=http://127.0.0.1:8000 npm run dev`. The default developer store is SQLite. Production uses TLS-verified PostgreSQL. [Operations](docs/OPERATIONS.md)

[Technical decisions](docs/ARCHITECTURE.md) · [Algorithms](docs/ALGORITHMS.md) · [Research](docs/RESEARCH.md) · [Security](SECURITY.md) · [Contributing](CONTRIBUTING.md) · [MIT license](LICENSE)

Created by [Meghna Nair](https://github.com/heymegzz) with AI-assisted development. [Dependency notices](THIRD_PARTY.md)
