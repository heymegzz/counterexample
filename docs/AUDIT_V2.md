# Independent audit · before edits

Base c4d29bea8d94c7bac5005abd7add568ddee2bda8, 158 commits, clean local main matched origin and v0.1.0. No open issues or PRs at inspection. Latest verification and benchmark workflows green. Local Python 3.14 passed 63 tests. Six Node assertions, 13 Chrome scenarios, lint, typecheck and production build passed. A fresh production Chrome session checked eight routes and the live PostgreSQL catalog. See [replay and coverage](../benchmarks/baseline-0.1.0.json). Each of 168 labels reproduced. All 336 blind runs agreed with the committed version after removing timing fields. Versions of the original measurements and V1 sources remain available at the release tag.

The audit covered the app routes and styles, parser, validator, generation, execution, comparison, reducer, exports, native package, examples, measurement scripts, tests, API and migration, bundled assets, documentation, CI and hosting policies. The original parity gate checks 15 prefilled examples. Its string normalization lowercases values, sorts even ordered outputs and drops types. The large-integer unit check starts with exact strings after SQL reserialization.

## Matrix

| Feature | Observed baseline → required behavior | Risk | Gate and state at entry |
| --- | --- | --- | --- |
| SQL | Browser executed both adjacent integers above the safe range as 9007199254740992. Native returned distinct values. Preserve validated tokens through execution. | Blocker | Ledger, browser and native reproduced |
| Money | Readings ending in 678 and 679 in the 18th decimal place collapsed to 0.12345678901234568. A 38 digit calculation collapsed to 10^20. | Blocker | Meter and FX quote reproduced in deployed Chrome |
| Fixtures | JSON.parse rounds before schema validation. Native output may send unsafe integer JSON. Encode exact cells consistently. | Blocker | Require reimport and generated test |
| Key search | Both missed inventory SKU 73, parcel tracking 8765424320 and a shipment timestamp halfway through a day in bounded search. Probe actual domains. | High | Fresh runs without witnesses reproduced |
| Uniqueness | Both missed student multiplicity. Browser flattens key groups. Parent assignments can collide on bridge tables. | High | Enrollment reproduced. Add FK and overlapping key assertions |
| Schema | Browser validates a subset of CHECK, accepts only some defaults. Generation ignores predicates on individual columns. | High | Execute inserts for generated proposals |
| Compatibility | Three unparenthesized exception handlers fail Python 3.12 grammar. Single-version CI cannot detect this. | High | AST scan, require clean installs |
| Comparison | Explicit ordering detected reversed appointment slots in both engines. Native and browser normalization differ for some scalar types. | High | Require typed runtime oracle |
| Reduction | Matching a broad discrepancy alone can swap witnesses. Invalid deletions consume probes. | High | Preserve diagnostics and replay steps |
| Diagnosis | Keyword matches lack row attribution. | Medium | Confirm multiplication with joined rows |
| Research | Shared single-table templates favor literal sampling. | High | Keep original release, separate blind corpus and controls |
| Product | Catalog-only API, unbatched AI input, no PR review or shared suite contract. | Medium | Isolated persistence, consent and PR checks |
| Delivery | Disposable worker with cold binary initialization, one catalog attempt. | Medium | Cancellation, offline and release load checks |

The release audit records retests separately so these observations remain a description of the original binary.
