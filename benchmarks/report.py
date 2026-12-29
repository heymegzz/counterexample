import json, platform, random, sys
from importlib.metadata import version
from pathlib import Path
from statistics import mean,median,quantiles
from time import perf_counter
from sklearn.linear_model import LogisticRegression
from sklearn.ensemble import RandomForestClassifier,GradientBoostingClassifier

records=json.loads(Path("benchmarks/runs.json").read_text())
faults=[r for r in records if not r["control"]]
found=[r for r in faults if "tests" in r]
controls=[r for r in records if r["control"]]
times=[r["ms"] for r in found]
summary=dict(machine=platform.platform(),python=sys.version.split()[0],versions={d:version(d) for d in ["duckdb","sqlglot","scikit-learn"]},
    mutations=len(faults)//2,controls=len(controls)//2,seeds=[42,97],budget=12,
    detected=len(found),runs=len(faults),falsePositives=sum("tests" in r for r in controls),
    medianMs=median(times),p95Ms=quantiles(times,n=100,method="inclusive")[94],
    meanCases=mean(r["tests"] for r in found),reduction=mean(r["reduction"] for r in found),
    byFamily={f:[sum("tests" in r for r in faults if r["family"]==f),sum(r["family"]==f for r in faults)] for f in sorted({r["family"] for r in faults})},
    repeatable=sum(("tests" in a)==("tests" in b) for a,b in zip(records[::2],records[1::2])))

def evaluate(name,rank,subset):
    depths=[]
    costs=[]
    inference=0.
    for r in subset:
        start=perf_counter()
        trials=rank(r["trials"])
        inference+=(perf_counter()-start)*1000
        cost=0.
        for i,t in enumerate(trials,1):
            cost+=t["ms"]
            if t["detected"]:
                depths.append(i)
                costs.append(cost)
                break
    return dict(name=name,runs=len(subset),found=len(depths),mean=mean(depths) if depths else None,
                medianMs=median(costs) if costs else None,inferenceMs=inference/len(subset))
