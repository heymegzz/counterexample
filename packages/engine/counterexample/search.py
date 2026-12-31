from decimal import Decimal
from time import perf_counter

from .compare import diff
from .execute import InvalidInput, execute
from .generate import generate
from .plan import bindings
from .reduce import reduce_case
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
    *,
    profile="edge",
    domains=None,
    rules=None,
    priority="deterministic",
    reduce_budget=64,
    simplify=False,
):
    if priority not in ("deterministic", "forest") or not 1 <= reduce_budget <= 100:
        raise ValueError("Invalid priority or minimization budget")
    if not 1 <= budget <= 100:
        raise ValueError("Budget must be 1–100")
    start = perf_counter()
    model = schema(ddl)
    hints = bindings(model, reference, candidate)
    tested = invalid = duplicates = attempted = 0
    seen = set()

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
        except InvalidInput:
            return "invalid"

    def proposals():
        for n in range(max(14, budget) if priority == "forest" else budget):
            yield (
                n,
                generate(
                    model,
                    hints,
                    seed,
                    n,
                    rows,
                    profile=profile,
                    domains=domains,
                    rules=rules,
                ),
            )

    def diagnostics():
        return dict(
            generated=attempted,
            valid=tested,
            invalid=invalid,
            duplicates=duplicates,
            priority=priority,
            profile=profile,
            exhausted=attempted == budget,
            proposed=max(14, budget) if priority == "forest" else attempted,
        )

    pool = proposals()
    if priority == "forest":
        from .priority import rank

        pool = iter(rank(model, hints, reference, candidate, list(pool))[:budget])
    for index, data in pool:
        attempted += 1
        fingerprint = str(data)
        if fingerprint in seen:
            duplicates += 1
            continue
        seen.add(fingerprint)
        kind = check(data)
        if kind == "invalid":
            invalid += 1
            continue
        tested += 1
        if kind != "match":
            result = (
                reduce_case(
                    dict(
                        ddl=ddl,
                        reference=reference,
                        candidate=candidate,
                        data=data,
                        ordered=ordered,
                        tolerance=tolerance,
                    ),
                    reduce_budget,
                    simplify,
                )
                if shrink and kind != "incompatible"
                else dict(data=data, category=kind)
            )
            return dict(
                **{k: v for k, v in result.items() if k != "outcome"},
                **{
                    "outcome": compare(
                        ddl, result["data"], reference, candidate, ordered, tolerance
                    )
                },
                diagnostics=diagnostics(),
                seed=seed,
                case=index,
                tested=tested,
                elapsed=(perf_counter() - start) * 1000,
            )
    return dict(
        category="match" if tested else "inconclusive",
        tested=tested,
        diagnostics=diagnostics(),
        seed=seed,
        message="No differences found in the tested cases."
        if tested
        else "No valid cases generated.",
    )
