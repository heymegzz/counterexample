# Where each operation runs

## Path through the system

| Area | Code | Responsibilities |
| --- | --- | --- |
| Product | [apps/web](../apps/web) | Editor state, example selection, WASM controls, result rendering, local persistence, downloads and research visualization |
| Browser engine | [packages/browser-engine](../packages/browser-engine) | Parse restricted SQL, analyze schema, seed fixture generation, execute transactions, compare, shrink, explain, export |
| Native engine | [packages/engine/counterexample](../packages/engine/counterexample) | SQLGlot analysis, local generation and property strategies, DuckDB checks, comparison, reduction, CLI and serialization |
| Public API | [apps/api](../apps/api) | Read metadata by identifier or page. No query execution interface |
| Measurement | [benchmarks](../benchmarks) | Mutation definitions, independently constructed witnesses, blind runs, learned scheduling and reporting |

A user can edit SQL without an API account. The main thread handles input and job lifecycle. The worker receives a structured copy of the configuration, instantiates DuckDB-Wasm and opens a disposable in-memory database. CodeMirror is loaded on the playground route. Analytics and editor chunks are separate. Fonts, worker and Wasm are served from the application origin.

The CLI uses SQLGlot's DuckDB mode. The worker uses pgsql-ast-parser, then renders an accepted tree to SQL. The browser's PostgreSQL grammar and DuckDB's execution grammar have a finite overlap. The two implementations share cases, independent expected rows and fixture contracts. They do not share a parser or a bit-identical search implementation.

## Execution boundaries

| Boundary | Limits and defenses |
| --- | --- |
| Browser | Dedicated disposable worker, 25-second wall-clock deadline including initialization, one thread, 96 MB execution memory target. One read query per editor. Up to 8 tables, 24 columns per table, 24 generated rows per table and 32 supplied rows per table. Up to 100 proposals, 60 reducer probes, 32 result columns, 200 rows or 64 KB per result. |
| Runtime | External access disabled, configuration locked, extension policy restricted. Only program-constructed fixture statements, schema statements rebuilt from allowed nodes and accepted queries reach the connection. Each dataset uses an independent rollback boundary. |
| Python | Trusted local use. Preflight SQLGlot validation and parsed table declarations. Parents created first. Values use bound parameters. Up to 192 fixture rows. A timer requests interruption after two seconds per execution by default. Output is bounded to 500 rows and 100 KB per result. |
| Service | FastAPI has fixed metadata selects. SQLAlchemy binds path and pagination inputs. The managed runtime role reads the catalog and migration revision. The API never accepts a private database connection or runs a user SELECT. |

The browser applies both a page policy and a stricter asset policy. The worker can fetch the bundled binary from its own origin. No token is needed in JavaScript. Database limits constrain execution buffers. They are approximate because the browser can also allocate WebAssembly and rendering memory. Worker termination provides a separate stop mechanism. Native cancellation is cooperative. Treat CLI files as code, keep the package local and use process isolation for any untrusted automation.

## SQL contract

Use unqualified identifiers, a single deterministic SELECT per editor and explicit column declarations. Simple joins, filters, grouping, HAVING, DISTINCT, a limited function allowlist and some nonrecursive subqueries are supported. TSV and CSV file readers, extension commands, recursive queries, external scans, dynamic SQL, namespace qualification, LIMIT and mutation statements are outside the public grammar. Do not rely on physical scan order. Use Compare in order only with an explicit total sort and tie breakers.

Column counts and compatible types matter. Aliases can differ. The browser handles selected integer, decimal, floating, Boolean, date, timestamp and text outputs. It casts cells to text before the JavaScript boundary and uses decimal arithmetic for numeric comparison. Complex values are unsupported. Native and WASM builds can treat syntax, timestamp coercions and types differently. Confirm a production regression under the target engine.

Schemas support ordinary integer, bigint, decimal, text, boolean and temporal declarations, explicit acyclic references, supported literal defaults and simple comparisons in CHECK. The generators may reject many proposals for tight domains. Defaults are constraints on insertion behavior. A generated explicit NULL is different from omitting the column. Random sampling does not solve arbitrary constraints.

## Persistence

The browser fetches the example list on startup and matches stable IDs and SQL to the bundled version. A timeout or incompatible payload keeps the local catalog active. The dashboard reads a committed measurement snapshot. The API also exposes that snapshot for programmatic consumers. The site runs without a database connection for its own comparison engine.

The only server table stores versioned public JSON payloads under a composite kind and slug key. Alembic owns DDL. A separate loader writes the checked-in cases and measured report transactionally. The Render process receives read access, without migration rights. TLS verifies the host. Connection pools and per-process request limits are deliberately small. The worker never receives the database URL.

No telemetry events are sent with private user inputs. History and the current draft live in first-party local storage and survive reloads. Files become portable through explicit user action. Static hosting and API providers can see normal HTTP metadata.
