"""Read git blobs at two revisions. Never import code or configuration from the proposed tree."""

import argparse
import fnmatch
import hashlib
import re
import subprocess
from pathlib import Path

import yaml
from sqlglot import exp as e
from sqlglot import parse_one

from .analysis import analyze
from .artifacts import render, serialize
from .schema import schema
from .search import search


def git(repo, *args):
    result = subprocess.run(
        ["git", "--no-pager", *args],
        cwd=repo,
        capture_output=True,
        timeout=8,
        check=False,
    )
    if result.returncode:
        raise ValueError("Missing Git revision or unreadable object")
    return result.stdout


def commit(repo, ref):
    if not re.fullmatch(r"[a-zA-Z0-9][\w./~-]{0,120}", ref):
        raise ValueError("Use a plain commit or branch")
    return (
        git(repo, "rev-parse", "--verify", "--end-of-options", ref + "^{commit}")
        .decode()
        .strip()
    )


def read(repo, sha, path, limit=8000):
    if (
        not re.fullmatch(r"[a-zA-Z0-9_./ @+-]{1,240}", path)
        or ".." in path.split("/")
        or path.startswith("/")
    ):
        raise ValueError("Invalid repository-relative filename")
    spec = f"{sha}:{path}"
    if int(git(repo, "cat-file", "-s", spec)) > limit:
        raise ValueError("File exceeds review limit")
    return git(repo, "cat-file", "blob", spec).decode()


def paths(repo, base, head):
    raw = (
        git(
            repo,
            "diff",
            "--no-ext-diff",
            "--no-textconv",
            "--name-status",
            "-z",
            "--find-renames=45%",
            base,
            head,
        )
        .decode()
        .split("\0")
    )
    it = iter(raw[:-1])
    for item in it:
        old = next(it)
        new = next(it) if item[0] in "RC" else old
        if old.lower().endswith(".sql") or new.lower().endswith(".sql"):
            yield item[0], old, new


def configs(raw):
    doc = yaml.safe_load(raw)
    if not isinstance(doc, dict) or doc.get("version") != 1:
        raise ValueError("Expected review version 1")
    if set(doc) - {
        "version",
        "policy",
        "ignore",
        "queries",
        "defaults",
        "formats",
        "inconclusive",
    }:
        raise ValueError("Unknown review option")
    if doc.get("policy", "advisory") not in ("advisory", "strict") or doc.get(
        "inconclusive", "warn"
    ) not in ("warn", "fail"):
        raise ValueError("Invalid policy")
    if not isinstance(doc.get("queries"), dict) or not isinstance(
        doc.get("defaults", {}), dict
    ):
        raise ValueError("Supply query mappings")
    for key in ("ignore", "formats"):
        seq = doc.get(key, [])
        if (
            not isinstance(seq, list)
            or len(seq) > 64
            or any(type(v) is not str or len(v) > 250 for v in seq)
        ):
            raise ValueError("Invalid " + key)
    if set(doc.get("formats", [])) - {"json", "sql", "pytest"}:
        raise ValueError("Unknown review artifact")
    return doc


def validate(sql, declared):
    analyze(sql)
    tree = parse_one(sql, read="duckdb")
    if (
        not isinstance(tree, e.Select)
        or tree.args.get("with_")
        and tree.args["with_"].args.get("recursive")
    ):
        raise ValueError("Unsupported query")
    ctes = {c.alias.lower() for c in tree.find_all(e.CTE)}
    if any(
        t.name.lower() not in declared and t.name.lower() not in ctes
        for t in tree.find_all(e.Table)
    ):
        raise ValueError("Only explicit input tables are available")
    if tree.find(e.Cast) and any(
        c.args["to"].this.name
        not in {
            "DATE",
            "TIMESTAMP",
            "INT",
            "BIGINT",
            "TEXT",
            "VARCHAR",
            "DECIMAL",
            "DOUBLE",
            "BOOLEAN",
        }
        for c in tree.find_all(e.Cast)
    ):
        raise ValueError("Unsupported review cast")
    if len(list(tree.find_all(e.Join))) > 3:
        raise ValueError("Too many joins")


def review(cfg, ddl, a, b):
    opts = {
        k: cfg[k]
        for k in [
            "seed",
            "budget",
            "rows",
            "ordered",
            "tolerance",
            "profile",
            "domains",
            "rules",
        ]
        if k in cfg
    }
    for k, cap in (("seed", 4294967295), ("budget", 50), ("rows", 8)):
        v = opts.get(k, 1)
        if type(v) is not int or not int(k != "seed") <= v <= cap:
            raise ValueError("Invalid budget, seed or row count")
    if type(opts.get("ordered", False)) is not bool or cfg.get(
        "mode", "differential"
    ) not in ("differential", "ordered", "bag"):
        raise ValueError("Invalid comparison mode")
    if "mode" in cfg and cfg["mode"] != "differential":
        opts["ordered"] = cfg["mode"] == "ordered"
    if not re.fullmatch(r"\d{1,38}(\.\d{1,38})?", str(opts.get("tolerance", 0))):
        raise ValueError("Use a plain absolute tolerance")
    model = schema(ddl)
    validate(a, model)
    validate(b, model)
    job = dict(ddl=ddl, reference=a, candidate=b, **opts)
    report = search(**job, reduce_budget=32)
    if report["category"] in ("inconclusive", "incompatible"):
        return dict(status="inconclusive", reason=report["category"])
    if report["category"] == "match":
        return dict(
            status="pass", tested=report["tested"], diagnostics=report["diagnostics"]
        )
    output = report["outcome"]
    evidence = report["diagnosis"]
    return dict(
        status="difference",
        tested=report["tested"],
        category=report["category"],
        reference=output["left"]["rows"],
        candidate=output["right"]["rows"],
        before=report["initial"],
        after=report["final"],
        evidence=evidence,
        fixture={**job, "seed": report["seed"], "data": report["data"]},
        diagnostics=report["diagnostics"],
    )


