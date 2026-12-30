# Release evidence · v0.1.0

[Verification workflow](https://github.com/heymegzz/counterexample/actions/workflows/verify.yml) · [Run a benchmark](../benchmarks/README.md) · [Production](../docs/OPERATIONS.md)

## Execution checks

The local production build passed TypeScript, ESLint and Vite. Python checks passed Ruff and mypy. The local suite passed 63 pytest cases including API tests, six Node comparator tests and 13 Playwright scenarios locally. The 13 Playwright scenarios also ran against the public deployment in isolated Chromium contexts. Repeating the suite in a different environment does not increase the unique test count.

Native engine coverage was 464 of 479 statements and 232 of 246 branches (94.3%). Combined line and branch coverage was 96%. Coverage is scoped to the Python engine. The Actions job uploads coverage.xml. No browser coverage percentage is inferred.

| Acceptance condition | Test or observation |
| --- | --- |
| Join multiplication and equal totals | Replay the one-order fixture to get 100 and 200. Compare customers on the home page to see matching totals, duplicate A and missing B. Move payment 2 and replay in the playground. |
| Identical queries and finite sampling | Replace the candidate with the reference, run three proposals and check the bounded status. |
| Nullable exclusion and distinctness | Replay each of the 15 examples against native golden rows. The native NULL exclusion case and browser result agree. |
| Ordering and duplicates | Run the same reversed values under both contracts. Check two different frequency distributions with equal sets in Node and Python. |
| Reduction and constraints | Verify parent integrity during generation. Reproduce the fanout discrepancy on three rows, download and reimport it. |
| Invalid schema and statements | Native invalid definitions, unsupported constructs and browser rejection of DELETE. Edit the draft and execute again. |
| Seed and independent search | Drop the supplied data, generate from seed 42, reopen the configuration and verify the selected reduction step. |
| Cancellation and timeout | Escape during execution and resume. Delay a WASM request beyond the worker deadline and rerun the payment case. |
| Fallback | Abort catalog requests. Exercise mobile routes, live SQL, theme persistence and search. |
| Shared fixtures | Regenerate the [native outputs](../tests/parity.py) and run all 15 cases through WASM. |
| Regression artifacts | JSON round trip in the browser. The downloaded SQL produced 100 and 200 in DuckDB. The exported pytest and dbt unit checks failed with the defective candidate and passed after substituting the reference. The dbt check used a disposable DuckDB project with simple model refs. |
| Production metadata | The live health and readiness endpoints returned 200 with PostgreSQL ready. The examples and report matched both checked-in payloads in full. The frontend reported online. |

## Usability

Three layout passes covered desktop, tablet and phone. The final matrix included 1440×900, 1366×768, 1280×800, 1024×768, 768×1024, 390×844 and 375×812. [Desktop](screenshots/home.png) · [Mobile](screenshots/mobile.png) · [Playground](screenshots/playground.png) · [Examples](screenshots/examples.png) · [Reduction](screenshots/reduction.png) · [Benchmark](screenshots/benchmarks.png)

The signature payment animation has a keyboard button. Verification covered the palette, editor shortcuts, cancellation, changing an actual relationship, offline behavior, chart scrubbing and six automated axe scans. A mobile Lighthouse run on the public root measured 97 performance, 100 accessibility, 100 best practices and 100 SEO. A single throttled lab sample can vary. Automated checks leave screen reader and real-device coverage incomplete.

A separate Chrome session opened eight public routes over HTTPS with no observed page errors, console errors or failed non-aborted requests. Twelve consecutive payment replays produced the expected outputs and left zero live SQL workers after each run. Main-page JS heap after forced collection grew from 8.73 to 9.48 MB. This short sample leaves longer-session retention and whole-process WASM consumption open.

## Repeat the checks

Use the [development commands](../README.md#development). For the live tests set CE_BASE_URL to the public HTTPS site, then run npm test. To distinguish database availability from cached UI behavior, follow the [persistence drill](OPERATIONS.md#persistence-drill). Recheck deployed data after catalog changes and compare [the study](../benchmarks/README.md) to raw trials before publishing measurements.
