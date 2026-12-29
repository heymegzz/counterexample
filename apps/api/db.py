import os

import certifi
from sqlalchemy import JSON, Column, MetaData, String, Table, create_engine
from sqlalchemy.engine import make_url


def connect(url):
    parsed = make_url(url)
    if parsed.get_backend_name() == "postgresql":
        parsed = parsed.set(drivername="postgresql+psycopg").update_query_dict(
            {
                "sslmode": "verify-full",
                "sslrootcert": certifi.where(),
                "connect_timeout": "5",
            }
        )
        return create_engine(
            parsed,
            pool_pre_ping=True,
            pool_size=2,
            max_overflow=1,
            pool_timeout=3,
            pool_recycle=240,
            connect_args={"prepare_threshold": None},
            hide_parameters=True,
        )
    if parsed.get_backend_name() == "sqlite" and not os.getenv("RENDER"):
        return create_engine(parsed, hide_parameters=True)
    raise ValueError("Expected a PostgreSQL URL")


engine = connect(os.getenv("DATABASE_URL", "sqlite:///counterexample.db"))
metadata = MetaData()
catalog = Table(
    "catalog",
    metadata,
    Column("kind", String(16), primary_key=True),
    Column("slug", String(80), primary_key=True),
    Column("version", String(24), nullable=False),
    Column("payload", JSON, nullable=False),
)