def summarize(report):
    rows = [
        "## Counterexample · SQL review",
        "",
        "Behavioral difference detected. Review whether this change is intentional."
        if any(t["status"] == "difference" for t in report["entries"])
        else "Finite testing cannot establish equivalence.",
        "",
        "| File | Review | Input size | Details |",
        "| --- | --- | ---: | --- |",
    ]
    for t in report["entries"]:
        label = re.sub("[^a-zA-Z0-9. /-]", "?", t["path"])[:120]
        note = t.get("reason", str(t.get("tested", 0)) + " valid probes")
        if t["status"] == "difference":
            note = t["category"] + " · " + t.get("artifacts", ["report.json"])[0]
            left, right = t["reference"], t["candidate"]
            if len(left) == len(right) == 1 and len(left[0]) == len(right[0]) == 1:
                x, y = left[0][0], right[0][0]
                if all(type(n) in (int, float) for n in [x, y]):
                    note += f" · {x} → {y}"
                    if x:
                        note += f" ({(y - x) / abs(x):+.1%})"
            if any(len(e["related"]) > 1 for e in t["evidence"]["relationships"]):
                note += " · multiple children per parent. Check fanout."
        if t.get("intent"):
            note += " (declared change, review required)"
        rows.append(
            f"| `{label}` | {t['status']} | "
            + (f"{t['before']} → {t['after']}" if "before" in t else "—")
            + f" | {note} |"
        )
    rows += [
        "",
        "Checks use the base revision’s schema and policy. Only synthetic records are evaluated. SQL text and literal outputs are kept in the restricted run artifact.",
        "",
        "Download **sql-review** from this run. Use the matching file listed in report.json and run `counterexample replay FILE.json`. A discrepancy exits 1. An inconclusive case needs manual review.",
    ]
    return "\n".join(rows) + "\n"


def run(repo, base, head, output, config=".counterexample.yml"):
    base, head = commit(repo, base), commit(repo, head)
    opts = configs(read(repo, base, config, 20000))
    entries = []
    out = Path(output)
    out.mkdir(parents=True, exist_ok=True)
    for n, (kind, old, new) in enumerate(paths(repo, base, head)):
        item = dict(change=kind, path=new, previous=old, status="inconclusive")
        entries.append(item)
        if n >= 30:
            item["reason"] = "Review limit reached"
            break
        if any(fnmatch.fnmatchcase(new, g) for g in opts.get("ignore", [])):
            item.update(status="ignored", reason="Base ignore rule")
            continue
        if kind in "AD" or not (old.endswith(".sql") and new.endswith(".sql")):
            item["reason"] = "One side unavailable"
            continue
        mapping = opts["queries"].get(old) or opts["queries"].get(new)
        if not mapping or not isinstance(mapping, dict) or "schema" not in mapping:
            item["reason"] = "Missing schema mapping"
            continue
        cfg = {**opts.get("defaults", {}), **mapping}
        item["intent"] = cfg.get("intentional") is True
        try:
            ddl = read(repo, base, cfg["schema"], 12000)
            a = read(repo, base, old)
            b = read(repo, head, new)
            calculated = review(cfg, ddl, a, b)
            item.update(calculated)
            if "fixture" in item:
                fixture = item.pop("fixture")
                slug = hashlib.sha256(new.encode()).hexdigest()[:16]
                files = []
                for fmt in dict.fromkeys(["json", *opts.get("formats", [])]):
                    name = (
                        slug
                        + {"json": ".json", "sql": ".sql", "pytest": "_test.py"}[fmt]
                    )
                    body = render(fixture, fmt)
                    (out / name).write_text(body, encoding="utf8")
                    files.append(name)
                item.update(artifacts=files, sqlChanges=dict(before=a, after=b))
        except Exception as exc:
            item.clear()
            item.update(
                change=kind,
                path=new,
                status="inconclusive",
                reason="Unsupported SQL, schema or evaluation failure · "
                + type(exc).__name__,
            )
    code = (
        2
        if opts.get("inconclusive") == "fail"
        and any(x["status"] == "inconclusive" for x in entries)
        else 1
        if opts.get("policy") == "strict"
        and any(x["status"] == "difference" and not x.get("intent") for x in entries)
        else 0
    )
    report = dict(version=2, base=base, head=head, exit=code, entries=entries)
    (out / "report.json").write_text(serialize(report))
    (out / "summary.md").write_text(summarize(report))
    return code


def main(argv=None):
    p = argparse.ArgumentParser(
        description="Review SQL blobs without checking out branch code"
    )
    p.add_argument("--repo", default=".")
    p.add_argument("--base", required=True)
    p.add_argument("--head", required=True)
    p.add_argument("--output", default="sql-review")
    p.add_argument("--config", default=".counterexample.yml")
    args = p.parse_args(argv)
    try:
        return run(**vars(args))
    except Exception as exc:
        print("Review inconclusive ·", type(exc).__name__)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
