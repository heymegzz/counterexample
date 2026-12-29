import json
from pathlib import Path

orders = "CREATE TABLE orders (id INTEGER PRIMARY KEY, customer VARCHAR NOT NULL, amount INTEGER NOT NULL, status VARCHAR, placed DATE);"
payments = "CREATE TABLE payments (id INTEGER PRIMARY KEY, order_id INTEGER REFERENCES orders(id), paid INTEGER NOT NULL);"


def order(i, amount=500, name="A", status="completed", day="2025-01-01"):
    return dict(id=i, customer=name, amount=amount, status=status, placed=day)


def pay(i, amount=50):
    return dict(id=i, order_id=1, paid=amount)


cases = []


def add(slug, title, why, a, b, data, ddl=orders, **extras):
    cases.append(
        dict(
            id=slug,
            title=title,
            why=why,
            reference="SELECT " + a,
            candidate="SELECT " + b,
            ddl=ddl,
            data=data,
            seed=42,
            budget=16,
            rows=4,
            **extras,
        )
    )


joined = " FROM orders o JOIN payments p ON o.id = p.order_id"
add(
    "attribution",
    "Right total, wrong customer",
    "The join assigns both rows to A. B disappears because it has no payment.",
    "customer, SUM(amount) AS revenue FROM orders GROUP BY customer",
    "customer, SUM(amount) AS revenue" + joined + " GROUP BY customer",
    dict(orders=[order(1), order(2, 500, "B")], payments=[pay(1, 300), pay(2, 200)]),
    orders + payments,
)
add(
    "fanout",
    "Revenue counted twice",
    "A payment is a child record. Each match repeats the entire order.",
    "SUM(amount) AS revenue FROM orders",
    "SUM(amount) AS revenue" + joined,
    dict(orders=[order(1, 100)], payments=[pay(1), pay(2)]),
    orders + payments,
)
add(
    "null",
    "The NULL in NOT IN",
    "An unmatched comparison against NULL evaluates to unknown. WHERE keeps only true.",
    "id FROM orders o WHERE NOT EXISTS (SELECT 1 FROM payments p WHERE p.order_id = o.id)",
    "id FROM orders WHERE id NOT IN (SELECT order_id FROM payments)",
    dict(orders=[order(1)], payments=[dict(id=1, order_id=None, paid=10)]),
    orders + payments,
)
add(
    "count",
    "Counting incomplete rows",
    "COUNT(status) excludes unknown statuses.",
    "COUNT(*) FROM orders",
    "COUNT(status) FROM orders",
    dict(orders=[order(1, status=None)]),
)
add(
    "outer",
    "Lost unpaid orders",
    "Filtering the right side after the join removes null-extended rows.",
    "o.id FROM orders o LEFT JOIN payments p ON o.id=p.order_id AND paid > 0",
    "o.id FROM orders o LEFT JOIN payments p ON o.id=p.order_id WHERE paid > 0",
    dict(orders=[order(1)], payments=[]),
    orders + payments,
)
twins = dict(orders=[order(1), order(2)])
total = "SUM(amount) FROM orders"
add(
    "distinct",
    "Two identical prices",
    "DISTINCT removes a legitimate second order.",
    total,
    "SUM(DISTINCT amount) FROM orders",
    twins,
)
add(
    "date",
    "Missing the opening day",
    "A strict lower bound excludes January 1.",
    total + " WHERE placed >= DATE '2025-01-01'",
    total + " WHERE placed > DATE '2025-01-01'",
    dict(orders=[order(1)]),
)
add(
    "names",
    "Names are not identifiers",
    "Two entities share one display name.",
    "id, SUM(amount) FROM orders GROUP BY id",
    "MIN(id), SUM(amount) FROM orders GROUP BY customer",
    twins,
)
add(
    "cancel",
    "Cancelled revenue",
    "A missing predicate admits cancelled orders.",
    total + " WHERE status = 'completed'",
    total,
    dict(orders=[order(1, status="cancelled")]),
)
add(
    "empty",
    "NULL on empty input",
    "SUM has no non-null input. The contract requires zero.",
    "COALESCE(SUM(amount),0) FROM orders",
    total,
    dict(orders=[]),
)
add(
    "refund",
    "Refund sign lost",
    "ABS converts a reversal into revenue.",
    total,
    "SUM(ABS(amount)) FROM orders",
    dict(orders=[order(1, -50)]),
)
add(
    "logic",
    "AND before OR",
    "The completed branch bypasses the amount filter.",
    "id FROM orders WHERE (status='completed' OR status='pending') AND amount>100",
    "id FROM orders WHERE status='completed' OR status='pending' AND amount>100",
    dict(orders=[order(1, 50)]),
)
add(
    "bridge",
    "Overlapping memberships",
    "Two tags point to the same order. Count entities once.",
    "COUNT(DISTINCT order_id) FROM tags",
    "COUNT(*) FROM tags",
    dict(
        orders=[order(1)],
        labels=[dict(id=1), dict(id=2)],
        tags=[dict(order_id=1, label_id=1), dict(order_id=1, label_id=2)],
    ),
    orders
    + "CREATE TABLE labels(id INT PRIMARY KEY); CREATE TABLE tags(order_id INT REFERENCES orders(id), label_id INT REFERENCES labels(id), PRIMARY KEY(order_id,label_id));",
)
add(
    "sort",
    "Newest first",
    "The ordering contract reverses the identifier sequence.",
    "id FROM orders ORDER BY id DESC",
    "id FROM orders ORDER BY id",
    twins,
    ordered=True,
)
add(
    "ai",
    "Generated SQL misses ties",
    "A single order masks the error. The candidate returns just one tied order.",
    "id FROM orders WHERE amount = (SELECT MAX(amount) FROM orders)",
    "id FROM orders WHERE amount = (SELECT MAX(amount) FROM orders) AND id = (SELECT MIN(id) FROM orders)",
    twins,
    mode="AI evaluation",
    question="Which orders share the highest value?",
)
Path(__file__).with_name("cases.json").write_text(json.dumps(cases, indent=2) + "\n")
