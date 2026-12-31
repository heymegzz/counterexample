"""Observations are derived from the retained rows, never inferred from query keywords."""

from collections import Counter
from decimal import Decimal

from .plan import observations


def certificate(data, model, out):
    left, right = out["left"], out["right"]
    topology = []
    findings = []
    for table, spec in model.items():
        rows = data[table]
        for local, parent, remote in spec["refs"]:
            children: dict = {}
            for i, r in enumerate(rows):
                key = tuple(str(r[k]) for k in local if r[k] is not None)
                if len(key) == len(local):
                    children.setdefault(key, []).append(i + 1)
            topology.append(any(len(v) > 1 for v in children.values()))
            for i, p in enumerate(data[parent]):
                key = tuple(str(p[k]) for k in remote)
                matches = children.get(key, [])
                if len(matches) != 1:
                    findings.append(
                        dict(
                            parent=parent,
                            ordinal=i + 1,
                            key=dict(zip(remote, key, strict=True)),
                            child=table,
                            related=matches,
                        )
                    )
    polarity = []
    a, b = left["rows"], right["rows"]
    if len(a) == len(b) == 1 and len(a[0]) == len(b[0]):
        for x, y in zip(a[0], b[0], strict=True):
            if x == y:
                polarity.append("equal")
            elif x is None or y is None:
                polarity.append("null-left" if x is None else "null-right")
            elif type(x) in (int, float, Decimal) and type(y) in (int, float, Decimal):
                polarity.append("increase" if x < y else "decrease")
            else:
                polarity.append("value")

    def cardinality(rows):
        return str(min(2, len(rows)))

    return [
        out["category"],
        cardinality(a),
        cardinality(b),
        polarity,
        topology,
    ], findings


def evidence(model, case, result):
    data = case["data"]
    signature, edges = certificate(data, model, result)
    conditions = []
    for role in ("reference", "candidate"):
        for table, column, op, values in observations(case[role]):
            for t, rows in data.items():
                if table and t != table:
                    continue
                for i, row in enumerate(rows):
                    if column in row and str(row[column]) in values:
                        conditions.append(
                            dict(
                                side=role,
                                table=t,
                                row=i + 1,
                                column=column,
                                value=row[column],
                                operator=op,
                            )
                        )
    repeated: list = []
    nulls = []
    for t, rows in data.items():
        for c in model[t]["columns"]:
            counts = Counter(row[c] for row in rows)
            if counts[None]:
                nulls.append(dict(table=t, field=c, count=counts[None]))
            repeated.extend(
                dict(table=t, column=c, value=v, count=n)
                for v, n in counts.items()
                if n > 1 and v is not None
            )
    hypothesis = "Inspect the row-level result delta."
    sql = case["reference"] + " " + case["candidate"]
    if edges and "JOIN" in sql.upper():
        hypothesis = (
            "Review the effect of missing or repeated child rows on the result grain."
        )
    elif conditions:
        hypothesis = "Inspect predicate inclusion at the observed boundary."
    elif nulls:
        hypothesis = "Inspect three-valued conditions and nullable aggregate arguments."
    elif repeated:
        hypothesis = "Inspect grouping keys and duplicate multiplicity."
    return dict(
        signature=signature,
        relationships=edges[:16],
        boundaries=conditions[:16],
        nulls=nulls[:16],
        repeated=repeated[:16],
        hypothesis=hypothesis,
        verified=False,
        queryShapes={x: case[x][:1500] for x in ("reference", "candidate")},
    )
