from copy import deepcopy
from time import perf_counter

from .diagnose import certificate


def cascade(model, data):
    for table, t in model.items():
        for local, parent, remote in t["refs"]:
            parents = {tuple(str(p[k]) for k in remote) for p in data[parent]}
            data[table] = [
                r
                for r in data[table]
                if any(r[k] is None for k in local)
                or tuple(str(r[k]) for k in local) in parents
            ]
    return data


def minimize(data, evaluate, budget=64, *, model=None, simplify=False, seconds=6):
    start = perf_counter()
    category = evaluate(data)
    if category in ("match", "inconclusive", "incompatible", "invalid"):
        raise ValueError("Provide a reproducible difference")
    current = data
    history = [data]
    granularity = 2
    iterations = 0
    checks: list = []
    cache = {repr(data)}

    def ready():
        return (
            iterations < budget
            and len(checks) < budget * 3
            and perf_counter() - start < seconds
        )

    def try_case(next_data, label):
        nonlocal iterations, current
        key = repr(next_data)
        if key in cache:
            checks.append(dict(action=label, reason="duplicate"))
            return False
        cache.add(key)
        iterations += 1
        kind = evaluate(next_data)
        checks.append(
            dict(
                action=label, reason="kept" if kind == category else "rejected: " + kind
            )
        )
        if kind != category:
            return False
        current = next_data
        history.append(current)
        return True

    full_scan = False
    while ready():
        ids = [(t, i) for t, rs in current.items() for i in range(len(rs))]
        if not ids:
            full_scan = True
            break
        width = (len(ids) + granularity - 1) // granularity
        accepted = False
        for index in range(0, len(ids), width):
            if not ready():
                break
            removed = set(ids[index : index + width])
            proposal = {
                t: [row for j, row in enumerate(rows) if (t, j) not in removed]
                for t, rows in current.items()
            }
            if model:
                cascade(model, proposal)
            if try_case(proposal, "delete " + str(ids[index : index + width][:6])):
                granularity = max(2, granularity - 1)
                accepted = True
                break
        if not accepted:
            if granularity >= len(ids):
                full_scan = ready()
                break
            granularity = min(len(ids), granularity * 2)

    if simplify:
        for table, rows in current.items():
            for i, row in enumerate(rows):
                for field, value in row.items():
                    if not ready():
                        break
                    if value in (None, 0, "0", "", False):
                        continue
                    copy = deepcopy(current)
                    copy[table][i][field] = (
                        ""
                        if type(value) is str
                        and model
                        and model[table]["columns"][field]["type"] == "VARCHAR"
                        else 0
                    )
                    if try_case(copy, f"simplify {table} #{i + 1}.{field}"):
                        full_scan = False

    initial = sum(map(len, data.values()))
    final = sum(map(len, current.values()))
    return dict(
        data=current,
        category=category,
        timeline=history,
        iterations=iterations,
        initial=initial,
        final=final,
        reduction=1 - final / initial if initial else 0,
        ms=(perf_counter() - start) * 1000,
        probes=checks,
        bounded=not ready(),
        deletionChecked=full_scan,
    )


def reduce_case(case, budget=64, simplify=False):
    from .artifacts import replay
    from .diagnose import evidence
    from .execute import InvalidInput
    from .schema import schema

    model = schema(case["ddl"])
    baseline = replay(case)
    contract, _ = certificate(case["data"], model, baseline)

    def check(data):
        try:
            result = replay({**case, "data": data})
        except InvalidInput:
            return "invalid"
        key, _ = certificate(data, model, result)
        if result["category"] == baseline["category"] and key != contract:
            return "changed evidence"
        return result["category"]

    result = minimize(case["data"], check, budget, model=model, simplify=simplify)
    actual = {**case, "data": result["data"]}
    output = replay(actual)
    return {**result, "diagnosis": evidence(model, actual, output), "outcome": output}
