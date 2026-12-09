"""create household shopping lists

Revision ID: 5c81ac7f2e10
Revises: 13f7d1ced590
Create Date: 2026-12-06
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "5c81ac7f2e10"
down_revision: Union[str, Sequence[str], None] = "13f7d1ced590"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "shopping_lists",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("household_id", sa.Integer(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["household_id"], ["households.id"], ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("household_id", name="uq_shopping_lists_household"),
    )
    op.create_index(
        op.f("ix_shopping_lists_household_id"),
        "shopping_lists",
        ["household_id"],
        unique=False,
    )
    op.create_table(
        "shopping_list_entries",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("shopping_list_id", sa.Integer(), nullable=False),
        sa.Column("item_id", sa.Integer(), nullable=False),
        sa.Column("quantity", sa.Float(), nullable=True),
        sa.Column("unit", sa.String(length=20), nullable=True),
        sa.Column(
            "is_bought",
            sa.Boolean(),
            server_default=sa.text("false"),
            nullable=False,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["item_id"], ["items.id"], ondelete="RESTRICT"
        ),
        sa.ForeignKeyConstraint(
            ["shopping_list_id"], ["shopping_lists.id"], ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "shopping_list_id",
            "item_id",
            name="uq_shopping_list_entries_list_item",
        ),
    )
    op.create_index(
        op.f("ix_shopping_list_entries_item_id"),
        "shopping_list_entries",
        ["item_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_shopping_list_entries_shopping_list_id"),
        "shopping_list_entries",
        ["shopping_list_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index(
        op.f("ix_shopping_list_entries_shopping_list_id"),
        table_name="shopping_list_entries",
    )
    op.drop_index(
        op.f("ix_shopping_list_entries_item_id"),
        table_name="shopping_list_entries",
    )
    op.drop_table("shopping_list_entries")
    op.drop_index(
        op.f("ix_shopping_lists_household_id"), table_name="shopping_lists"
    )
    op.drop_table("shopping_lists")
