"""Business relations and SQL mutation operators. No rows or outcome labels."""

import hashlib
import random
from itertools import product

from sqlglot import exp as e
from sqlglot import parse_one

# Parent grain, fact grain, bridge, dimension, monetary/quantity metric, effective date, cohort
DOMAINS = """
checkout orders payments coupon_map coupons gross settled_on customer
refunds returns refunds incident_tags tags credit remitted_on reason
campus courses sessions enrollment students fee held_on faculty
ledger wallets postings signatories clients balance booked_on currency
stock warehouses transfers inventory products units received_on zone
subscription plans renewals membership subscribers price active_on tier
activity accounts visits preferences topics credits visited_on segment
hiring vacancies interviews applications candidates salary applied_on division
dispatch depots deliveries routes riders distance sent_on city
booking hotels cancellations room_rates rooms deposit arrival market
security teams logins team_roles roles seats granted_on office
analytics campaigns events audience devices spend logged_on channel
cart carts items discount_rules offers subtotal added_on shopper
variants products returns variant_links variants price sold_on brand
payroll departments payroll assignments employees allowance hired_on region
transit journeys tickets stops stations fare departed_on carrier
clinical clinics appointments duties providers copay seen_on specialty
support projects escalations triage agents minutes opened_on severity
learning tracks submissions progress learners score graded_on subject
energy meters readings allocations buildings kilowatts sampled_on provider
""".strip().splitlines()


