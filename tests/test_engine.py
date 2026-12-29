import json
from pathlib import Path

import pytest
from counterexample.analysis import analyze
from counterexample.compare import diff
from counterexample.generate import fixtures, generate, values
from counterexample.schema import schema
from counterexample.search import compare, search
from hypothesis import given, settings

cases = json.loads(Path("examples/cases.json").read_text())


@pytest.mark.parametrize("case", cases, ids=lambda c: c["id"])
def test_known(case):
    result = compare(
        case["ddl"],
        case["data"],
        case["reference"],
        case["candidate"],
        case.get("ordered", False),
    )
    assert result["category"] in ("changed", "extra", "missing")
    if case["id"] == "fanout":
        assert result["left"]["rows"] == [(100,)]
        assert result["right"]["rows"] == [(200,)]
    if case["id"] == "attribution":
        assert (
            sum(x[1] for x in result["left"]["rows"])
            == sum(x[1] for x in result["right"]["rows"])
            == 1000
        )
    if case["id"] == "null":
        assert result["right"]["rows"] == []


def test_bag():
    assert diff([(1,), (2,)], [(2,), (1,)])["category"] == "match"
    assert diff([(1,)], [(1,), (1,)])["extra"] == [(1,)]
    assert diff([(1,), (2,)], [(2,), (1,)], True)["category"] == "changed"
    assert diff([(1,), (0,)], [(1,), (2,)], False, 1)["category"] == "match"
    assert diff([(None,)], [(0,)], False, 0.1)["category"] == "changed"


def test_replay():
    c = cases[1]
    args = c["ddl"], c["reference"], c["candidate"]
    result = search(*args)
    assert result["initial"] > result["final"] == 3
    assert result["data"] == search(*args)["data"]
    assert search(*args[:2], args[1], budget=3)["category"] == "match"


@given(fixtures(schema(cases[1]["ddl"]), ["100", "2024-02-29"]))
@settings(max_examples=30, deadline=None)
def test_fk(data):
    assert all(
        p["order_id"] in [None, *[r["id"] for r in data["orders"]]]
        for p in data["payments"]
    )


@pytest.mark.parametrize(
    "sql",
    [
        "DROP TABLE a",
        "SELECT 1; SELECT 2",
        "SELECT random()",
        "SELECT 1 LIMIT 1",
        "SELECT * FROM read_csv('x')",
        "SELECT * FROM main.t",
        "SELECT * INTO z FROM a",
    ],
)
def test_unsupported(sql):
    with pytest.raises(ValueError):
        analyze(sql)


def test_edges():
    assert values("DECIMAL(8,2)", ["1000"], 1)[:3] == ["1000", "999.99", "1000.01"]
    assert values("DATE", ["2024-03-01"], 1)[1] == "2024-02-29"
    assert generate(schema("create table x(a boolean)"), [], 5, 2) == generate(
        schema("create table x(a boolean)"), [], 5, 2
    )


@pytest.mark.parametrize(
    "ddl",
    [
        "",
        "create table x(a blob)",
        "create table x(a int,a int)",
        "create table t(id int primary key,x int references t(id))",
        "create table x(id int references z(id))",
        "drop table t",
    ],
)
def test_invalid(ddl):
    with pytest.raises(ValueError):
        schema(ddl)
