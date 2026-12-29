import json
from pathlib import Path

from catalog import catalog
from counterexample.search import compare


def verify(c):
    table = c["ddl"].split("(")[0].split()[-1]
    col = c["ddl"].split(",")[1].split()[0]
    from catalog import domains

    _, _, status, n = domains[c["domain"]]
    data = {table: []}
    if c["family"] != "empty":
        for i, value in enumerate([n, n, -2 * n, None, n + 1]):
            data[table].append(
                dict(
                    id=i + 1,
                    owner=None if i == 3 else 1,
                    status=None if i == 3 else status if i != 4 else "other",
                    event_day="2024-01-01",
                    **{col: value},
                )
            )
    result = compare(c["ddl"], data, c["reference"], c["candidate"])
    assert (result["category"] == "match") == c["control"], c["id"]
    return dict(**c, witness=data, category=result["category"], verified=True)


if __name__ == "__main__":
    records = list(map(verify, catalog()))
    Path("benchmarks/witnesses.json").write_text(json.dumps(records, indent=2) + "\n")
