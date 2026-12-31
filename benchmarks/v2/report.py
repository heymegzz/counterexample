"""Predeclare folds before fitting. Timing uses observed pool costs, not predicted costs."""

import json
import platform
import random
import sys
import time
from collections import Counter
from importlib.metadata import version
from pathlib import Path
from statistics import mean, median, quantiles

import numpy as np
from sklearn.ensemble import GradientBoostingClassifier, RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from threadpoolctl import threadpool_limits

ROOT = Path(__file__).parent
BUDGETS = (1, 2, 4, 8, 14)
FEATURES = [
    "tables",
    "foreign keys",
    "nullable fraction",
    "composite groups",
    "joins",
    "predicates",
    "aggregates",
    "groups",
    "selects",
    "cases",
    "distinct",
    "left joins",
    "size",
    "nulls",
    "duplicates",
    "reused parents",
    "boundaries",
    "empty relations",
    "negatives",
    "diversity",
]


def read():
    records = [json.loads(x) for x in (ROOT / "trials.jsonl").read_text().splitlines()]
    labels = json.loads((ROOT / "cases.json").read_text())
    assert len(records) == 2 * len(labels)
    assert len({x["template"] for x in labels}) == len(labels)
    for case in labels:
        assert case["control"] == (case["expected"]["category"] == "match")
        assert case["verified"]
    for j, r in enumerate(records):
        assert len(r["trials"]) == 14 and r["seed"] == [42, 97][j % 2]
        assert r.get("at") == next(
            (k + 1 for k, v in enumerate(r["trials"]) if v[1]), None
        )
        r.update(labels[j // 2])
    return records


def percentile(rows):
    return (
        {
            "median": round(median(rows), 3),
            "p95": round(quantiles(rows, n=100, method="inclusive")[94], 3),
        }
        if len(rows) > 1
        else None
    )


def family(items):
    good = [x for x in items if "at" in x]
    return dict(
        hits=len(good),
        runs=len(items),
        depth=round(mean(x["at"] for x in good), 3) if good else None,
        ms=percentile([x["firstMs"] for x in good]),
    )


def wilson(x, n):
    z = 1.96
    p = x / n
    delta = z * ((p * (1 - p) + z * z / (4 * n)) / n) ** 0.5
    return [
        round(100 * (p + z * z / (2 * n) + sign * delta) / (1 + z * z / n), 2)
        for sign in (-1, 1)
    ]


def schedules(records):
    # The same normalized pair never straddles two partitions, even across seeds.
    # Fold indices depend only on domains or SQL family, never on outcomes.
    X = np.array([[r["shape"] + v[0] for v in r["trials"]] for r in records])
    y = np.array([[v[1] for v in r["trials"]] for r in records])
    groups = [
        "predicate",
        "temporal",
        "nested",
        "join",
        "null",
        "aggregation",
        "composite",
        "group",
        "numeric",
        "control",
    ]
    splits = {}
    for label in ["schema", "family"]:
        fold = np.array(
            [
                (r["schema"] if label == "schema" else groups.index(r["family"])) % 5
                for r in records
            ]
        )
        metrics = {}
        for f in range(5):
            train = fold != f
            test = np.where(fold == f)[0]
            # Training rows contain only structural and proposal features.
            assert {records[i]["template"] for i in test}.isdisjoint(
                {r["template"] for i, r in enumerate(records) if train[i]}
            )
            for key, model in [
                ("random", None),
                ("deterministic", None),
                ("heuristic", None),
                (
                    "logistic",
                    make_pipeline(StandardScaler(), LogisticRegression(max_iter=600)),
                ),
                (
                    "forest",
                    RandomForestClassifier(
                        n_estimators=48, n_jobs=1, max_depth=8, random_state=42
                    ),
                ),
                ("boost", GradientBoostingClassifier(random_state=42, n_estimators=50)),
                (
                    "fixture-only",
                    make_pipeline(StandardScaler(), LogisticRegression(max_iter=600)),
                ),
                (
                    "query-only",
                    make_pipeline(StandardScaler(), LogisticRegression(max_iter=600)),
                ),
            ]:
                res = metrics.setdefault(key, dict(trials=[], training=[], weights=[]))
                data = (
                    X[:, :, 12:]
                    if key == "fixture-only"
                    else X[:, :, :12]
                    if key == "query-only"
                    else X
                )
                if model is not None:
                    start = time.perf_counter_ns()
                    model.fit(data[train].reshape(-1, data.shape[-1]), y[train].ravel())
                    res["training"].append((time.perf_counter_ns() - start) / 1e6)
                    if key == "logistic":
                        res["weights"].append(model.steps[-1][1].coef_[0])
                for i in test:
                    r = records[i]
                    start = time.perf_counter_ns()
                    if key == "deterministic":
                        order = list(range(14))
                    elif key == "random":
                        order = random.Random(r["seed"]).sample(range(14), 14)
                    elif key == "heuristic":
                        order = sorted(range(14), key=lambda j: -sum(data[i, j, 12:15]))
                    else:
                        prob = model.predict_proba(data[i])[:, 1]
                        order = np.argsort(-prob, kind="stable").tolist()
                    overhead = (time.perf_counter_ns() - start) / 1e6
                    k = next((j + 1 for j, n in enumerate(order) if y[i, n]), None)
                    # All methods receive the same 14 inputs and pay for building the pool.
                    wall = (
                        overhead
                        + r["setup"]
                        + sum(
                            v[2]
                            for v in (
                                r["trials"][:k]
                                if key == "deterministic"
                                else r["trials"]
                            )
                        )
                        + sum(r["trials"][n][3] for n in order[:k])
                    )
                    res["trials"].append(
                        [k, overhead, wall, r["control"], r["seed"], int(i), f, order]
                    )
        rows = []
        for method, m in metrics.items():
            faults = [t for t in m["trials"] if not t[3]]
            hits = [t for t in faults if t[0]]
            rows.append(
                dict(
                    name=method,
                    found=len(hits),
                    tried=len(faults),
                    censored=len(faults) - len(hits),
                    probes=round(mean(t[0] for t in hits), 3),
                    restrictedMean=round(mean(t[0] or 14 for t in faults), 3),
                    budgets=[
                        sum(0 < (t[0] or 99) <= k for t in faults) for k in BUDGETS
                    ],
                    cost=percentile([t[2] for t in hits]),
                    allMeanMs=round(mean(t[2] for t in faults), 3),
                    fitMs=round(sum(m["training"]), 3),
                    rankMs=round(mean(t[1] for t in m["trials"]), 4),
                    seedHits={
                        str(seed): sum(
                            t[0] is not None and t[0] <= 4 and t[4] == seed
                            for t in faults
                        )
                        for seed in [42, 97]
                    },
                )
            )
        weights = dict(
            zip(
                FEATURES,
                np.mean(metrics["logistic"]["weights"], axis=0).round(4).tolist(),
                strict=True,
            )
        )
        splits[label] = dict(rows=rows, weights=weights)
        (ROOT / ("ranks-" + label + ".json")).write_text(
            json.dumps(
                {k: v["trials"] for k, v in metrics.items()}, separators=(",", ":")
            )
            + "\n"
        )
    return splits


def report():
    data = read()
    faults = [r for r in data if not r["control"]]
    hits = [r for r in faults if r.get("at")]
    controls = [r for r in data if r["control"]]
    found = len(set(r["id"] for r in hits))
    total = len(faults) // 2
    hist = Counter(t[4] for r in data for t in r["trials"])
    by = {
        k: {
            g: family([r for r in data if r[k] == g])
            for g in sorted({r[k] for r in data})
        }
        for k in ["family", "domain"]
    }
    missed = [
        dict(id=r["id"], family=r["family"], domain=r["domain"], seed=r["seed"])
        for r in faults
        if "at" not in r
    ]
    summary = dict(
        slug="bench-v2",
        engine="0.2.0",
        cases=total,
        controls=len(controls) // 2,
        seeds=[42, 97],
        budgets=BUDGETS,
        schemas=len(by["domain"]),
        distinct=found,
        detected=len(hits),
        runs=len(faults),
        interval=wilson(found, total),
        falsePositives=sum("at" in r for r in controls),
        observations=hist,
        first=percentile([r["firstMs"] for r in hits]),
        total=percentile([r["totalMs"] for r in hits]),
        probe=percentile(
            [t[3] for r in data for t in r["trials"] if t[4] != "duplicate"]
        ),
        shrink=percentile([r["shrinkMs"] for r in hits]),
        datasets=round(mean(r["at"] for r in hits), 3),
        reduction=round(100 * mean(r["reduction"] for r in hits), 3),
        counts=by,
        missed=missed,
        peakWorkerBytes=max(r["rss"] for r in data)
        * (1 if sys.platform == "darwin" else 1024),
        platform=platform.platform(),
        versions={
            n: version(n) for n in ("duckdb", "scikit-learn", "sqlglot", "numpy")
        },
    )
    with threadpool_limits(limits=1):
        summary["ranking"] = schedules(data)
    Path(ROOT / "results.json").write_text(json.dumps(summary, indent=2) + "\n")
    print(
        {
            k: v
            for k, v in summary.items()
            if k
            in (
                "cases",
                "controls",
                "runs",
                "detected",
                "distinct",
                "first",
                "falsePositives",
            )
        }
    )
    for title, r in summary["ranking"].items():
        print(title, [(x["name"], x["probes"], x["allMeanMs"]) for x in r["rows"]])


if __name__ == "__main__":
    report()
