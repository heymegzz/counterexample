import argparse
import sys
from pathlib import Path

import duckdb
from sqlglot.errors import SqlglotError

from .artifacts import read_fixture, render, replay, serialize
from .execute import InvalidInput
from .generate import generate
from .plan import bindings
from .reduce import reduce_case
from .schema import schema
from .search import compare, search


def file(path):
    return Path(path).read_text(encoding="utf-8")


def perform(args):
    if args.action == "benchmark":
        records = read_fixture(file(args.input))
        outcomes = {}
        for record in records[: args.budget]:
            result = replay(dict(record, data=record["witness"]))
            outcomes[record["id"]] = result["category"] == record["category"]
        if not outcomes:
            raise ValueError("Empty witness catalog")
        return dict(
            category="match" if all(outcomes.values()) else "changed", cases=outcomes
        )
    case = read_fixture(file(args.input)) if args.input else {}
    for k in ("ddl", "reference", "candidate"):
        if getattr(args, k):
            case[k] = file(getattr(args, k))
    sampling = dict(
        profile=args.profile or case.get("profile", "edge"),
        domains=case.get("domains"),
        rules=case.get("rules"),
    )
    if args.tolerance is None:
        args.tolerance = str(case.get("tolerance") or 0)
    if args.action == "export":
        if not args.output:
            raise ValueError("Choose an output file with -o")
        Path(args.output).write_text(render(case, args.format), encoding="utf-8")
        return dict(category="match", written=args.output)
    if args.action == "replay":
        return replay(case)
    ddl = case["ddl"]
    a, b = case.get("reference", "SELECT 1"), case.get("candidate", "SELECT 1")
    if args.action == "generate":
        model = schema(ddl)
        hints = bindings(model, a, b)
        for i in range(args.offset, args.offset + args.budget):
            data = generate(model, hints, args.seed, i, args.rows, **sampling)
            try:
                compare(ddl, data, a, b)
                return dict(
                    **{**case, "data": data, "seed": args.seed, "case": i},
                    category="generated",
                )
            except InvalidInput:
                continue
        raise ValueError("No valid fixtures")
    if args.action == "minimize":
        result = reduce_case(case, args.budget, args.simplify)
        return {**case, **result}
    return dict(
        ddl=ddl,
        reference=case["reference"],
        candidate=case["candidate"],
        ordered=args.ordered or case.get("ordered", False),
        tolerance=args.tolerance,
        **search(
            ddl,
            a,
            b,
            args.seed,
            args.budget,
            args.rows,
            args.ordered or case.get("ordered", False),
            args.tolerance,
            **sampling,
            simplify=args.simplify,
            priority=args.priority or case.get("priority", "deterministic"),
        ),
    )


def main():
    if sys.argv[1:2] == ["review"]:
        from .review import main as check_changes

        return check_changes(sys.argv[2:])
    parser = argparse.ArgumentParser(
        description="Search trusted local files. Use counterexample review --help for Git checks."
    )
    parser.add_argument(
        "action", choices="compare generate minimize benchmark export replay".split()
    )
    parser.add_argument(
        "input", nargs="?", help="Case JSON, or witness list for benchmark"
    )
    parser.add_argument("--schema", dest="ddl")
    parser.add_argument("--reference")
    parser.add_argument("--candidate")
    for name, default in dict(seed=42, budget=16, rows=4, offset=0).items():
        parser.add_argument("--" + name, type=int, default=default)
    parser.add_argument("--priority", choices=["deterministic", "forest"], default=None)
    parser.add_argument("--profile", choices=["realistic", "edge"], default=None)
    parser.add_argument("--simplify", action="store_true")
    parser.add_argument("--ordered", action="store_true")
    parser.add_argument("--tolerance", default=None)
    parser.add_argument("--format", choices=["json", "sql", "pytest"], default="json")
    parser.add_argument("--json", action="store_true")
    parser.add_argument("-o", "--output")
    args = parser.parse_args()
    try:
        if not 1 <= args.budget <= 100 or args.offset < 0:
            raise ValueError("Use budget 1–100 and a nonnegative offset")
        result = perform(args)
        if args.output and args.action != "export":
            Path(args.output).write_text(serialize(result), encoding="utf-8")
        if args.json:
            print(serialize(result))
        else:
            print(result.get("message", result["category"]))
            if "data" in result:
                print(serialize(result["data"]))
            if "left" in result:
                print(
                    "Reference",
                    serialize(result["left"]["rows"]),
                    "Candidate",
                    serialize(result["right"]["rows"]),
                )
        if result["category"] in ("incompatible", "inconclusive"):
            return 2
        return int(result["category"] not in ("match", "generated"))
    except (
        ValueError,
        TypeError,
        OSError,
        KeyError,
        duckdb.Error,
        SqlglotError,
        TimeoutError,
        IndexError,
    ) as e:
        print(serialize(dict(error=str(e)[:600])), file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
