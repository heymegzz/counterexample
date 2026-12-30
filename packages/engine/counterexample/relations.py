from decimal import Decimal

from .precision import precise


@precise
def transform(data, rule, table="", column="", record=None):
    copy = {name: [dict(row) for row in rows] for name, rows in data.items()}
    if rule == "permute":
        return {k: v[::-1] for k, v in copy.items()}
    rows = copy[table]
    if rule == "append" and record:
        rows.append(record)
    elif rule == "double" and rows:
        for row in rows:
            row[column] = str(Decimal(str(row[column])) * 2)
    elif rule == "split" and rows and record:
        amount = Decimal(str(rows[0][column]))
        if amount % 2:
            raise ValueError("An even integral payment is required")
        rows[0][column] = str(amount / 2)
        rows.append({**rows[0], **record, column: str(amount / 2)})
    else:
        raise ValueError("Missing transformation precondition")
    return copy


@precise
def invariant(rows, rule, index=0, expected=0, other=1):
    vals = [r[index] for r in rows]
    if rule == "unique":
        return None not in vals and len(vals) == len(set(vals))
    if rule == "count":
        return len(set(vals) - {None}) == expected
    if rule == "retain":
        return expected in vals
    if rule == "total":
        return sum(Decimal(str(v)) for v in vals if v is not None) == Decimal(
            str(expected)
        )
    if rule == "nonnegative":
        return all(v is not None and v >= 0 for v in vals)
    if rule == "lte":
        return all(
            r[index] is not None and r[other] is not None and r[index] <= r[other]
            for r in rows
        )
    raise ValueError("Unknown property")
