"""Fixed observations derived by hand, isolated from both implementations."""

import json
from pathlib import Path


def case(
    key, ref, cand, left, right, ddl="CREATE TABLE x(k INTEGER)", data=None, **cfg
):
    return dict(
        id=key,
        ddl=ddl,
        reference=ref,
        candidate=cand,
        data=data if data is not None else {"x": [{"k": 1}]},
        left=left,
        right=right,
        **cfg,
    )


def cases():
    for n, x in enumerate(
        [
            "9007199254740991",
            "9007199254740992",
            "9007199254740993",
            "9223372036854775807",
            "-9223372036854775808",
            "-9007199254740993",
            "0.000000000000000001",
            "0.123456789012345678",
            "-0.012340000000000001",
            "99999999999999999999.123456789012345678",
            "1.2000",
        ]
    ):
        yield case(
            f"literal-{n}",
            "SELECT " + x + " AS v FROM x",
            "SELECT 0 AS v FROM x",
            [[x]],
            [["0"]],
        )
    yield case(
        "adjacent",
        "SELECT 9007199254740992 AS k FROM x",
        "SELECT 9007199254740993 AS k FROM x",
        [["9007199254740992"]],
        [["9007199254740993"]],
    )
    yield case("scaled", "SELECT 1e-7", "SELECT 2e-7", [["1e-07"]], [["2e-07"]])
    yield case(
        "sum",
        "SELECT SUM(0.123456789012345678) FROM x",
        "SELECT SUM(0.123456789012345679) FROM x",
        [["0.123456789012345678"]],
        [["0.123456789012345679"]],
    )
    yield case(
        "bill",
        "SELECT id FROM billing WHERE id >= 9007199254740993",
        "SELECT id FROM billing WHERE id>=9007199254740992",
        [],
        [["9007199254740992"]],
        "CREATE TABLE billing(id BIGINT)",
        {"billing": [{"id": "9007199254740992"}]},
    )
    yield case(
        "date",
        "SELECT lab FROM visits WHERE slot >= '2024-02-29'",
        "SELECT lab FROM visits WHERE slot > '2024-02-29'",
        [["E"]],
        [],
        "CREATE TABLE visits(lab VARCHAR, slot DATE)",
        {"visits": [{"lab": "E", "slot": "2024-02-29"}]},
    )
    yield case(
        "fx",
        "SELECT rate FROM rates",
        "SELECT rate+0.000000000000000001 FROM rates",
        [["0.012345678901234567"]],
        [["0.012345678901234568"]],
        "CREATE TABLE rates(rate DECIMAL(38,18))",
        {"rates": [{"rate": "0.012345678901234567"}]},
    )
    yield case(
        "classes",
        "SELECT COUNT(DISTINCT student) FROM enrolled",
        "SELECT COUNT(*) FROM enrolled",
        [["1"]],
        [["2"]],
        "CREATE TABLE enrolled(student INT,course INT,PRIMARY KEY(student,course))",
        {"enrolled": [dict(student=21, course=2), dict(student=21, course=4)]},
    )
    yield case(
        "airports",
        "SELECT hub FROM departures ORDER BY rank_id",
        "SELECT hub FROM departures ORDER BY rank_id DESC",
        [["LHR"], ["BLR"]],
        [["BLR"], ["LHR"]],
        "CREATE TABLE departures(hub VARCHAR,rank_id INT)",
        {"departures": [dict(hub="LHR", rank_id=1), dict(hub="BLR", rank_id=2)]},
        ordered=True,
    )
    yield case(
        "blank",
        "SELECT note FROM visits",
        "SELECT lower(note) FROM visits",
        [["NYC"], ["nyc"], [""], [None]],
        [["nyc"], ["nyc"], [""], [None]],
        "CREATE TABLE visits(note VARCHAR)",
        {"visits": [dict(note=s) for s in ("NYC", "nyc", "", None)]},
    )
    yield case(
        "cohorts",
        "SELECT COUNT(*) FROM kids k LEFT JOIN renewals r ON r.kid=k.id",
        "SELECT COUNT(*) FROM kids k JOIN renewals r ON r.kid=k.id",
        [["3"]],
        [["2"]],
        "CREATE TABLE kids(id INT PRIMARY KEY);CREATE TABLE renewals(id INT PRIMARY KEY,kid INT REFERENCES kids(id))",
        {
            "kids": [dict(id=11), dict(id=12)],
            "renewals": [dict(id=1, kid=11), dict(id=2, kid=11)],
        },
    )


if __name__ == "__main__":
    Path("tests/e2e/exact.json").write_text(json.dumps(list(cases()), indent=2) + "\n")
