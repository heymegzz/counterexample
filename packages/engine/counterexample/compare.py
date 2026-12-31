from collections import Counter
from decimal import Decimal

from .precision import precise


@precise
def compatible(a, b, tolerance):
    if (
        isinstance(a, (int, float, Decimal))
        and not isinstance(a, bool)
        and isinstance(b, (int, float, Decimal))
        and not isinstance(b, bool)
    ):
        return abs(Decimal(str(a)) - Decimal(str(b))) <= tolerance
    return type(a) is type(b) and a == b


def diff(left, right, ordered=False, tolerance=0):
    eps = Decimal(str(tolerance))
    if eps < 0 or not eps.is_finite():
        raise ValueError("Expected finite nonnegative tolerance")
    if ordered:
        unmatched = [
            i
            for i in range(min(len(left), len(right)))
            if not all(
                compatible(a, b, eps) for a, b in zip(left[i], right[i], strict=True)
            )
        ]
        missing = [left[i] for i in unmatched] + left[len(right) :]
        extra = [right[i] for i in unmatched] + right[len(left) :]
    elif not eps:
        a, b = Counter(map(tuple, left)), Counter(map(tuple, right))
        missing = list((a - b).elements())
        extra = list((b - a).elements())
    else:
        # Augmenting paths avoid the greedy trap when tolerance balls overlap.
        matches: dict[int, int] = {}

        def pair(i, seen):
            for j, row in enumerate(right):
                if j in seen or not all(
                    compatible(x, y, eps) for x, y in zip(left[i], row, strict=True)
                ):
                    continue
                seen.add(j)
                if j not in matches or pair(matches[j], seen):
                    matches[j] = i
                    return True
            return False

        missing = [r for i, r in enumerate(left) if not pair(i, set())]
        extra = [r for j, r in enumerate(right) if j not in matches]
    return dict(
        missing=missing,
        extra=extra,
        category="changed"
        if missing and extra
        else "missing"
        if missing
        else "extra"
        if extra
        else "match",
    )
