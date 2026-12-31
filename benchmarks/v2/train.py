"""Fit the optional CLI scheduler after the grouped comparison, export numbers only."""

import json

from counterexample.priority import score
from sklearn.ensemble import RandomForestClassifier
from threadpoolctl import threadpool_limits

from benchmarks.v2.report import FEATURES, read


def fit():
    records = read()
    x = [r["shape"] + v[0] for r in records for v in r["trials"]]
    y = [v[1] for r in records for v in r["trials"]]
    model = RandomForestClassifier(
        n_estimators=48, max_depth=8, n_jobs=1, random_state=42
    ).fit(x, y)
    trees = []
    for estimator in model.estimators_:
        tree = estimator.tree_
        trees.append(
            [
                [
                    int(tree.feature[i]),
                    float(tree.threshold[i]),
                    int(tree.children_left[i]),
                    int(tree.children_right[i]),
                    float(tree.value[i, 0, 1]),
                ]
                for i in range(tree.node_count)
            ]
        )
    expected = model.predict_proba(x)[:, 1]
    worst = max(abs(score(trees, row) - v) for row, v in zip(x, expected, strict=True))
    assert worst < 1e-12
    print(len(x), worst)
    from pathlib import Path

    import counterexample.priority as rank

    Path(rank.__file__).with_name("forest.json").write_text(
        json.dumps(
            dict(features=FEATURES, trees=trees, trainingProposals=len(x)),
            separators=(",", ":"),
        )
        + "\n"
    )


if __name__ == "__main__":
    with threadpool_limits(1):
        fit()
