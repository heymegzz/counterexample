import os
import subprocess

from fastapi.testclient import TestClient
from sqlalchemy import inspect

from apps.api import db, main, seed


def test_read_api(tmp_path, monkeypatch):
    url = f"sqlite:///{tmp_path}/catalog.db"
    env = {**os.environ, "DATABASE_URL": url}

    def migrate(*args):
        subprocess.run(["alembic", *args], check=True, env=env)

    migrate("upgrade", "head")
    engine = db.connect(url)
    for module in (main, seed):
        monkeypatch.setattr(module, "engine", engine)
    client = TestClient(main.api)
    assert client.get("/health").status_code == 200
    assert client.get("/ready").status_code == 503
    seed.seed()
    seed.seed()
    assert client.get("/ready").json()["revision"] == "catalog_01"
    assert len(client.get("/api/v1/examples").json()) == 15
    assert len(client.get("/api/v1/examples?limit=4&offset=12").json()) == 3
    assert client.get("/api/v1/examples?limit=100").status_code == 422
    assert (
        client.get("/api/v1/examples/fanout").json()["data"]["orders"][0]["amount"]
        == 100
    )
    assert client.get("/api/v1/examples/no").status_code == 404
    assert client.get("/api/v1/benchmarks/bench-v1").json()["detected"] > 0
    assert client.post("/api/v1/examples").status_code == 405
    assert (
        "access-control-allow-origin"
        not in client.get(
            "/health", headers={"Origin": "https://other.invalid"}
        ).headers
    )
    migrate("downgrade", "base")
    assert not inspect(engine).has_table("catalog")
    engine.dispose()


def test_quota():
    assert all(main.admitted("local", 1) for _ in range(90))
    assert not main.admitted("local", 30)
    assert main.admitted("local", 61)
