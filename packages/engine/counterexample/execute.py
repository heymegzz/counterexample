from decimal import Decimal
from threading import Timer

import duckdb

from .analysis import analyze
from .schema import schema


def printable(value):
    if value is None or type(value) in (bool, int, str, float):
        return value
    if isinstance(value, Decimal):
        return format(value, "f")
    return str(value)


class InvalidInput(ValueError):
    """The engine rejected the proposed data before either query ran."""


def execute(ddl: str, data: dict, queries: list[str], timeout: float = 2) -> list:
    model = schema(ddl)
    for query in queries:
        analyze(query)
    if set(data) != set(model) or sum(map(len, data.values())) > 192:
        raise ValueError("Fixture must match schema and contain at most 192 rows")
    with duckdb.connect(
        config={
            "enable_external_access": False,
            "threads": 1,
            "memory_limit": "96MB",
            "max_temp_directory_size": "0B",
            "allow_unsigned_extensions": False,
        }
    ) as db:
        db.execute("SET lock_configuration=true")
        timer = Timer(timeout, db.interrupt)
        timer.start()
        try:
            for spec in model.values():
                db.execute(spec["statement"])
            for table, t in model.items():
                names = list(t["columns"])
                for row in data[table]:
                    if set(row) != set(names):
                        raise ValueError(f"Column mismatch for {table}")
                    try:
                        db.execute(
                            f'INSERT INTO "{table}" VALUES ({",".join("?" for _ in names)})',
                            [row[k] for k in names],
                        )
                    except (
                        duckdb.ConstraintException,
                        duckdb.ConversionException,
                        duckdb.OutOfRangeException,
                    ) as exc:
                        raise InvalidInput(
                            f"Invalid fixture for {table}: {str(exc)[:160]}"
                        ) from exc
            outputs = []
            for query in queries:
                db.execute(
                    f"SELECT * FROM ({query.strip().removesuffix(';')}) AS result LIMIT 501"
                )
                rows = db.fetchall()
                if len(rows) > 500 or len(str(rows)) > 100000:
                    raise ValueError("Result exceeds 500 rows or 100 KB")
                outputs.append(
                    dict(
                        columns=[x[0] for x in db.description],
                        types=[str(x[1]) for x in db.description],
                        rows=rows,
                    )
                )
            return outputs
        except duckdb.InterruptException as exc:
            raise TimeoutError("Execution deadline exceeded") from exc
        finally:
            timer.cancel()
            timer.join()
