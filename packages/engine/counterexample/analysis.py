import re

from sqlglot import exp as e
from sqlglot import parse

SAFE = set(
    "count sum max min avg coalesce nullif lower upper round abs length rank dense_rank row_number cast if exists".split()
)


def analyze(sql: str) -> dict:
    if len(sql) > 8000:
        raise ValueError("Query exceeds 8000 characters")
    statements = parse(sql, read="duckdb")
    if len(statements) != 1 or not isinstance(statements[0], e.Select):
        raise ValueError("Expected one SELECT or non-recursive WITH")
    root = statements[0]
    nodes = list(root.walk())
    if len(nodes) > 400 or re.search(r"[$;]|/\*|--|::", sql.rstrip().removesuffix(";")):
        raise ValueError("Unsupported syntax or complexity")
    for n in nodes:
        if (
            isinstance(
                n,
                (
                    e.Into,
                    e.Command,
                    e.SetOperation,
                    e.TableSample,
                    e.Limit,
                    e.Offset,
                    e.Pivot,
                    e.Unnest,
                    e.Lock,
                ),
            )
            or isinstance(n, e.With)
            and n.args.get("recursive")
        ):
            raise ValueError(f"Unsupported or ambiguous {n.key}")
        if isinstance(n, e.Table) and (
            not isinstance(n.this, e.Identifier) or n.db or n.catalog
        ):
            raise ValueError("Local table identifiers only")
        if (
            isinstance(n, e.Func)
            and not isinstance(n, (e.Binary, e.Case))
            and n.sql_name().lower() not in SAFE
        ):
            raise ValueError(f"Unsupported function {n.sql_name()}")

    def parts(cls):
        return [x.sql(dialect="duckdb") for x in root.find_all(cls)]

    return dict(
        tables=parts(e.Table),
        aliases=parts(e.TableAlias),
        selected=[x.sql() for x in root.selects],
        joins=parts(e.Join),
        where=parts(e.Where),
        group=parts(e.Group),
        having=parts(e.Having),
        aggregates=parts(e.AggFunc),
        distinct=parts(e.Distinct),
        order=parts(e.Order),
        literals=[x.this for x in root.find_all(e.Literal)],
        columns=parts(e.Column),
        comparisons=parts(e.Predicate),
        ctes=parts(e.CTE),
        subqueries=parts(e.Subquery),
    )
