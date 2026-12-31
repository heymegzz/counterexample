"""Label mutations by execution on independently authored boundary fixtures."""

import json
from collections import Counter
from pathlib import Path

from counterexample.execute import printable
from counterexample.search import compare

from benchmarks.v2.catalog import DOMAINS, proposals

ROOT = Path(__file__).parent


def fixture(i, variant):
    _, p, c, b, d, x, day, group = DOMAINS[i].split()
    fk = p.rstrip("s") + "_id"
    key = d.rstrip("s") + "_id"
    tenant = {"tenant": 9} if i % 3 == 2 else {}
    if variant == 0:
        return {name: [] for name in (p, c, d, b)}
    ids = [1, 2, 3, 4, 5, 6, 7]
    extra = ["active", "until_day", "ceiling", "label", "memo"][i // 4]
    child = ["listed", "local_code", "batch", "rebate", "revision"][i % 5]
    dim = ["email", "registered", "external_no", "weight"][i % 4]
    link = ["score", "started", "visible", "version_no", "source_ref"][i // 4]
    rows = {k: [] for k in (p, c, d, b)}
    dates = [
        "2025-01-01",
        "2025-01-02",
        "2024-12-31",
        None,
        "2025-01-01",
        "2024-02-29",
        "2026-01-01",
    ]
    if variant == 2:
        dates = dates[::-1]
    for j, k in enumerate(ids):
        m = [100, 100, 101, -25, 200, 0, 99][j]
        if variant == 2:
            m = [-10, 100, 0, 99, 100, 200, -100][j]
        rows[p].append(
            dict(
                **tenant,
                id=k,
                **{
                    x: m,
                    day: dates[j],
                    group: ["Gold", "Gold", None, "Silver", None, "Gold", "Silver"][j],
                    extra: [True, "2025-01-01", 250, "label" + str(k), "active"][
                        i // 4
                    ],
                },
            )
        )
        rows[d].append(
            dict(id=k, **{dim: ["a@sample.test", "2000-01-01", k, 20][i % 4]})
        )
    for j, k in enumerate([1, 1, 4, 5, 5, 6] if variant == 1 else [3, 4, 4, 7]):
        rows[c].append(
            dict(
                **tenant,
                id=j + 2,
                **{
                    fk: k,
                    x: [20, None, 100, -25, 40, 501][j],
                    day: dates[j],
                    child: [True, "NYC", 16, 10, 3][i % 5],
                    "status": [
                        "completed",
                        "pending",
                        "completed",
                        "cancelled",
                        "cancelled",
                        "refunded",
                    ][j],
                },
            )
        )
    for j, (a, h) in enumerate(
        [(1, 3), (1, 4), (2, 4), (4, 2), (6, 1)]
        if variant == 1
        else [(2, 1), (5, 1), (7, 1)]
    ):
        rows[b].append(
            {
                **tenant,
                fk: a,
                key: h,
                link: [j, "2024-01-0" + str(j + 1), bool(j % 2), j, "direct" + str(j)][
                    i // 4
                ],
            }
        )
    return rows


def run(q, data):
    return compare(q["ddl"], data, q["reference"], q["candidate"])


def validate():
    targets = {
        "predicate": 70,
        "temporal": 56,
        "nested": 60,
        "join": 94,
        "composite": 62,
        "numeric": 35,
        "aggregation": 80,
        "group": 55,
        "null": 62,
        "control": 115,
    }
    seen = set()
    out = []
    tally = Counter()
    rejected = Counter()
    for q in proposals():
        family = q["family"]
        if tally[family] >= targets[family] or q["template"] in seen:
            continue
        try:
            bad = family != "control"
            for v in [1, 0, 2] if bad else [0, 1, 2]:
                data = fixture(q["schema"], v)
                r = run(q, data)
                if r["category"] == "incompatible":
                    raise ValueError("schema")
                if bad and r["category"] != "match":
                    break
                if not bad and r["category"] != "match":
                    raise AssertionError(q["id"])
            else:
                if bad:
                    rejected[family] += 1
                    continue
        except ValueError as err:
            rejected[str(err)[:52]] += 1
            continue
        seen.add(q["template"])
        tally[family] += 1
        out.append(
            {
                **q,
                "verified": True,
                "control": not bad,
                "data": data,
                "expected": r,
                "seed": 42,
            }
        )
        if all(tally[k] >= v for k, v in targets.items()):
            break
        if len(out) % 100 == 0:
            print(len(out), tally, flush=True)
    print(tally, rejected)
    assert len([x for x in out if not x["control"]]) >= 500
    assert tally["control"] >= 100
    Path(ROOT / "cases.json").write_text(
        json.dumps(out, default=printable, separators=(",", ":")) + "\n"
    )
    Path(ROOT / "blind.json").write_text(
        json.dumps(
            [{k: x[k] for k in ("ddl", "reference", "candidate")} for x in out],
            separators=(",", ":"),
        )
        + "\n"
    )


if __name__ == "__main__":
    validate()
