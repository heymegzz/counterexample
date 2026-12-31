import re
from datetime import date, datetime, timedelta
from decimal import Decimal, InvalidOperation

from hypothesis import strategies as st

from .contracts import apply_contracts
from .plan import predicate
from .precision import precise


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
            if num.is_finite() and abs(num) < 10**38 and num == num.quantize(step):
                nums.extend(format(num + d, "f") for d in (0, -step, step))
        except InvalidOperation:
            continue
    return nums + [100, 50, 0, 1, -1, 500, 200, 300, index]


def accepts(value, checks, kind):
    def typed(x):
        if kind in ("DATE", "TIMESTAMP"):
            return datetime.fromisoformat(str(x))
        if kind in ("BOOLEAN", "VARCHAR"):
            return str(x)
        return Decimal(str(x))

    for op, v in checks:
        a, b = typed(value), typed(v)
        if not {
            ">": a > b,
            ">=": a >= b,
            "=": a == b,
            "!=": a != b,
            "<>": a != b,
            "<": a < b,
            "<=": a <= b,
        }[op]:
            return False
    return True


@precise
def domain(column, spec, hints, profile, custom):
    kind = spec["type"]
    checks = [predicate(c) for c in spec["checks"]]
    bounds = [v for _, v in checks]
    pins = [*hints, *bounds]
    if "default" in spec and spec["default"].upper() != "NULL":
        pins.append(spec["default"].strip("'"))
    if custom is not None:
        if not isinstance(custom, list) or not custom or len(custom) > 64:
            raise ValueError("Supply 1-64 choices for " + column)
        pins = custom
    result: list = []
    if kind == "VARCHAR":
        result.extend(str(x) for x in pins)
        if custom is None:
            if re.search("name|owner|customer|person", column):
                result += ["Aditi", "Rahul", "Customer A", "Customer B"]
            elif re.search("state|status|stage", column):
                result += ["completed", "cancelled", "pending", "refunded"]
            else:
                result += ["A", "B", "completed", "pending"]
            if profile == "edge":
                result += ["", " ", "a", "0"]
            result += [f"{column}-{i}" for i in range(1, 26)]
    elif kind in ("DATE", "TIMESTAMP"):
        for x in pins + ([] if custom is not None else ["2025-01-01"]):
            try:
                d = datetime.fromisoformat(str(x))
                for offset in [0] if custom is not None else [0, -1, 1, *range(2, 29)]:
                    dt = d + timedelta(
                        **{("days" if kind == "DATE" else "seconds"): offset}
                    )
                    result.append(str(dt.date() if kind == "DATE" else dt))
            except (ValueError, OverflowError):
                continue
    elif kind == "BOOLEAN":
        result = [
            v
            for v in (True, False)
            if custom is None or str(v).lower() in [str(x).lower() for x in custom]
        ]
    else:
        p, s = map(int, re.findall(r"\d+", kind)) if "," in kind else (0, 0)
        step = Decimal(1).scaleb(-s)
        lim = 10 ** (p - s) if p else 2 ** (63 if kind == "BIGINT" else 31)
        minimum = Decimal(-lim) + step if p else Decimal(-lim)

        def add(raw):
            try:
                n = Decimal(str(raw))
                if n.is_finite() and minimum <= n < lim and n.quantize(step) == n:
                    result.append(
                        format(n.quantize(step), "f")
                        if p or abs(n) > 2**53 - 1
                        else int(n)
                    )
            except InvalidOperation:
                pass

        for value in pins:
            if re.fullmatch(
                r"[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d{1,3})?", str(value), re.I
            ):
                n = Decimal(str(value))
                add(n)
                if custom is None:
                    add(n - step)
                    add(n + step)
                    if value in bounds:
                        for i in range(2, 28):
                            add(n + step * i)
                            add(n - step * i)
        if custom is None:
            for v in (
                [100, 50, 500, 200, 300]
                if re.search("amount|total|price|debit|fee|paid|cost", column)
                else [1, 2, 3, 4, 101, 1024]
            ):
                add(v)
            if profile == "edge":
                for edge in [0, -1, lim - step, minimum, 9007199254740993]:
                    add(edge)
            for i in range(5, 32):
                add(i)
    return [v for v in dict.fromkeys(result) if accepts(v, checks, kind)]


def identity(row, key):
    return tuple(row[k] for k in key)


