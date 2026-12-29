from time import perf_counter


def minimize(data, evaluate, budget=64):
    start = perf_counter()
    category = evaluate(data)
    if category in ("match", "inconclusive", "incompatible"):
        raise ValueError("Provide a reproducible difference")
    current = data
    timeline = [data]
    iterations = 0
    granularity = 2
    while iterations < budget:
        ids = [(t, i) for t in current for i in range(len(current[t]))]
        if not ids:
            break
        width = (len(ids) + granularity - 1) // granularity
        for start_at in range(0, len(ids), width):
            removed = set(ids[start_at : start_at + width])
            proposal = {
                t: [row for i, row in enumerate(rows) if (t, i) not in removed]
                for t, rows in current.items()
            }
            iterations += 1
            if evaluate(proposal) == category:
                current = proposal
                timeline.append(current)
                granularity = max(2, granularity - 1)
                break
            if iterations >= budget:
                break
        else:
            if granularity >= len(ids):
                break
            granularity = min(len(ids), granularity * 2)
            continue
        if current is not proposal:
            break
    initial = sum(map(len, data.values()))
    final = sum(map(len, current.values()))
    return dict(
        data=current,
        category=category,
        timeline=timeline,
        iterations=iterations,
        initial=initial,
        final=final,
        reduction=1 - final / max(initial, 1) if initial else 0,
        ms=(perf_counter() - start) * 1000,
    )
