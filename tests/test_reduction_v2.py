import json
from pathlib import Path

import duckdb
import pytest
from counterexample.execute import InvalidInput, execute
from counterexample.reduce import cascade, minimize, reduce_case
from counterexample.schema import schema
from counterexample.search import search

payment = json.loads(Path("examples/cases.json").read_text())[1]


def test_supporting_children_retained():
    case = {
        **payment,
        "data": {t: [dict(r) for r in rows] for t, rows in payment["data"].items()},
    }
    case["data"]["orders"].append({**case["data"]["orders"][0], "id": 217, "amount": 1})
    r = reduce_case(case)
    assert r["final"] == 3 and r["deletionChecked"] and not r["bounded"]
    assert r["diagnosis"]["relationships"][0]["related"] == [1, 2]
    assert r["diagnosis"]["verified"] is False
    assert r["outcome"]["right"]["rows"] == [(200,)]
    assert any("rejected" in x["reason"] for x in r["probes"])


def test_cascade_keeps_optional_orphan():
    ddl = "create table orgs(a int,b int,primary key(a,b));create table users(id int primary key,a int,b int,foreign key(a,b) references orgs(a,b));create table accounts(uid int references users(id))"
    d = {
        "orgs": [],
        "users": [dict(id=1, a=None, b=1), dict(id=2, a=5, b=4)],
        "accounts": [dict(uid=2), dict(uid=1)],
    }
    assert cascade(schema(ddl), d)["accounts"] == [{"uid": 1}]
    execute(ddl, d, ["SELECT uid FROM accounts"])


def test_time_budget_starts_before_replay():
    r = minimize({"x": [1, 2, 3]}, lambda _: "changed", seconds=0)
    assert r["bounded"] and not r["deletionChecked"] and not r["iterations"]
    assert minimize({"x": [1]}, lambda _: "changed")["final"] == 0


def test_initial_invalid_rejected():
    with pytest.raises(ValueError):
        minimize({}, lambda _: "invalid")


def test_scalar_shrink_preserves_output_contract():
    s = dict(
        ddl="create table x(i int,seat varchar,check(i>0))",
        reference="SELECT COUNT(*) FROM x WHERE i>=1",
        candidate="SELECT COUNT(*) FROM x WHERE i>1",
        data={"x": [{"i": 1, "seat": "West"}]},
    )
    r = reduce_case(s, simplify=True)
    assert r["data"] == {"x": [{"i": 1, "seat": ""}]}
    assert r["diagnosis"]["boundaries"][0]["value"] == 1
    assert any(t["reason"] == "rejected: invalid" for t in r["probes"])


def test_invalid_query_errors_are_not_matches():
    with pytest.raises(duckdb.ConversionException):
        search(
            "create table t(k int)",
            "select k from t",
            "select cast('bad' as int) from t",
            budget=4,
        )
    with pytest.raises(InvalidInput):
        execute(
            "create table t(k int)", {"t": [{"k": "bad"}]}, ["select count(*) from t"]
        )


def test_missing_and_repeated_business_rows():
    s = dict(
        ddl="create table t(k int)",
        reference="SELECT DISTINCT k FROM t",
        candidate="SELECT k FROM t",
        data={"t": [{"k": 7}, {"k": 7}, {"k": None}, {"k": None}]},
    )
    r = reduce_case(s, budget=1)
    assert r["diagnosis"]["repeated"] or r["diagnosis"]["nulls"]
    assert r["bounded"]
