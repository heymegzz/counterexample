# A reproducible test in three minutes

1. Open [Revenue counted twice](https://counterexample-sql.vercel.app/playground?case=fanout). **Replay** evaluates the supplied orders and payments exactly once. Confirm 100 and 200.
2. Select **Generate fresh rows**. Enter seed 42, budget 12 and four rows. Use **Run tests**. In the result, check the first valid fixture, the reduction steps and the last accepted input. The two engines can visit different rows in a different order.
3. Return to the example with its supplied fixture. Open the data editor. Remove the second payment and replay. The totals agree on this input.
4. Restore both payments. Replace the join with a query at order grain. Replay and run fresh cases. Decide whether orders without a payment should count. The choice depends on the business rule.

For the disappearing-customer variation, try the [attribution case](https://counterexample-sql.vercel.app/playground?case=attribution). A one-row test cannot demonstrate disappearance and duplication together. Always inspect the original fixture before accepting the reducer's output.

## Controls and data

Paste explicit CREATE TABLE statements in Schema. The builder accepts column definitions and retains the editable DDL. Import a SQL file or a JSON object with a `ddl` field. Data accepts an array per table and one scalar per column. Relations shows key dependencies. A schema change detaches supplied rows. The editor can format, copy, search, undo and redo. Use Ctrl or Command with Enter to start and Escape to cancel.

A generated search consumes its fixture allowance even when the database rejects a proposal. The first slot is reserved when data is supplied. A skipped property transformation can also consume a slot. The report distinguishes tested and skipped cases. A result over zero valid cases is inconclusive. Seeds reproduce generator choices within one runtime version, schema, configuration and pair of queries. Save exact inputs to move between engine versions.

The app persists a draft, preferences and the most recent 25 configurations in local storage. Opening history regenerates a run. Confirm before clearing history in Settings. A JSON download is the portable way to preserve a specific failure.

### Invariants

Project the metric or ID you care about in the reference editor. Choose a zero-based column. For the payment fixture, choose Expected total and enter 100 on the reference sum. Change it to 99 to test an explicit violation. The nonnegative check rejects NULL. Uniqueness also rejects NULL. Entity count counts distinct non-null IDs. A total sums non-null values, with zero as the empty identity. The adjacent metric rule requires two non-null numeric columns.

### Metamorphic contracts

Declare a transformation only if the relation is a business requirement. Try `SELECT SUM(paid) AS total FROM payments` on the fanout fixture. Choose Split payment, payments, paid, key id and `{"id":3}`. The first ₹50 becomes two ₹25 payments. This query should still return ₹100. The rule requires an integral half and a valid key. Contrast it with counting payments, which increases by one. For an append, supply a complete row. The caller is responsible for the business meaning of “unrelated.” Physical permutation tests bag stability. Doubling amounts targets a single scalar and requires a numeric output and a valid transformed input.

### Generated SQL

Use the model-evaluation example or paste a question, schema, reference and generated query. The question is metadata. DuckDB evaluates the SQL. The developer chooses the trusted result and must review any ambiguity in the question.

## Native CLI

Use trusted local files. Run `counterexample --help` for the current flag spelling. The CLI supports differential and paired generated-query cases. Browser-only property contracts replay through the playground.

~~~sh
counterexample replay examples/fanout.json --json
counterexample generate examples/fanout.json --offset 2 --seed 42 -o generated.json
counterexample compare examples/fanout.json --seed 42 --budget 12 --rows 4 -o failed.json
counterexample minimize generated.json --budget 60 -o small.json
counterexample replay small.json
counterexample export small.json --format sql -o inspect.sql
counterexample export small.json --format pytest -o test_revenue.py
counterexample benchmark benchmarks/witnesses.json --budget 8 --json
~~~

In CI, use a query pair to gate a proposed change.

~~~yaml
- uses: actions/setup-python@v6
  with:
    python-version: '3.14'
- run: pip install ./
- run: counterexample compare --schema schema.sql --reference reference.sql --candidate proposed.sql --seed 42 --budget 16 --json
~~~

Run these steps inside a checkout containing the engine. Exit 0 stands for a bounded match, successful generation/export or correct benchmark labels. Exit 1 reports a discrepancy. Exit 2 covers errors, invalid inputs, unusable comparisons and inconclusive runs. Inspect both values before making a business decision. The comparator aligns by position, preserves multiplicity and supports `--ordered` and `--tolerance 0.01`. The comparison switches on the CLI apply to search. Replay reads settings and data from the case.

## Regression files

- **JSON** carries SQL, schema, rows, settings and recorded observations. Browser cells use string representations for many numeric types. DuckDB casts them to the schema on insertion. Choose Import fixture and Replay. Select the exact step you need before exporting. A replayed discrepancy confirms reproducibility. Check the meaning of the reference separately.
- **SQL** uses quoted literal inserts, runs the queries in a transaction, then rolls back. Run in a fresh disposable DuckDB. This file shows outputs for inspection. It is not a failing process assertion.
- **Pytest** calls the installed comparison package. Save as `test_revenue.py` under the project and run `python -m pytest test_revenue.py`. It should fail for the faulty query and pass when you replace the candidate with a correct query. A frozen embedded query must be updated when your implementation changes.
- **dbt unit YAML** applies to differential cases with a simple model name, simple unique output aliases, exact values, unordered rows and one ref per source relation. Add the YAML beside an existing project model that uses those refs. Check data types, casts and source dependencies. Use `dbt test --select test_type:unit`. For macro-heavy projects and alternative adapters, adapt the refs and verify the model in its actual warehouse.

Browser exports evaluate the JSON fixture before serialization or download. The dbt model still needs a real project. Python rendering handles trusted differential cases. The sampled export check in [QA](QA.md) executed every format using its corresponding runner.

## Linking and privacy

Only published case identifiers and local history timestamps go in query parameters. API requests retrieve public metadata. A copied fixture or exported script includes literal values. Review the artifact before sharing it. A history URL is specific to this browser profile.
