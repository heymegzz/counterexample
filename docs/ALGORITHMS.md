# Searching for a small relational witness

A witness is a concrete input D satisfying the supported integrity constraints and a reproducible observation that the two results differ under the declared comparison settings. Every deletion earns its place by executing the check again.

## 1. Parse before planning

The Python [analyzer](../packages/engine/counterexample/analysis.py) extracts tables, aliases, projections, expressions, joins, grouping, HAVING, ordering, subqueries, CTEs and literal hints. The [worker visitor](../packages/browser-engine/ast.ts) rejects unsupported syntax and collects a bounded structural description. A SELECT-looking string can contain a file function or a modifying statement inside another node. Parsing also distinguishes a literal such as '1000' from a column called amount1000.

Limitations include quoted or namespaced identifiers, casts and functions outside the supported set. Syntax and binding errors are separate from logical discrepancies. Do not assume every valid DuckDB statement will run in both parsers. A discrepancy of interest has actual, type-compatible result rows.

## 2. Generate a valid test

Construct one vertex per table and a parent-before-child dependency for every reference. Repeatedly emit a table whose parents have already been emitted. An unresolved frontier signals a missing reference or a cycle. The small implementation scans the pending list repeatedly. With T tables and E relationships, a safe bound is O(T(T+E)). A queue and incoming-edge counters would give O(T+E).

Search uses a 32-bit linear congruential generator with a proposal-specific offset. The [browser implementation](../packages/browser-engine/sample.ts) and [native implementation](../packages/engine/counterexample/generate.py) share the sampling plan. Order-sensitive details such as literal extraction can differ. The first proposals cover empty input, one row, repeated parent keys, nullable cells and linked sets. Later proposals draw reproducibly from typed domains. Query literals can direct a decimal probe to a threshold and its two nearest representable neighbours. An ISO date contributes adjacent days. Literal targeting uses a query-wide pool, so misleading constants can hurt.

A child takes the entire referenced tuple from a single existing parent. Empty required parent sets constrain the child search. A proposed NULL on a composite relationship requires all involved columns to allow it. The final gate is actual insertion. An invalid CHECK, duplicate key or broken dependency consumes a probe. Every accepted fixture has passed the declared constraints in the executing database. Check rejection counts when diagnosing missed cases.

For R input rows, C columns, H hints and E dependencies, constructing domains afresh takes approximately O(RCH + RE) time for bounded literals. The cost of queries can dominate even on tiny fixtures. A cross join can grow multiplicatively in the input cardinalities.

## 3. Compare observations

The result contract fixes column positions. Type compatibility is checked before matching. Matching null result cells count as equal. Inside the query, UNKNOWN still behaves per SQL's three-valued logic. A NULL inside NOT IN can suppress an otherwise unmatched row. COUNT(*) counts rows. COUNT(col) ignores NULLs. A SUM over empty input may be NULL.

A correct unordered comparator consumes distinct occurrences. Consider [a, a, b] and [a, b, b]. Set comparison sees identical memberships. A bag comparator reports one missing a and one extra b. Exact native bag comparison uses frequency maps with expected O(nc) time for n rows and c columns. Ordered comparison is positional.

For absolute tolerance, edges represent compatible row pairs. If 1 can match 0 or 2, and 0 can match only 0, pairing the first 1 with 0 may strand the second row. An augmenting path reassigns 1 to 2. The browser comparator uses matching, including duplicates. The tolerance path costs up to O(n³c) time and O(n) auxiliary matching state. The numeric tolerance is absolute, finite and nonnegative. Use exact DECIMAL for money.

A type mismatch, timeout, parser rejection, failed constraint and empty valid search have different meanings. A finite matching run is evidence about tested fixtures. A failing witness refutes agreement for the given semantics. It does not identify the business owner of the correct answer.

## 4. Keep a failing input while removing rows

1. Classify the original observation, such as extra rows, a missing row, a larger scalar or NULL on one side.
2. Partition the ordered input records. Try a complement of each partition.
3. Insert that proposal inside a transaction. Reject invalid constraints and rerun both sides.
4. Accept only the same failure class. Coarsen after a successful deletion, otherwise increase granularity.
5. The browser can try replacing scalar values with zero, false or empty text when enabled. Every replacement is revalidated.

The parent with two payments is a useful reducer check. Removing the parent alone violates a foreign key. Removing a payment makes both sums 100. Removing both payments yields a different NULL signature. None preserves the inflated sum.

Worst-case deletion work is quadratic in row count before the budget. With K probes, copying and filtering cost O(KRC) plus K evaluations. Storing every accepted step costs up to O(KRC) plus both bounded outputs per step. Deletion accepts a broad class of failures. Two changed rows can have different causes. Global minimality and uniqueness are not asserted. A complete singleton pass supports a local deletion claim only for valid tested moves.

The Analysis panel reports AST facts. The hypothesis is deterministic pattern matching over SQL and observations. Treat it as a prompt to investigate. Assertions should target the contract that failed. Save the minimized rows and both observed outputs before altering either query.
