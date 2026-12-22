"""create meal post comments

Revision ID: 7c4e1d92ab35
Revises: 2a283b9a4678
Create Date: 2026-12-22 18:40:12.518203

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "7c4e1d92ab35"
down_revision: Union[str, Sequence[str], None] = "2a283b9a4678"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "meal_post_comments",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("post_id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("body", sa.String(length=300), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["post_id"], ["meal_posts.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_meal_post_comments_post_id_id",
        "meal_post_comments",
        ["post_id", "id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_meal_post_comments_user_id"),
        "meal_post_comments",
        ["user_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index(op.f("ix_meal_post_comments_user_id"), table_name="meal_post_comments")
    op.drop_index("ix_meal_post_comments_post_id_id", table_name="meal_post_comments")
    op.drop_table("meal_post_comments")