def generate(
    model: dict,
    hints: list | dict,
    seed: int,
    case: int,
    rows: int = 4,
    *,
    profile="edge",
    domains=None,
    rules=None,
) -> dict:
    if not 1 <= rows <= 24 or profile not in ("edge", "realistic"):
        raise ValueError("Use 1–24 rows and the realistic or edge profile")
    domains = domains or {}
    if set(domains) - {t + "." + c for t in model for c in model[t]["columns"]}:
        raise ValueError("Unknown domain column")
    data: dict = {}
    state = (seed + case * 7919) & 0xFFFFFFFF

    def pick(n):
        nonlocal state
        state = (1664525 * state + 1013904223) & 0xFFFFFFFF
        return (state * n) >> 32

    for table, t in model.items():
        dest: list = []
        data[table] = dest
        if case == 0:
            continue
        cols = t["columns"]
        groups = t["keys"]
        pools = {
            k: domain(
                k,
                c,
                hints.get(table, {}).get(k, []) if isinstance(hints, dict) else hints,
                profile,
                domains.get(table + "." + k),
            )
            for k, c in cols.items()
        }
        single = {g[0] for g in groups if len(g) == 1}
        # Each non-null unique tuple needs a varying component. Rotate the
        # driver across probes, so a single column can repeat in either role.
        drivers = set(single)
        for key in groups:
            if not drivers.intersection(key):
                drivers.add(key[(case - 1) % len(key)])
        count = (
            [0, 1, rows, min(2, rows), rows, rows, rows, rows, rows, rows][case]
            if case < 10
            else pick(rows + 1)
        )
        # A parent shared by every child isolates fanout from missing-parent effects.
        if (
            case == 2
            and len(model) == 2
            and not t["refs"]
            and any(any(ref[1] == table for ref in x["refs"]) for x in model.values())
        ):
            count = 1
        if (
            case == 5
            and not t["refs"]
            and any(
                any(parent == table for _, parent, _ in child["refs"])
                for child in model.values()
            )
        ):
            count = 0
        if case == 6 and t["refs"]:
            count = 0
        if any(
            not data[p] and any(not cols[k]["nullable"] for k in local)
            for local, p, _ in t["refs"]
        ):
            continue
        used: list[set] = [set() for _ in groups]
        for i in range(count):
            for attempt in range(min(32, max(2, rows * 2))):
                row: dict = {}
                for k, c in cols.items():
                    pool = pools[k]
                    if not pool:
                        raise ValueError("No admissible domain for " + table + "." + k)
                    idx = (
                        [0, 0, 0, 0, 1, 2, 0, 0, 1, 2][case]
                        if case < 10
                        else pick(len(pool))
                    )
                    if k in drivers:
                        idx = (
                            (i + attempt + (0 if case <= 3 else case - 3))
                            if case < 10
                            else idx + attempt
                        )
                    elif case in (2, 7):
                        idx = i
                    elif case == 3 and i == 0 and c["nullable"] and profile == "edge":
                        row[k] = None
                        continue
                    elif (
                        case > 9 and c["nullable"] and profile == "edge" and not pick(6)
                    ):
                        row[k] = None
                        continue
                    row[k] = pool[idx % len(pool)]
                for j, (local, parent, remote) in enumerate(t["refs"]):
                    choices = [
                        r for r in data[parent] if all(r[k] is not None for k in remote)
                    ]
                    optional = all(cols[k]["nullable"] for k in local)
                    first = case in (2, 3) and not drivers.intersection(local)
                    if optional and (
                        not choices or (case == 3 and not i and profile == "edge")
                    ):
                        row.update(dict.fromkeys(local))
                        continue
                    if not choices:
                        break
                    index = (0 if first else i) if case < 10 else pick(len(choices))
                    if case in (7, 8):
                        index = i if (j + case) % 2 else 0
                    if attempt:
                        index += attempt // (len(choices) ** j)
                    target = choices[index % len(choices)]
                    for a, b in zip(local, remote, strict=True):
                        row[a] = target[b]
                else:
                    tuples = [identity(row, g) for g in groups]
                    if any(
                        None not in value and value in used[z]
                        for z, value in enumerate(tuples)
                    ):
                        continue
                    if any(
                        not accepts(
                            row[k], [predicate(x) for x in c["checks"]], c["type"]
                        )
                        for k, c in cols.items()
                        if row[k] is not None
                    ):
                        continue
                    for z, value in enumerate(tuples):
                        used[z].add(value)
                    dest.append(row)
                    break
                break
    return apply_contracts(data, model, rules) if rules is not None else data


@st.composite
def fixtures(draw, model, hints):
    return generate(
        model,
        hints,
        draw(st.integers(0, 2**32 - 1)),
        draw(st.integers(0, 100)),
        draw(st.integers(1, 12)),
    )
