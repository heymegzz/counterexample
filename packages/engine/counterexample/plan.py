"""Build a bounded set of column proposals from validated syntax."""

import re
from functools import lru_cache

from sqlglot import exp as e
from sqlglot import parse_one

from .analysis import analyze


def literal(node):
    if isinstance(node, e.Neg) and isinstance(node.this, e.Literal):
        return "-" + node.this.this
    if isinstance(node, e.Cast):
        return literal(node.this)
    if isinstance(node, e.Literal):
        return str(node.this)
    if isinstance(node, e.Boolean):
        return str(node.this).lower()
    return None


@lru_cache(maxsize=128)
def observations(sql):
    analyze(sql)
    root = parse_one(sql, read="duckdb")
    aliases = {t.alias_or_name.lower(): t.name.lower() for t in root.find_all(e.Table)}
    facts = []
    for x in root.walk():
        if not isinstance(
            x, (e.EQ, e.GT, e.GTE, e.LT, e.LTE, e.NEQ, e.In, e.Between, e.Is, e.Like)
        ):
            continue
        sides = [
            x.this,
            x.expression,
            *x.expressions,
            x.args.get("low"),
            x.args.get("high"),
        ]
        for col in sides:
            if not isinstance(col, e.Column):
                continue
            table = aliases.get(col.table.lower(), col.table.lower())
            facts.append(
                (
                    table,
                    col.name.lower(),
                    x.key,
                    tuple(v for a in sides if (v := literal(a)) is not None),
                )
            )
    return facts


def bindings(model, *sql):
    target: dict = {t: {k: [] for k in spec["columns"]} for t, spec in model.items()}
    for statement in sql:
        for table, col, _, values in observations(statement):
            for t, cols in target.items():
                if (not table or table == t) and col in cols:
                    cols[col] = list(dict.fromkeys([*cols[col], *values]))[:24]
    # Probe a key on the side that owns its values, even for child-side predicates.
    for t, spec in reversed(model.items()):
        for local, parent, remote in spec["refs"]:
            for a, b in zip(local, remote, strict=True):
                target[parent][b] = list(
                    dict.fromkeys(target[t][a] + target[parent][b])
                )[:24]
    return target


def predicate(check):
    m = re.fullmatch(r"""["]?\w+["]?\s*(>=|<=|<>|!=|=|>|<)\s*(.*)""", check)
    if not m:
        raise ValueError("Unsupported CHECK expression")
    return m[1], m[2].strip("'")
