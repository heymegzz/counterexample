import json
from decimal import Decimal

import pytest
from counterexample.artifacts import read_fixture, render, replay
from counterexample.compare import compatible
from counterexample.search import compare


@pytest.mark.parametrize(
    "x,y",
    [
        ("9007199254740992", "9007199254740993"),
        ("-9223372036854775808", "-9223372036854775807"),
        ("0.123456789012345678", "0.123456789012345679"),
        (
            "99999999999999999999.123456789012345678",
            "99999999999999999999.123456789012345679",
        ),
        ("1e-7", "1e-8"),
    ],
)
def test_sql_values(x, y):
    r = compare("create table t(k int)", {"t": []}, "SELECT " + x, "SELECT " + y)
    assert r["category"] == "changed"
    assert Decimal(str(r["left"]["rows"][0][0])) == Decimal(x)
    assert Decimal(str(r["right"]["rows"][0][0])) == Decimal(y)


def test_round_trip_amount():
    raw = read_fixture(
        '{"m":[{"id":9223372036854775807,"cost":12345678901234567890.123456789012340000}]}'
    )
    case = dict(
        ddl="create table m(id BIGINT, cost DECIMAL(38,18))",
        data=raw,
        reference="SELECT id,cost FROM m",
        candidate="SELECT id- 1,cost FROM m",
    )
    assert replay(case)["category"] == "changed"
    saved = json.loads(render(case, "json"))
    assert (
        saved["data"]
        == raw
        == {
            "m": [
                {
                    "id": "9223372036854775807",
                    "cost": "12345678901234567890.123456789012340000",
                }
            ]
        }
    )
    assert saved["expectedOutput"]["rows"] == [list(raw["m"][0].values())]
    assert replay(saved) == replay(case)
    assert "9223372036854775807" in render(case, "sql")


def test_tolerance_full_width():
    assert not compatible(
        Decimal("10000000000000000000.000000000000000001"),
        0,
        Decimal("10000000000000000000"),
    )
