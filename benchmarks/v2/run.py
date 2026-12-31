from counterexample.priority import features, query_features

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

ROOT = Path(__file__).parent
SEEDS = [42, 97]
CAP = 14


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
