# Second iteration

[AUDIT](AUDIT_V2.md) · Branch feat/counterexample-v2 · Baseline reproduced. Engine corrections, review integration, study, product work and release checks pending.

# v0.1.0 implementation record

| Milestone | Evidence | Boundary |
| --- | --- | --- |
| Query contract and local tooling | [Algorithm notes](ALGORITHMS.md), [terminal usage](USAGE.md), [tests](../tests) | Trusted files, deterministic supported SQL, bounded search |
| Search and reduction | [Python](../packages/engine/counterexample), [browser](../packages/browser-engine) | Failure category preserved within a finite budget |
| Product | [Join experiment](https://counterexample-sql.vercel.app/), [playground](https://counterexample-sql.vercel.app/playground), [examples](https://counterexample-sql.vercel.app/examples) | Local drafts and history, export explicit fixtures for portability |
| Evaluation | [Results](../benchmarks/README.md), [interactive prefixes](https://counterexample-sql.vercel.app/benchmarks) | Synthetic workload and offline ranking experiment |
| Delivery | [API](https://counterexample-catalog.onrender.com/docs), [operations](OPERATIONS.md), [QA](QA.md), [CI](https://github.com/heymegzz/counterexample/actions) | Free catalog services can sleep. Browser execution uses its own copy of DuckDB |
| Maintenance | [Security](SECURITY_MODEL.md), [design decisions](RESEARCH.md), [contributing](../CONTRIBUTING.md) | Keep the grammar, exports and native goldens synchronized |

The [release page](https://github.com/heymegzz/counterexample/releases) and commit-specific workflow results identify published builds. Known gaps include arbitrary cyclic dependencies, vendor-specific SQL, global minimality, exhaustive equivalence, unrestricted dbt adapters and production generalization of the learned ranking experiment.
