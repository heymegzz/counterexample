from datetime import date, timedelta
from decimal import Decimal, InvalidOperation

from counterexample.precision import precise
from hypothesis import strategies as st


@precise
def values(kind: str, hints: list, index: int) -> list:
    if kind == "BOOLEAN":
        return [True, False]
    if kind in ("DATE", "TIMESTAMP"):
        days: list[str] = []
        for v in [*hints, "2025-01-01"]:
            try:
                day = date.fromisoformat(str(v))
                days.extend(str(day + timedelta(days=d)) for d in (0, -1, 1))
            except (ValueError, OverflowError):
                continue
        return days
    if kind == "VARCHAR":
        return [v for v in hints if isinstance(v, str)] + [
            "completed",
            "cancelled",
            "A",
            "B",
            "",
            f"user{index}",
        ]
    precision = int(kind.split(",")[1][:-1]) if "," in kind else 0
    step = Decimal(1).scaleb(-precision)
    nums: list = []
    for v in hints:
        try:
            num = Decimal(str(v))
            if num.is_finite() and abs(num) < 10**12 and num == num.quantize(step):
                nums.extend(format(num + d, "f") for d in (0, -step, step))
        except InvalidOperation:
            continue
    return nums + [100, 50, 0, 1, -1, 500, 200, 300, index]


def generate(model: dict, hints: list, seed: int, case: int, rows: int = 4) -> dict:
    if not 1 <= rows <= 24:
        raise ValueError("Use 1–24 rows per table")
    state = (seed + case * 7919) & 0xFFFFFFFF

    def draw(n):
        nonlocal state
        state = (1664525 * state + 1013904223) & 0xFFFFFFFF
        return state % n

    data: dict = {}
    for table, t in model.items():
        data[table] = []
        keys = {k for group in t["keys"] for k in group}
        count = [0, 1, rows, min(rows, 2), rows][case] if case < 5 else draw(rows + 1)
        if any(not data[parent] for _, parent, _ in t["refs"]):
            count = 0
        for i in range(count):
            row = {}
            for col, c in t["columns"].items():
                domain = values(c["type"], hints, i + 1)
                v = (
                    domain[draw(len(domain))]
                    if case >= 5
                    else domain[(i + case - 1) % len(domain)]
                )
                if col in keys:
                    v = {
                        "VARCHAR": f"k{i + 1}",
                        "BOOLEAN": bool(i % 2),
                        "DATE": str(date(2025, 1, i + 1)),
                        "TIMESTAMP": str(date(2025, 1, i + 1)),
                    }.get(c["type"], i + 1)
                elif c["nullable"] and (
                    case == 3 and i == 0 or case > 4 and draw(5) == 0
                ):
                    v = None
                row[col] = v
            for local, parent, remote in t["refs"]:
                target = data[parent][0 if case in (2, 3) else draw(len(data[parent]))]
                for a, b in zip(local, remote):
                    row[a] = target[b]
                if (
                    case == 3
                    and i == 0
                    and all(
                        t["columns"][k]["nullable"] and k not in keys for k in local
                    )
                ):
                    row.update(dict.fromkeys(local))
            data[table].append(row)
    return data


@st.composite
def fixtures(draw, model, hints):
    return generate(
        model,
        hints,
        draw(st.integers(0, 2**32 - 1)),
        draw(st.integers(0, 100)),
        draw(st.integers(1, 12)),
    )
