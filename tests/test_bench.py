import json
from pathlib import Path

from counterexample.artifacts import replay
from counterexample.search import search


def test_manifest_and_blind_sample():
    labels = json.loads(Path("benchmarks/witnesses.json").read_text())
    samples = json.loads(Path("benchmarks/runs.json").read_text())
    assert len({x["id"] for x in labels if not x["control"]}) >= 150
    assert len({(r["id"], r["seed"]) for r in samples}) == len(labels) * 2
    assert not any(x["control"] and "tests" in x for x in samples)
    checked = set()
    for label in labels:
        family = label["family"]
        if family in checked:
            continue
        checked.add(family)
        assert (
            replay({**label, "data": label["witness"]})["category"] == label["category"]
        )
        if family == "threshold":
            assert (
                search(label["ddl"], label["reference"], label["candidate"], budget=5)[
                    "category"
                ]
                != "match"
            )
    assert len(checked) >= 9
