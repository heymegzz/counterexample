"""Read only unlabeled inputs until all schedules have been executed."""

import hashlib
import json
import os
import resource
import time
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import duckdb
from counterexample.generate import generate
from counterexample.plan import bindings, observations
from counterexample.reduce import minimize
from counterexample.schema import schema
from counterexample.search import compare
from sqlglot import exp as e
from sqlglot import parse_one

ROOT = Path(__file__).parent
SEEDS = [42, 97]
CAP = 14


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


def tick(t):
    return round((time.perf_counter() - t) * 1000, 4)


def trial(item):
    job, seed = item
    start = time.perf_counter()
    ddl, a, b = job["ddl"], job["reference"], job["candidate"]
    observations.cache_clear()
    model = schema(ddl)
    hints = bindings(model, a, b)
    common = query_features(model, a, b)
    init = tick(start)
    trials = []
    seen = set()
    first = None
    for n in range(CAP):
        before = time.perf_counter()
        data = generate(model, hints, seed, n, 4)
        digest = hashlib.sha256(json.dumps(data, sort_keys=True).encode()).hexdigest()[
            :16
        ]
        inputs = features(data, hints, model)
        gen = tick(before)
        key = "duplicate" if digest in seen else "unmeasured"
        cost = 0.0
        if digest not in seen:
            seen.add(digest)
            clock = time.perf_counter()
            try:
                key = compare(ddl, data, a, b)["category"]
            except duckdb.OutOfRangeException:
                key = "execution-error"
            except (duckdb.ConstraintException, duckdb.ConversionException):
                key = "invalid"
            cost = tick(clock)
        if key == "incompatible":
            raise ValueError("Incompatible outputs")
        hit = key not in ("match", "duplicate", "invalid", "execution-error")
        trials.append([inputs, hit, gen, cost, key, digest])
        if hit and first is None:
            first = (data, len(trials), tick(start))
    entry = dict(seed=seed, shape=common, setup=init, trials=trials, wall=tick(start))
    if first:
        data, k, elapsed = first

        def check(d):
            try:
                return compare(ddl, d, a, b)["category"]
            except (duckdb.ConstraintException, duckdb.OutOfRangeException):
                return "invalid"

        result = minimize(data, check, 12)
        entry.update(
            at=k,
            firstMs=elapsed,
            shrinkMs=result["ms"],
            reduction=result["reduction"],
            checks=result["iterations"],
            totalMs=tick(start),
        )
    entry["rss"] = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
    return entry


def measure():
    cases = json.loads((ROOT / "blind.json").read_text())
    jobs = [(q, s) for q in cases for s in SEEDS]
    with ProcessPoolExecutor(max_workers=int(os.getenv("BENCH_WORKERS", "3"))) as pool:
        with open(ROOT / "trials.jsonl", "w") as log:
            for n, entry in enumerate(pool.map(trial, jobs), 1):
                print(json.dumps(entry, separators=(",", ":")), file=log, flush=True)
                if n % 80 == 0:
                    print(n, len(jobs), flush=True)


if __name__ == "__main__":
    measure()
