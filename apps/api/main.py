import json
import logging
import os
import time
from collections import deque
from threading import Lock

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import select, text
from sqlalchemy.exc import SQLAlchemyError

from .db import catalog, engine

api = FastAPI(title="Counterexample Catalog", version="0.1.0")
api.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv(
        "WEB_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
    ).split(","),
    allow_methods=["GET"],
)
log = logging.getLogger("uvicorn.error")
requests: dict[str, deque] = {}
lock = Lock()


def admitted(key, now):
    with lock:
        if key not in requests and len(requests) >= 2048:
            for k in list(requests):
                if requests[k][-1] <= now - 60:
                    del requests[k]
            if len(requests) >= 2048:
                return False
        timestamps = requests.setdefault(key, deque())
        while timestamps and timestamps[0] <= now - 60:
            timestamps.popleft()
        if len(timestamps) >= 90:
            return False
        timestamps.append(now)
        return True


@api.middleware("http")
async def guard(request: Request, call_next):
    import asyncio

    start = time.monotonic()
    if request.url.path not in ("/health", "/ready") and not admitted(
        request.client.host if request.client else "unknown", start
    ):
        return JSONResponse({"detail": "Slow down"}, 429, headers={"Retry-After": "60"})
    try:
        async with asyncio.timeout(12):
            response = await call_next(request)
    except (TimeoutError, SQLAlchemyError):
        return JSONResponse({"detail": "Catalog unavailable"}, 503)
    except Exception:
        return JSONResponse({"detail": "Internal error"}, 500)
    log.info(
        json.dumps(
            dict(
                route=getattr(request.scope.get("route"), "path", "other"),
                status=response.status_code,
                ms=round(1000 * (time.monotonic() - start)),
            )
        )
    )
    response.headers["X-Content-Type-Options"] = "nosniff"
    return response


@api.get("/health")
def health():
    return {"status": "ok"}


@api.get("/ready")
def ready():
    with engine.connect() as conn:
        revision = conn.execute(
            text("SELECT version_num FROM alembic_version")
        ).scalar()
        if (
            revision != "catalog_01"
            or conn.execute(select(catalog.c.slug).limit(1)).first() is None
        ):
            raise HTTPException(503, "Catalog not ready")
        return dict(status="ready", revision=revision, storage=engine.dialect.name)


@api.get("/api/v1/version")
def version():
    return {"version": api.version, "scope": "metadata"}


def catalog_route(kind: str):
    base = "/api/v1/" + kind

    @api.get(base, name="list_" + kind)
    def listing(
        limit: int = Query(15, ge=1, le=50), offset: int = Query(0, ge=0, le=10000)
    ):
        with engine.connect() as conn:
            return (
                conn.execute(
                    select(catalog.c.payload)
                    .where(catalog.c.kind == kind)
                    .order_by(catalog.c.slug)
                    .offset(offset)
                    .limit(limit)
                )
                .scalars()
                .all()
            )

    @api.get(base + "/{slug}", name="get_" + kind)
    def detail(slug: str):
        import re

        if not re.fullmatch("[a-z0-9-]{1,80}", slug):
            raise HTTPException(422, "Invalid catalog identifier")
        with engine.connect() as conn:
            result = conn.execute(
                select(catalog.c.payload).where(
                    catalog.c.kind == kind, catalog.c.slug == slug
                )
            ).scalar()
            if result is None:
                raise HTTPException(404, "Entry not found")
            return result


for category in ("examples", "benchmarks"):
    catalog_route(category)
