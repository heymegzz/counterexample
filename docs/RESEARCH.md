# Research notes and decisions

## What counts as evidence?

[SQLancer](https://github.com/sqlancer/sqlancer) uses automatically derived checks to look for errors in database engines. Here DuckDB supplies the execution semantics. We are testing two versions of application SQL. The overlap is how generated inputs can reveal a discrepancy without any external query service. [Test-suite evaluation for text-to-SQL](https://aclanthology.org/2020.emnlp-main.29/) motivates checking generated answers over multiple instances. [SpotIt+](https://arxiv.org/abs/2603.04334) and [VeriEQL](https://arxiv.org/abs/2403.03193) provide verification-based points of comparison. This implementation uses bounded concrete trials.

[Delta debugging](https://www.cs.purdue.edu/homes/xyzhang/spring07/Papers/delta-debugging.pdf) motivates progressively smaller deletion complements. Counterexample adds a schema gate and a discrepancy signature. The engine uses [Hypothesis composite strategies](https://hypothesis.readthedocs.io/en/latest/reference/strategies.html) to exercise generator properties in tests. Its CLI owns seeding and reduction so a JSON case can cross a language boundary.

[PostgreSQL set operations](https://www.postgresql.org/docs/current/queries-union.html) illustrate why duplicates need explicit treatment. [dbt unit tests](https://docs.getdbt.com/reference/resource-properties/unit-tests) motivate the fixture format. [Datafold](https://docs.datafold.com/classic/data-diff/what-is-data-diff) and [Recce](https://docs.reccehq.com/) help explain the importance of row evidence. [Great Expectations](https://docs.greatexpectations.io/) inspired structured properties. [SQLFluff](https://docs.sqlfluff.com/en/stable/rules.html) helped identify the boundary between style rules and executable behavior.

## Decision record

| Decision | Trade-off |
|---|---|
| [DuckDB-Wasm](https://duckdb.org/docs/api/wasm/overview) in a worker | Local interactive execution avoids transmitting input data. A cold session pays for a large binary. The app can discard the worker on cancellation or a deadline. See [DuckDB hardening](https://duckdb.org/docs/stable/operations_manual/securing_duckdb/overview). |
| [SQLGlot](https://sqlglot.com/sqlglot.html) plus [pgsql-ast-parser](https://github.com/oguimbal/pgsql-ast-parser) | The native implementation can inspect DuckDB SQL directly. A JS visitor avoids installing a Python runtime in the browser. Keep the syntax contract small and test the overlap. |
| [React lazy routes](https://react.dev/reference/react/lazy) and [CodeMirror](https://codemirror.net/docs/ref/) | Keep the interactive workbench, charts and editor commands out of the critical path for opening the home page. Plain CSS and inline SVG let the payment diagram show real order data. |
| [FastAPI](https://fastapi.tiangolo.com/tutorial/cors/), [SQLAlchemy](https://docs.sqlalchemy.org/en/20/core/pooling.html) and [Alembic](https://alembic.sqlalchemy.org/) | Simple public metadata fits one relational service. The SQL evaluator has no network contract with this service. |
| [Scikit-learn](https://scikit-learn.org/stable/model_selection.html) in the benchmark job | Measure whether input prioritization changes discovery depth before shipping a model. No production inference required. |

## Product studies

The design review used [Linear](https://linear.app/), [Vercel](https://vercel.com/), [Supabase](https://supabase.com/), [Resend](https://resend.com/), [PostHog](https://posthog.com/), [Neon](https://neon.com/), [Railway](https://railway.com/), [Trigger.dev](https://trigger.dev/), [Modal](https://modal.com/), [Warp](https://www.warp.dev/), [LiveKit](https://livekit.io/), [Browserbase](https://www.browserbase.com/), [Clerk](https://clerk.com/) and [Raycast](https://www.raycast.com/) as references for navigation, editor density, short product demonstrations and keyboard access. The signature join graphic uses the actual reference and candidate records. The row colors distinguish repeated and absent customers. SQL stays editable in the playground.
