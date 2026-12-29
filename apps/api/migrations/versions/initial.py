import sqlalchemy as sa
from alembic import op

revision = "catalog_01"
down_revision = None


def upgrade():
    op.create_table(
        "catalog",
        sa.Column("kind", sa.String(16), primary_key=True),
        sa.Column("slug", sa.String(80), primary_key=True),
        sa.Column("version", sa.String(24), nullable=False),
        sa.Column("payload", sa.JSON(), nullable=False),
    )


def downgrade():
    op.drop_table("catalog")
