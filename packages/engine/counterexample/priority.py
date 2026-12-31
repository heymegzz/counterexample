"""Optional offline proposal ranking. The runtime uses data-only trees."""

import json
from functools import lru_cache
from pathlib import Path

from sqlglot import exp as e
from sqlglot import parse_one


def shape(sql):
    tree = parse_one(sql, read="duckdb")
    return [
        len(list(tree.find_all(t)))
        for t in (e.Join, e.Predicate, e.AggFunc, e.Group, e.Select, e.Case, e.Distinct)
    ] + [sum(j.side == "LEFT" for j in tree.find_all(e.Join))]


def query_features(model, a, b):
    fields = [c for t in model.values() for c in t["columns"].values()]
    return [
        len(model),
        sum(len(t["refs"]) for t in model.values()),
        round(sum(c["nullable"] for c in fields) / len(fields), 4),
        sum(len(g) > 1 for t in model.values() for g in t["keys"]),
        *[a + b for a, b in zip(shape(a), shape(b))],
    ]


def features(data, hints, model):
    rows = [r for t in data.values() for r in t]
    cells = [v for row in rows for v in row.values()]
    dupe = 0
    targeted = 0
    fanout = 0
    for t, rs in data.items():
        for col in model[t]["columns"]:
            vals = [str(r[col]) for r in rs if r[col] is not None]
            dupe += len(vals) - len(set(vals))
            targeted += sum(v in hints[t][col] for v in vals)
        for local, _, _ in model[t]["refs"]:
            keys = [tuple(row[n] for n in local) for row in rs]
            fanout += len(keys) - len(set(keys))
    return [
        len(rows),
        sum(v is None for v in cells),
        dupe,
        fanout,
        targeted,
        sum(not r for r in data.values()),
        sum(str(v).startswith("-") for v in cells),
        len(set(str(v) for v in cells)),
    ]


@lru_cache(maxsize=1)
def forest():
    return json.loads(Path(__file__).with_name("forest.json").read_text())["trees"]


def score(trees, x):
    result = 0.0
    for tree in trees:
        i = 0
        while tree[i][0] >= 0:
            j, threshold, yes, no, _ = tree[i]
            i = yes if x[j] <= threshold else no
        result += tree[i][4]
    return result / len(trees)


def rank(model, hints, a, b, pool):
    shape = query_features(model, a, b)

    def priority(item):
        return -score(forest(), shape + features(item[1], hints, model))

    return sorted(pool, key=priority)
