# Local execution boundaries

The service accepts read-only catalog operations. All public SQL is parsed and executed inside a disposable browser worker. Local database access for developers has a different trust assumption. The native command is for trusted experiments on a developer's workstation.

## Admitted execution

1. The client rejects a configuration larger than 75,000 serialized characters. The worker validates integer counts and supported property modes.
2. Schema parsing accepts explicit table definitions and inspects columns, key relationships and literal constraints. Insertion uses simple declared identifiers and escaped scalar literals. The native engine binds values. The application creates and rolls back the transaction.
3. Query validation checks one read tree. It rejects unknown calls, unsupported nodes and table-generating functions. Canonical serialization discards unused text. Browser analysis and execution happen in one disposable worker. Inspect the [AST validator](../packages/browser-engine/ast.ts) and [DDL validator](../packages/browser-engine/schema.ts).
4. The [executor](../packages/browser-engine/runtime.ts) denies external access and unsigned extensions, locks configuration and bounds output. A watchdog in the UI thread terminates the worker even if the execution thread cannot respond. Escape, the cancel action and the next job share the lifecycle path. The job reference suppresses stale replies.
5. Fixtures are local, including invalid trials. A foreign-key failure from a deletion is grounds for rejection. Never disable constraints to improve a benchmark.

The WASM boundary reduces the privileges of the SQL engine. Memory settings are DuckDB execution targets. They cannot set a hard allocation cap on the entire browser process. Large intermediates can exhaust memory before a deadline fires. Parser and engine vulnerabilities remain possible. Use small synthetic data, update parsers together and keep independent native/browser tests.

## Transmission and retention

| Item | Storage | Removal |
| --- | --- | --- |
| SQL draft and recent configurations | Browser localStorage in the current origin | Settings → clear saved work |
| In-memory DuckDB tables | Temporary worker per run | Rollback and worker termination |
| Exported scripts and downloaded fixtures | User-selected files or clipboard | Manage locally. Review literal data before sharing. |
| Public case definitions, benchmark payload | PostgreSQL and bundled assets | Update via reviewed seed commit |
| HTTP routing metadata | Provider and sanitized application logs | Provider retention policy |

Static assets and worker code use same-origin policies, no third-party scripts and a dedicated WebAssembly policy. See [Vercel headers](../vercel.json). Local dev servers allow additional facilities such as hot-module reloading. Only the release deployment is representative of production policies.

A malicious frontend dependency or an extension with page access could see a draft. A secret pasted into the editor can appear in local history, copied text or generated files. Never treat local storage or an exported test as encrypted. Never execute an unreviewed CLI script, downloadable Python test or database script with privileged credentials. Running the WASM engine does not require Neon access.

## Reviewing a change

Check the accepted AST nodes as well as the printed SQL. Test an unsupported data source in nested expressions and CTEs. Inspect content security headers for the HTML and worker assets separately. Re-run the worker deadline test. Verify that browser networking contains only public metadata and application assets. Confirm invalid data cannot silently contribute an agreeing case.
