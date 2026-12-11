"""add personal recipe visibility

Revision ID: 20261210_household_shared
Revises: 8d2183941656
Create Date: 2026-12-10

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20261210_household_shared"
down_revision: Union[str, Sequence[str], None] = "8d2183941656"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "recipes",
        sa.Column(
            "is_personal",
            sa.Boolean(),
            server_default=sa.text("false"),
            nullable=False,
        ),
    )
    op.add_column(
        "recipes",
        sa.Column(
            "is_household_shared",
            sa.Boolean(),
            server_default=sa.text("false"),
            nullable=False,
        ),
    )


def downgrade() -> None:
    op.drop_column("recipes", "is_household_shared")
    op.drop_column("recipes", "is_personal")
