import json
from pathlib import Path

from sqlalchemy import delete, insert

from .db import catalog, engine

ROOT = Path(__file__).resolve().parents[2]


def entries():
    cases = json.loads((ROOT / "examples/cases.json").read_text())
    report = json.loads((ROOT / "benchmarks/results.json").read_text())
    for c in cases:
        yield dict(kind="examples", slug=c["id"], payload=c, version="0.1.0")
    yield dict(kind="benchmarks", slug="bench-v1", payload=report, version="0.1.0")


def seed():
    with engine.begin() as conn:
        for item in entries():
            conn.execute(
                delete(catalog).where(
                    catalog.c.kind == item["kind"], catalog.c.slug == item["slug"]
                )
            )
            conn.execute(insert(catalog).values(**item))


if __name__ == "__main__":
    seed()
