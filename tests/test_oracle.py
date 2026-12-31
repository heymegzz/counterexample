import json
from pathlib import Path

import pytest
from counterexample.execute import printable
from counterexample.search import compare


@pytest.mark.parametrize(
    "job", json.loads(Path("tests/e2e/exact.json").read_text()), ids=lambda c: c["id"]
)
def test_native_oracle(job):
    result = compare(
        job["ddl"],
        job["data"],
        job["reference"],
        job["candidate"],
        job.get("ordered", False),
    )
    for side in ("left", "right"):
        rows = [
            [None if v is None else str(printable(v)) for v in r]
            for r in result[side]["rows"]
        ]
        assert rows == job[side]
    assert result["category"] not in ("match", "incompatible")
