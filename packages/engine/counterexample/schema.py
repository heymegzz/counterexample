import re

from sqlglot import exp as e
from sqlglot import parse

KIND = r"INTEGER|INT|BIGINT|BOOLEAN|DATE|TIMESTAMP|VARCHAR|DECIMAL\(\d+, ?\d+\)"
VALUE = r"-?\d+(?:\.\d+)?|'[^']*'|TRUE|FALSE|NULL"


def identifier(name):
    if not re.fullmatch("[a-zA-Z_][a-zA-Z_0-9]*", name):
        raise ValueError(f"Invalid identifier {name}")
    return name.lower()


def schema(sql: str) -> dict:
    if not 1 <= len(sql) <= 12000:
        raise ValueError("Provide up to 12 KB of CREATE TABLE declarations")
    tables: dict = {}
    for stmt in parse(sql, read="duckdb"):
        if (
            not isinstance(stmt, e.Create)
            or stmt.kind != "TABLE"
            or not isinstance(stmt.this, e.Schema)
            or stmt.expression
            or stmt.this.this.db
            or stmt.this.this.catalog
            or any(
                stmt.args.get(k)
                for k in (
                    "properties",
                    "replace",
                    "exists",
                    "clone",
                    "indexes",
                    "concurrently",
                )
            )
        ):
            raise ValueError("Expected CREATE TABLE with explicit columns")
        name = identifier(stmt.this.this.name)
        if name in tables or len(tables) >= 8:
            raise ValueError("Duplicate table or more than eight tables")
        columns: dict = {}
        keys = []
        refs = []
        for item in stmt.this.expressions:
            if isinstance(item, e.ColumnDef):
                col = identifier(item.name)
                kind = (
                    item.args["kind"].sql(dialect="duckdb").replace("TEXT", "VARCHAR")
                )
                if col in columns or not re.fullmatch(KIND, kind) or len(columns) >= 24:
                    raise ValueError(f"Unsupported or duplicate column {col} {kind}")
                spec = {"type": kind, "nullable": True, "checks": []}
                columns[col] = spec
                constraints = [(c.args["kind"], [col]) for c in item.constraints]
            else:
                constraints = [(item, [identifier(x.name) for x in item.expressions])]
            for c, names in constraints:
                if isinstance(c, e.PrimaryKeyColumnConstraint | e.PrimaryKey):
                    keys.append(names)
                    for k in names:
                        if k not in columns:
                            raise ValueError(f"Unknown primary key {k}")
                        columns[k]["nullable"] = False
                elif isinstance(c, e.NotNullColumnConstraint):
                    spec["nullable"] = False
                elif isinstance(c, e.UniqueColumnConstraint):
                    keys.append(
                        names or [identifier(x.name) for x in c.this.expressions]
                    )
                elif isinstance(c, e.Reference | e.ForeignKey):
                    target = (
                        c if isinstance(c, e.Reference) else c.args["reference"]
                    ).this
                    refs.append(
                        (
                            names,
                            identifier(target.this.name),
                            [identifier(x.name) for x in target.expressions],
                        )
                    )
                elif isinstance(c, e.DefaultColumnConstraint) and re.fullmatch(
                    VALUE, c.this.sql(), re.I
                ):
                    spec["default"] = c.this.sql()
                elif (
                    isinstance(c, e.CheckColumnConstraint)
                    and isinstance(c.this, (e.GT, e.GTE, e.LT, e.LTE, e.EQ, e.NEQ))
                    and isinstance(c.this.this, e.Column)
                    and re.fullmatch(VALUE, c.this.expression.sql(), re.I)
                ):
                    if identifier(c.this.this.name) not in columns:
                        raise ValueError("Unknown column in CHECK")
                    columns[identifier(c.this.this.name)]["checks"].append(c.this.sql())
                else:
                    raise ValueError(f"Unsupported constraint {c}")
        if not columns or any(k not in columns for key in keys for k in key):
            raise ValueError("Empty schema or unknown key column")
        tables[name] = dict(
            columns=columns,
            keys=keys,
            refs=refs,
            statement=stmt.sql(dialect="duckdb", comments=False),
        )
    return order(tables)


def order(tables: dict) -> dict:
    result: dict = {}
    while len(result) < len(tables):
        for name, t in tables.items():
            if name in result:
                continue
            for local, parent, remote in t["refs"]:
                if (
                    parent not in tables
                    or remote not in tables[parent]["keys"]
                    or len(local) != len(remote)
                ):
                    raise ValueError(f"Missing parent or key for {name} → {parent}")
                for a, b in zip(local, remote):
                    if (
                        a not in t["columns"]
                        or t["columns"][a]["type"]
                        != tables[parent]["columns"][b]["type"]
                    ):
                        raise ValueError(f"Incompatible foreign key {name}.{a}")
            if all(parent in result for _, parent, _ in t["refs"]):
                result[name] = t
                break
        else:
            raise ValueError("Cyclic foreign keys are unsupported")
    return result
