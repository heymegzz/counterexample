from decimal import Decimal
from time import perf_counter

import duckdb

from .analysis import analyze
from .compare import diff
from .execute import execute
from .generate import generate
from .reduce import minimize
from .schema import schema


def numeric(kind):
    return kind.startswith(
        (
            "INT",
            "BIGINT",
            "SMALLINT",
            "HUGEINT",
            "DECIMAL",
            "DOUBLE",
            "FLOAT",
            "UBIGINT",
        )
    )


def compare(ddl, data, reference, candidate, ordered=False, tolerance=0):
    left, right = execute(ddl, data, [reference, candidate])
    if len(left["types"]) != len(right["types"]) or any(
        a != b and not (numeric(a) and numeric(b))
        for a, b in zip(left["types"], right["types"])
    ):
        return dict(category="incompatible", left=left, right=right)

    def normalize(row):
        return tuple(
            Decimal(str(x)) if numeric(k) and x is not None else x
            for x, k in zip(row, left["types"])
        )

    return dict(
        left=left,
        right=right,
        **diff(
            list(map(normalize, left["rows"])),
            list(map(normalize, right["rows"])),
            ordered,
            tolerance,
        ),
    )


def search(
    ddl,
    reference,
    candidate,
    seed=42,
    budget=16,
    rows=4,
    ordered=False,
    tolerance=0,
    shrink=True,
):
    if not 1 <= budget <= 100:
        raise ValueError("Budget must be 1–100")
    model = schema(ddl)
    hints = analyze(reference)["literals"] + analyze(candidate)["literals"]
    start = perf_counter()
    tested = 0

    def check(data):
        try:
            out = compare(ddl, data, reference, candidate, ordered, tolerance)
            if (
                out["category"] == "changed"
                and len(out["left"]["rows"]) == len(out["right"]["rows"]) == 1
            ):
                a, b = out["left"]["rows"][0], out["right"]["rows"][0]
                if len(a) == 1 and numeric(out["left"]["types"][0]):
                    if a[0] is None or b[0] is None:
                        return "null-left" if a[0] is None else "null-right"
                    return "increase" if a[0] < b[0] else "decrease"
            return out["category"]
        except (duckdb.ConstraintException, duckdb.ConversionException):
            return "invalid"

    for index in range(budget):
        data = generate(model, hints, seed, index, rows)
        kind = check(data)
        if kind == "invalid":
            continue
        tested += 1
        if kind != "match":
            result = (
                minimize(data, check)
                if shrink and kind != "incompatible"
                else dict(data=data, category=kind)
            )
            return dict(
                **result,
                **{
                    "outcome": compare(
                        ddl, result["data"], reference, candidate, ordered, tolerance
                    )
                },
                seed=seed,
                case=index,
                tested=tested,
                elapsed=(perf_counter() - start) * 1000,
            )
    return dict(
        category="match" if tested else "inconclusive",
        tested=tested,
        seed=seed,
        message="No differences found in the tested cases."
        if tested
        else "No valid cases generated.",
    )
