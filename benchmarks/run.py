import json
import time
from pathlib import Path

from catalog import catalog
from counterexample.analysis import analyze
from counterexample.generate import generate
from counterexample.reduce import minimize
from counterexample.schema import schema
from counterexample.search import compare


def trial(c, seed):
    model = schema(c["ddl"])
    hints = analyze(c["reference"])["literals"] + analyze(c["candidate"])["literals"]

    def check(d):
        return compare(c["ddl"], d, c["reference"], c["candidate"])["category"]

    trials = []
    for i in range(12):
        data = generate(model, hints, seed, i, 5)
        start = time.perf_counter()
        kind = check(data)
        elapsed = (time.perf_counter() - start) * 1000
        rows = next(iter(data.values()))
        features = [
            len(rows),
            sum(v is None for row in rows for v in row.values()),
            len(rows) - len({r["owner"] for r in rows}),
            int(i == 0),
            int(i == 3),
            sum(str(v) in hints for row in rows for v in row.values()),
            int("COUNT" in c["reference"]),
            int("WHERE" in c["reference"]),
            int("GROUP" in c["reference"]),
            int("DISTINCT" in c["candidate"]),
        ]
        trials.append(dict(features=features, detected=kind != "match", ms=elapsed))
    first = next((i for i, t in enumerate(trials) if t["detected"]), None)
    result = dict(
        id=c["id"], seed=seed, family=c["family"], control=c["control"], trials=trials
    )
    if first is not None:
        witness = generate(model, hints, seed, first, 5)
        reduction = minimize(witness, check)
        result.update(
            tests=first + 1,
            ms=sum(t["ms"] for t in trials[: first + 1]),
            reduction=reduction["reduction"],
        )
    return result


if __name__ == "__main__":
    from concurrent.futures import ProcessPoolExecutor

    jobs = [(case, seed) for case in catalog() for seed in (42, 97)]
    with ProcessPoolExecutor(max_workers=3) as pool:
        records = list(pool.map(trial, *zip(*jobs)))
    Path("benchmarks/runs.json").write_text(json.dumps(records) + "\n")
