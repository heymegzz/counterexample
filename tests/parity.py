"""Generate the native side of the cross-runtime contract from actual executions."""

import json
from pathlib import Path

from counterexample.artifacts import replay, serialize


def golden():
    for c in json.loads(Path("examples/cases.json").read_text()):
        result = replay(c)
        assert result["category"] != "match"

        def outputs(which):
            return sorted(
                [
                    [str(v).lower() if v is not None else None for v in row]
                    for row in result[which]["rows"]
                ],
                key=str,
            )

        yield dict(id=c["id"], reference=outputs("left"), candidate=outputs("right"))


if __name__ == "__main__":
    Path("tests/e2e/golden.json").write_text(serialize(list(golden())) + "\n")
