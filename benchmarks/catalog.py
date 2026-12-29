domains = {
    "commerce": ("orders", "revenue", "shipped", 1000),
    "banking": ("accounts", "balance", "active", 500),
    "education": ("students", "score", "passed", 70),
    "logistics": ("parcels", "weight", "delivered", 25),
    "recruitment": ("interviews", "rating", "hired", 4),
    "saas": ("sessions", "duration", "converted", 60),
    "appointments": ("visits", "fee", "attended", 200),
}


def catalog():
    for domain, (table, x, status, threshold) in domains.items():
        ddl = f"CREATE TABLE {table}(id INT PRIMARY KEY, {x} INT, owner INT, status VARCHAR, event_day DATE);"
        active = f"status = '{status}'"
        field = f" FROM {table}"
        for family, pairs in templates(x, active, threshold).items():
            for i, (a, b) in enumerate(pairs):

                def query(s):
                    return "SELECT " + s.replace("@", field)

                yield dict(
                    id=f"{domain}-{family}-{i}",
                    domain=domain,
                    family=family,
                    difficulty="joint" if "AND" in a or "GROUP" in a else "single",
                    ddl=ddl,
                    reference=query(a),
                    candidate=query(b),
                    seed=42,
                    control=family == "control",
                )


def templates(x, ok, n):
    return {
        "threshold": [
            (f"id@ WHERE {x} {op} {n}", f"id@ WHERE {x} {bug} {n}")
            for op, bug in [(">=", ">"), ("<=", "<"), ("=", "<>"), (">", "<")]
        ],
        "null": [("COUNT(*)@", f"COUNT({c})@") for c in [x, "owner", "status"]],
        "distinct": [
            (f"{f}({x})@", f"{f}(DISTINCT {x})@") for f in ("SUM", "COUNT", "AVG")
        ],
        "predicate": [
            (f"{f}@ WHERE {ok}", f"{f}@") for f in ("id", "COUNT(*)", f"SUM({x})")
        ],
        "group": [
            (f"{c}, COUNT(*)@ GROUP BY {c}", f"{c}, COUNT(*)@ GROUP BY {c}, id")
            for c in ("owner", "status")
        ],
        "sign": [(f"{f}({x})@", f"{f}(ABS({x}))@") for f in ("SUM", "MIN", "MAX")],
        "empty": [
            (f"COALESCE({f}({x}),0)@", f"{f}({x})@") for f in ("SUM", "MIN", "MAX")
        ],
        "logic": [(f"id@ WHERE {ok} AND {x}>{n}", f"id@ WHERE {ok} OR {x}>{n}")],
        "control": [
            ("COUNT(*)@", "COUNT(id)@"),
            (f"id@ WHERE {x}>{n}", f"id@ WHERE {n}<{x}"),
        ],
    }