def layout(i, domain):
    slug, p, c, b, d, x, day, group = domain.split()
    # Different referential and uniqueness contracts, including nullable links,
    # tenant-qualified links, one-to-one and overlapping natural keys.
    fk = p.rstrip("s") + "_id"
    key = d.rstrip("s") + "_id"
    tenant = i % 3 == 2
    primary = "PRIMARY KEY (tenant,id)" if tenant else "PRIMARY KEY (id)"
    parent = "tenant INT, " if tenant else ""
    ref = f"{fk} INTEGER" + (" NOT NULL" if i % 4 == 1 else "")
    ref += f", FOREIGN KEY ({'tenant,' if tenant else ''}{fk}) REFERENCES {p} ({'tenant,' if tenant else ''}id)"
    on = f"a.id = b.{fk}" + (" AND a.tenant=b.tenant" if tenant else "")
    metric = ["INTEGER", "DECIMAL(14,2)", "BIGINT", "DECIMAL(22,4)"][i % 4]
    variant = [
        "active BOOLEAN",
        "until_day DATE",
        "ceiling INT CHECK(ceiling>=0)",
        "label VARCHAR UNIQUE",
        "memo VARCHAR NOT NULL",
    ][i // 4]
    other = [
        "listed BOOLEAN",
        "local_code VARCHAR NOT NULL",
        "batch INT",
        "rebate DECIMAL(10,2)",
        "revision INT NOT NULL",
    ][i % 5]
    dims = [
        "email VARCHAR",
        "registered DATE",
        "external_no BIGINT UNIQUE",
        "weight DECIMAL(8,2)",
    ][i % 4]
    unit = [
        "score INT",
        "started DATE",
        "visible BOOLEAN",
        "version_no INT",
        "source_ref VARCHAR",
    ][i // 4]
    link = f"{parent}{ref}, {key} INT REFERENCES {d}(id),{unit}, PRIMARY KEY ({'tenant,' if tenant else ''}{fk},{key})"
    if i % 4 == 2:
        link += f", UNIQUE ({'tenant,' if tenant else ''}{fk},{unit.split()[0]})"
    ddl = f"""CREATE TABLE {p}({parent}id INTEGER, {group} VARCHAR, {x} {metric} NOT NULL, {day} DATE, {variant}, {primary});
CREATE TABLE {c}({parent}id INT PRIMARY KEY, {x} {metric}, status VARCHAR, {day} DATE, {other}, {ref});
CREATE TABLE {d}(id INT PRIMARY KEY, {dims});
CREATE TABLE {b}({link});"""
    return ddl, dict(p=p, c=c, b=b, d=d, x=x, day=day, g=group, fk=fk, key=key, on=on)


def operators():
    # Changes are paired with independent observation contracts. A grain change,
    # lost group and compensating sign can each mask a different mutation.
    measures = [
        "COUNT(*)",
        "COUNT(a.{x})",
        "SUM(a.{x})",
        "MIN(a.{x})",
        "MAX(a.{x})",
        "AVG(a.{x})",
        "COUNT(DISTINCT a.{g})",
        "SUM(ABS(a.{x}))",
        "COUNT(DISTINCT a.id)",
        "MAX(a.id)",
        "MIN(a.{day})",
        "SUM(a.{x}+a.id)",
        "COUNT(a.{day})",
        "COUNT(a.{g})",
        "SUM(CASE WHEN a.{x}>0 THEN 1 ELSE 0 END)",
        "COALESCE(SUM(a.{x}),0)",
    ]
    contexts = [
        "",
        " WHERE a.{x} > 0",
        " WHERE a.{g} IS NOT NULL",
        " WHERE a.id <> 1",
        " WHERE a.{day} IS NULL",
        " WHERE a.{x} >= 100 AND a.id>0",
    ]
    base = " FROM {p} a"
    join = base + " LEFT JOIN {c} b ON {on}"
    inner = join.replace("LEFT JOIN", "INNER JOIN")

    def pair(f, why, good_sql, r):
        return f, why, "SELECT " + good_sql, "SELECT " + r

    for m, cl in product(measures, contexts):
        for good, bad in [
            (">=", ">"),
            ("=", "<>"),
            ("<=", "<"),
            (">", "<"),
            (">=", "<="),
        ]:
            clause = cl.replace(" WHERE ", " AND ")
            q = m + base + " WHERE a.{x} "
            yield pair(
                "predicate",
                "comparison boundary",
                q + good + " 100" + clause,
                q + bad + " 100" + clause,
            )
        for a, b in [(">=", ">"), ("<=", "<"), ("=", "<>")]:
            q = m + base + " WHERE a.{day} "
            tail = " '2025-01-01'" + cl.replace(" WHERE ", " AND ")
            yield pair("temporal", "effective date closure", q + a + tail, q + b + tail)
        yield pair("join", "unmatched parents", m + join + cl, m + inner + cl)
        yield pair(
            "join",
            "child predicate placement",
            m + join + " AND b.status='completed'" + cl,
            m + join + " WHERE b.status='completed'" + cl.replace(" WHERE ", " AND "),
        )
        yield pair(
            "join",
            "unrelated join key",
            m + inner + cl,
            m + inner.replace("{on}", "b.id=a.id") + cl,
        )
        yield pair(
            "composite",
            "bridge duplicates",
            m + base + cl,
            m + base + " JOIN {b} b ON {on}" + cl,
        )
        yield pair(
            "composite",
            "dimension key substituted",
            m + base + " JOIN {b} b ON {on}" + cl,
            m + base + " JOIN {b} b ON a.id=b.{key}" + cl,
        )
        yield pair(
            "composite",
            "unintended intersection",
            m + base + " JOIN {b} b ON {on}" + cl,
            m + base + " JOIN {b} b ON {on} JOIN {c} t ON t.id=b.{key}" + cl,
        )
        q = m + base + " WHERE a.id "
        suffix = cl.replace(" WHERE ", " AND ")
        yield pair(
            "nested",
            "existence inverted",
            q + "IN (SELECT {fk} FROM {c})" + suffix,
            q + "NOT IN (SELECT {fk} FROM {c})" + suffix,
        )
        yield pair(
            "nested",
            "uncorrelated semi-join",
            m + base + " WHERE EXISTS (SELECT b.id FROM {c} b WHERE {on})" + suffix,
            m + base + " WHERE EXISTS (SELECT b.id FROM {c} b)" + suffix,
        )
        yield pair(
            "nested",
            "threshold scope",
            m + base + " WHERE a.{x} >= (SELECT AVG({x}) FROM {p})" + suffix,
            m + base + " WHERE a.{x} >= (SELECT MAX({x}) FROM {p})" + suffix,
        )
        yield pair(
            "null",
            "nullable filter",
            m + join + " WHERE b.{x} IS NULL" + suffix,
            m + join + " WHERE b.id IS NULL" + suffix,
        )
        yield pair(
            "null",
            "empty join match",
            m + join + " WHERE b.id IS NULL" + suffix,
            m + join + " WHERE b.id IS NOT NULL" + suffix,
        )
        yield pair(
            "null",
            "UNKNOWN and OR",
            m + base + " WHERE a.{g} IS NULL OR a.{x}>0" + suffix,
            m + base + " WHERE a.{x}>0" + suffix,
        )
        yield pair(
            "control",
            "reordered comparison",
            m + base + " WHERE a.{x} >= 100" + suffix,
            m + base + " WHERE 100 <= a.{x}" + suffix,
        )
        yield pair(
            "control",
            "null-rejecting filter",
            m + join + " WHERE b.id IS NOT NULL" + suffix,
            m + inner + cl,
        )
        yield pair(
            "control",
            "bridge equality symmetry",
            m + base + " JOIN {b} b ON {on}" + cl,
            m + base + " JOIN {b} b ON b.{fk}=a.id AND {on}" + cl,
        )
    for cl in contexts:
        for m, bad in [
            ("SUM(a.{x})", "SUM(DISTINCT a.{x})"),
            ("COUNT(*)", "COUNT(a.{g})"),
            ("MIN(a.{x})", "MAX(a.{x})"),
            ("AVG(a.{x})", "AVG(ABS(a.{x}))"),
            ("COUNT(a.id)", "COUNT(DISTINCT a.{g})"),
            ("COALESCE(SUM(a.{x}),0)", "SUM(a.{x})"),
            ("SUM(a.{x})", "SUM(ABS(a.{x}))"),
            ("COUNT(DISTINCT a.id)", "COUNT(*)"),
            ("COUNT(*)", "COUNT(b.id)"),
            ("SUM(a.{x})", "SUM(b.{x})"),
        ]:
            for source in [base, join, inner]:
                if "b." in bad and source == base:
                    continue
                for grain in [
                    "",
                    " GROUP BY a.{g}",
                    " GROUP BY a.{day}",
                    " GROUP BY a.id",
                ]:
                    clause = source + cl + grain
                    yield pair(
                        "aggregation", "aggregate contract", m + clause, bad + clause
                    )
            yield pair(
                "group",
                "extra grouping dimension",
                m + base + cl + " GROUP BY a.{g}",
                m + base + cl + " GROUP BY a.{g},a.id",
            )
    for m, cl in product(measures, contexts):
        for source in [base, join]:
            for group in ["a.{g}", "a.{day}"]:
                yield pair(
                    "group",
                    "incorrect grain",
                    m + source + cl + " GROUP BY " + group,
                    m + source + cl + " GROUP BY " + group + ",a.id",
                )
    for expression in [
        "9007199254740993",
        "0.123456789012345679",
        "-9007199254740993",
        "0.000000000000000001",
    ]:
        neighbour = {
            "9007199254740993": "9007199254740992",
            "0.123456789012345679": "0.123456789012345678",
            "-9007199254740993": "-9007199254740992",
            "0.000000000000000001": "0",
        }[expression]
        for op in ["SUM", "MIN", "MAX", "AVG", "COUNT"]:
            for cl in contexts:
                for term in [
                    "{v}",
                    "ABS({v})",
                    "CAST({v} AS DECIMAL(38,18))",
                    "a.id + {v}",
                    "a.id * {v}",
                    "COALESCE({v},0)",
                    "NULLIF({v},0)",
                ]:
                    q = op + "(" + term + ")" + base + cl
                    yield pair(
                        "numeric",
                        "literal quantization",
                        q.replace("{v}", expression),
                        q.replace("{v}", neighbour),
                    )


def form(sql, names):
    # Erase all concrete identifiers and all literal values. Keep relational
    # roles, column identity within this pair, argument shape and operators.
    stmt = parse_one(sql, read="duckdb")
    for node in stmt.walk():
        if isinstance(node, e.Identifier):
            names.setdefault(node.name, "c" + str(len(names)))
            node.set("this", names[node.name])
        elif isinstance(node, e.Literal):
            node.set("this", "x" if node.is_string else "0")
    return stmt.sql(dialect="duckdb")


def proposals():
    pool = list(operators())
    random.Random(8019).shuffle(pool)
    schemas = [layout(i, d) for i, d in enumerate(DOMAINS)]
    for n, (family, operator, good_sql, r) in enumerate(pool):
        i = n % len(schemas)
        ddl, m = schemas[i]
        a = good_sql.format(**m)
        b = r.format(**m)
        names = {}
        canonical = form(a, names) + "|" + form(b, names)
        fingerprint = hashlib.sha256(canonical.encode()).hexdigest()[:16]
        yield dict(
            id=family + "-" + fingerprint,
            domain=DOMAINS[i].split()[0],
            schema=i,
            ddl=ddl,
            family=family,
            operator=operator,
            template=fingerprint,
            reference=a,
            candidate=b,
            level="joint" if "AND" in a or "JOIN" in a else "single",
            grammar="Deterministic DuckDB SELECT. Positional multiset, exact values.",
        )
