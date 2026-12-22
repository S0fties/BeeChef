"""create post notifications

Revision ID: 3e8a5d17c902
Revises: 7c4e1d92ab35
Create Date: 2026-12-22 21:30:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "3e8a5d17c902"
down_revision: Union[str, Sequence[str], None] = "7c4e1d92ab35"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "post_notifications",
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("post_id", sa.Integer(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["post_id"], ["meal_posts.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("user_id", "post_id"),
    )
    op.create_index(
        op.f("ix_post_notifications_post_id"), "post_notifications", ["post_id"], unique=False
    )


def downgrade() -> None:
    op.drop_index(op.f("ix_post_notifications_post_id"), table_name="post_notifications")
    op.drop_table("post_notifications")
