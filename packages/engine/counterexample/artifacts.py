import json

from .execute import printable
from .schema import schema
from .search import compare


def replay(case):
    if case.get("mode") in ("Invariant", "Metamorphic"):
        raise ValueError("Replay browser property cases using the playground")
    return compare(
        case["ddl"],
        case["data"],
        case["reference"],
        case["candidate"],
        case.get("ordered", False),
        case.get("tolerance") or 0,
    )


def exact_int(value):
    return str(value) if abs(int(value)) > (1 << 53) - 1 else int(value)


def read_fixture(text):
    return json.loads(text, parse_int=exact_int, parse_float=str)


def portable(value):
    if isinstance(value, dict):
        return {k: portable(v) for k, v in value.items()}
    if isinstance(value, (tuple, list)):
        return [portable(v) for v in value]
    if type(value) is int:
        return exact_int(value)
    return value


def serialize(value):
    return json.dumps(
        portable(value),
        default=printable,
        allow_nan=False,
        indent=2,
        ensure_ascii=False,
    )


def sql_literal(value):
    if value is None:
        return "NULL"
    if isinstance(value, (int, float, bool)):
        return json.dumps(value)
    if isinstance(value, str):
        return "'" + value.replace("'", "''") + "'"
    raise ValueError("Expected scalar cell")


def render(case, kind):
    result = replay(case)
    saved = {
        **case,
        "version": 2,
        "numericEncoding": "exact-strings",
        "engine": "0.1.0",
        "expectedOutput": result["left"],
        "observed": result["right"],
        "signature": result["category"],
    }
    body = serialize(saved)
    if kind == "json":
        if replay(json.loads(body))["category"] != result["category"]:
            raise ValueError("Roundtrip changed signature")
        return body
    if kind == "pytest":
        return f"""import json
from counterexample.artifacts import replay


def test_candidate():
    assert replay(json.loads({body!r}))["category"] == "match"
"""
    statements = []
    model = schema(case["ddl"])
    for table, info in model.items():
        for row in case["data"][table]:
            values = ", ".join(sql_literal(row[k]) for k in info["columns"])
            statements.append(f'INSERT INTO "{table}" VALUES ({values});')
    header = "-- " + json.dumps(
        {
            k: v
            for k, v in saved.items()
            if k not in ("ddl", "data", "reference", "candidate")
        },
        default=printable,
    )
    return "\n".join(
        [
            header,
            "BEGIN TRANSACTION;",
            *(t["statement"] + ";" for t in model.values()),
            *statements,
            case["reference"].strip().rstrip(";") + ";",
            case["candidate"].strip().rstrip(";") + ";",
            "ROLLBACK;",
        ]
    )
