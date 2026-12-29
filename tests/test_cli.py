import json
import sys
from datetime import date
from decimal import Decimal
from pathlib import Path

import duckdb
import pytest
from counterexample.artifacts import render, replay, sql_literal
from counterexample.cli import main
from counterexample.execute import printable

fixture = "examples/fanout.json"
case = json.loads(Path(fixture).read_text())


def call(monkeypatch, *args):
    monkeypatch.setattr(sys, "argv", ["counterexample", *map(str, args)])
    return main()


def test_pipeline(monkeypatch, tmp_path, capsys):
    target = tmp_path / "case.json"
    assert call(monkeypatch, "generate", fixture, "--offset", 2, "-o", target) == 0
    assert call(monkeypatch, "replay", target) == 1
    assert call(monkeypatch, "minimize", target, "-o", target) == 1
    assert call(monkeypatch, "compare", fixture, "--json", "-o", target) == 1
    assert (
        call(monkeypatch, "benchmark", "benchmarks/witnesses.json", "--budget", 4) == 0
    )
    assert call(monkeypatch, "export", target, "-o", target) == 0
    for key, value in [
        ("schema", "ddl"),
        ("reference", "reference"),
        ("candidate", "reference"),
    ]:
        (tmp_path / key).write_text(case[value])
    assert (
        call(
            monkeypatch,
            "compare",
            "--schema",
            tmp_path / "schema",
            "--reference",
            tmp_path / "reference",
            "--candidate",
            tmp_path / "candidate",
            "--budget",
            2,
        )
        == 0
    )
    assert "No differences" in capsys.readouterr().out


@pytest.mark.parametrize(
    "args",
    [
        ["compare"],
        ["generate", fixture, "--budget", 0],
        ["export", fixture],
        ["benchmark", "examples/cases.json"],
        ["replay", "missing"],
    ],
)
def test_exit_two(monkeypatch, args, capsys):
    assert call(monkeypatch, *args) == 2
    assert json.loads(capsys.readouterr().err)["error"]


def test_roundtrip():
    loaded = json.loads(render(case, "json"))
    assert replay(loaded)["category"] == "changed"
    with duckdb.connect(config={"enable_external_access": False}) as conn:
        conn.execute(render(case, "sql"))
        assert not conn.execute("SHOW TABLES").fetchall()
    namespace = {}
    exec(render(case, "pytest"), namespace)
    with pytest.raises(AssertionError):
        namespace["test_candidate"]()
    assert sql_literal("O'Connor") == "'O''Connor'"
    assert sql_literal(None) == "NULL"
    assert sql_literal(False) == "false"
    with pytest.raises(ValueError):
        sql_literal([1])
    assert printable(date(2024, 1, 1)) == "2024-01-01"
    assert printable(Decimal("1.020")) == "1.020"
    with pytest.raises(ValueError):
        replay(dict(case, mode="Invariant"))
