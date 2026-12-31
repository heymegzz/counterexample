from decimal import Decimal

import pytest
from counterexample.contracts import apply_contracts
from counterexample.execute import execute
from counterexample.generate import generate
from counterexample.plan import bindings
from counterexample.priority import forest, rank
from counterexample.schema import schema
from counterexample.search import search

ddl = """create table leases(id int primary key, starts date, ends date, total decimal(12,2) not null);
create table fees(id int primary key,lease_id int not null references leases(id), amount decimal(12,2))"""
profile = {"leases.starts": ["2024-02-29"], "leases.total": ["127.01"]}


def relation(op):
    return dict(op=op, table="fees", source="total", field="amount", via="lease_id")


after = dict(table="leases", op="after", field="ends", source="starts")


@pytest.mark.parametrize("rule", ["cap", "split", "copy"])
def test_contracts(rule):
    data = generate(
        schema(ddl),
        {},
        3,
        2,
        rows=3,
        domains=profile,
        profile="realistic",
        rules=[relation(rule), after],
    )
    assert data["leases"][0]["ends"] == "2024-03-01"
    amounts = [Decimal(r["amount"]) for r in data["fees"]]
    assert max(amounts) <= Decimal("127.01")
    if rule == "split":
        assert sum(amounts) == Decimal("127.01")
    if rule == "copy":
        assert min(amounts) == Decimal("127.01")
    execute(ddl, data, ["SELECT * FROM leases"])


@pytest.mark.parametrize(
    "edits",
    [
        dict(table="missing"),
        dict(field="id"),
        dict(field="lease_id"),
        dict(op="unknown"),
        dict(op="after"),
        dict(via="missing"),
        dict(source="ends"),
    ],
)
def test_invalid_relation(edits):
    with pytest.raises(ValueError):
        apply_contracts({}, schema(ddl), [{**relation("copy"), **edits}])


@pytest.mark.parametrize(
    "args",
    [
        dict(domains={"unknown": ["foo"]}),
        dict(domains={"leases.total": ["nan"]}),
        dict(domains={"leases.total": []}),
        dict(profile="magic"),
        dict(rules=["invalid"]),
        dict(rules=[after] * 9),
    ],
)
def test_invalid_domains(args):
    with pytest.raises(ValueError):
        generate(schema(ddl), {}, 1, 1, **args)


@pytest.mark.parametrize(
    "kind,hints,profile_name,expected",
    [
        ("DATE", ["9999-12-31"], "edge", "9999-12-31"),
        ("TIMESTAMP", ["2026-01-05 10:12:52"], "realistic", "2026-01-05 10:12:52"),
        ("BOOLEAN", [False], "realistic", True),
        ("VARCHAR", ["delayed"], "realistic", "delayed"),
        ("DECIMAL(6,2)", ["-0.80"], "edge", "-0.80"),
        ("BIGINT", ["9007199254740993"], "edge", "9007199254740993"),
        ("INT", [str(2**31)], "edge", 2**31 - 1),
    ],
)
def test_representable(kind, hints, profile_name, expected):
    assert (
        generate(
            schema("create table v(y " + kind + ")"), hints, 1, 1, profile=profile_name
        )["v"][0]["y"]
        == expected
    )


def test_model_uses_same_proposals():
    a, b = (
        "SELECT count(*) FROM leases",
        "SELECT count(*) FROM leases l JOIN fees f ON l.id=f.lease_id",
    )
    model = schema(ddl)
    hints = bindings(model, a, b)
    pool = [(i, generate(model, hints, 42, i)) for i in range(14)]
    order = rank(model, hints, a, b, pool)
    assert len(forest()) == 48
    assert sorted(order) == pool and order == rank(model, hints, a, b, pool)
    r = search(ddl, a, b, priority="forest", budget=4)
    assert r["diagnostics"]["proposed"] == 14 and r["tested"] <= 4
    with pytest.raises(ValueError):
        search(ddl, a, b, priority="bad")
