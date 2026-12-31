from decimal import Decimal

from .precision import precise


@precise
def apply_contracts(data, model, rules):
    """Mutate only freshly generated data. Database validation follows this phase."""

    def resolve(table, column):
        if table not in model or column not in model[table]["columns"]:
            raise ValueError("Unknown rule column")
        return model[table]["columns"][column]["type"]

    if not isinstance(rules, list) or len(rules) > 8:
        raise ValueError("Supply at most eight generation rules")
    for rule in rules:
        if not isinstance(rule, dict):
            raise ValueError("Invalid generation rule")
        op = rule.get("op")
        t = rule.get("table")
        field = rule.get("field")
        source = rule.get("source")
        kind = resolve(t, field)
        if any(field in g for g in model[t]["keys"]) or any(
            field in g for g, _, _ in model[t]["refs"]
        ):
            raise ValueError("Only adjust non-key columns")
        if op == "after":
            from datetime import datetime, timedelta

            if kind not in ("DATE", "TIMESTAMP") or resolve(t, source) != kind:
                raise ValueError("Use two dates or timestamps")
            for row in data[t]:
                if row[source] is None:
                    continue
                stamp = datetime.fromisoformat(str(row[source])) + timedelta(days=1)
                row[field] = str(stamp if kind == "TIMESTAMP" else stamp.date())
            continue
        if op not in ("split", "cap", "copy"):
            raise ValueError("Unknown generation rule")
        edge = rule.get("via")
        rel = next((r for r in model[t]["refs"] if edge in r[0]), None)
        if not rel:
            raise ValueError("Choose a foreign-key column as via")
        local, parent, remote = rel
        if resolve(parent, source) != kind:
            raise ValueError("Rule source and target types must agree")
        for p in data[parent]:
            children = [
                r
                for r in data[t]
                if all(
                    r[k] is not None and r[k] == p[v]
                    for k, v in zip(local, remote, strict=True)
                )
            ]
            if not children or p[source] is None:
                continue
            if op == "copy":
                for row in children:
                    row[field] = p[source]
                continue
            if kind.split("(")[0] not in ("INT", "BIGINT", "INTEGER", "DECIMAL"):
                raise ValueError("Use numeric amounts")
            unit = Decimal(1).scaleb(
                -int(kind.split(",")[1][:-1]) if "," in kind else 0
            )
            total = Decimal(str(p[source]))
            part = (total // (len(children) * unit)) * unit
            for i, row in enumerate(children):
                if op == "split":
                    v = part if i else total - part * (len(children) - 1)
                else:
                    v = min(total, Decimal(str(row[field] or 0)))
                row[field] = format(v, "f")
    return data
