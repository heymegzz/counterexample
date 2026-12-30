# Counterexample v0.1.0

[Try the live example](https://counterexample-sql.vercel.app/) · [Run your own query](https://counterexample-sql.vercel.app/playground) · [Watch the walkthrough](https://github.com/heymegzz/counterexample/releases/download/v0.1.0/counterexample-demo.webm)

One order has two payments. A join doubles its value. Counterexample finds inputs like this from a schema and a query pair, shrinks them and exports a reproducible failure.

- Execute restricted SQL locally in a browser worker or through the Python CLI.
- Inspect a join by moving a payment, then generate a fresh case. Explore 15 examples, edit data and SQL, rerun reduction steps and save history locally.
- Test pairs, invariants, metamorphic relationships and supplied text-to-SQL predictions. Export JSON, SQL and supported pytest or dbt regression cases.
- Inspect 154 verified mutations and 14 controls. Two seeds exposed 273 of 308 faulty trials. No alert occurred across the 28 control runs.
- Fetch public examples and measurement metadata through FastAPI and PostgreSQL. The bundled catalog supports cold starts.

The SQL grammar is deliberately bounded. A successful search can find a witness, while a finite run with matching outputs can still miss a fault. Inspect dialect, ordering and NULL assumptions before using exported fixtures in another database.

[Install](https://github.com/heymegzz/counterexample#try-it-locally) · [Test evidence](https://github.com/heymegzz/counterexample/blob/main/docs/QA.md) · [Benchmark design](https://github.com/heymegzz/counterexample/tree/main/benchmarks)
