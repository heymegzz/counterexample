# Counterexample Bench

[Inspect the trials](https://counterexample-sql.vercel.app/benchmarks) · [Raw observations](runs.json) · [Summary](results.json) · [Independent witnesses](witnesses.json)

**273 of 308** faulty query–seed combinations yielded a discrepancy (88.6%). Both seeds agreed on detection status for 133 of 168 pairs including controls. Of 154 faulty pairs, 119 were caught twice and 35 once. None of the 14 control pairs raised an alarm in either trial. The controls are specific rewrites with an expected agreement, a small sample for estimating false positives.

## Reproduction

Use the editable install and locked Python dependencies from the [setup](../README.md#try-it-locally). Work on a branch or a disposable checkout. These commands regenerate the files in place. The manual [workflow](../.github/workflows/benchmark.yml) archives a fresh run separately.

~~~sh
python benchmarks/witness.py
git diff --exit-code benchmarks/witnesses.json
python benchmarks/run.py
python benchmarks/report.py
~~~

The first command independently validates every label through actual query execution. [Blind search](run.py) uses [the catalog](catalog.py), SQL and schema only. The known rows are outside its input. For each pair and seed it generates 12 proposals with a five-row cap. All 12 are evaluated for later scheduling analysis. The first detection defines latency, depth and the input for reduction. Cases without a detection stay in the denominator. See [the reduction algorithm](../docs/ALGORITHMS.md).

These are seven domain instantiations of 22 single-table faults and two controls each. Commerce, banking, education, logistics, recruitment, SaaS and appointments reuse a schema shape. This tests recurring mistakes across different literals. The separate interactive join scenarios exercise additional shapes. Two seeds do not give independent coverage of a real workload.

| Fault family | Found | Runs | Missed |
| --- | ---: | ---: | ---: |
| distinct | 21 | 42 | 21 |
| empty | 42 | 42 | 0 |
| group | 21 | 28 | 7 |
| logic | 14 | 14 | 0 |
| null | 42 | 42 | 0 |
| predicate | 42 | 42 | 0 |
| sign | 35 | 42 | 7 |
| threshold | 56 | 56 | 0 |

Half the DISTINCT cases survived search. Catching an unwanted DISTINCT requires the same non-null metric in multiple rows. Unique primary keys alone do not exercise it. The next generator improvement to evaluate is explicit duplication of a projected value while varying the key.

## Measured costs

The committed baseline used an Apple M3 with 8 GiB, macOS-27.2-arm64-arm-64bit-Mach-O, seeds 42, 97 and three worker processes. See the report for Python, DuckDB, SQLGlot and scikit-learn versions. Across successful searches the mean depth was 3.79 cases, median 28.8 ms and p95 110.8 ms. The mean fractional row reduction was 39.06%. The clock sums calls to the comparison routine up to the first hit. It excludes proposal construction, startup, shrinking and rendering. Concurrent workers compete for resources.

An isolated second local run matched all 336 trial records on case key, seed, detection sequence, feature vectors, first hit and reduction. macOS /usr/bin/time -l reported 87,539,712 bytes maximum resident set size during that run. This OS process statistic is not a sum of simultaneous worker memory or a browser measurement. Replaying should preserve outcomes within a pinned toolchain. Times depend on machine and load.

## Does prioritization help?

[report.py](report.py) ranks the same twelve inputs per trial. Features include row count, null cells, repeated owners, probe flags, literal overlap and query shape. Detection labels come from executions. Training uses thresholds, distinctness, predicates, empty aggregates and controls. Validation holds out null handling and Boolean logic. The final test families are sign handling and grouping. Shared schemas and templates limit generalization. The heuristic sorts by the sum of the first three features.

| Scheduler | Hits | Mean probes to hit | Median comparison ms | Fit ms | Rank ms per run |
| --- | ---: | ---: | ---: | ---: | ---: |
| random | 56/70 | 3.839 | 31.23 | – | 0.0019 |
| heuristic | 56/70 | 2.875 | 19.15 | – | 0.0015 |
| logistic | 56/70 | 2.375 | 18.82 | 4.734 | 0.0454 |
| forest | 56/70 | 6.125 | 49.48 | 27.483 | 0.9226 |
| boost | 56/70 | 4.625 | 39.53 | 56.993 | 0.0982 |

Time and depth are conditional on detection. Reordering the entire pool cannot increase full-budget coverage. Ranking uses precomputed candidates, and the median excludes ranking and training. Logistic regression needed half a probe less on average than the heuristic, with a small timing gap. The tree models needed more attempts. These results leave the deterministic schedule in the product. A larger trial should include end-to-end input construction, varied schemas, more seeds and an independent workload.
