"""create meal post reactions

Revision ID: 2a283b9a4678
Revises: 1a8f08ddef86
Create Date: 2026-12-21 00:31:27.994469

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "2a283b9a4678"
down_revision: Union[str, Sequence[str], None] = "1a8f08ddef86"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "meal_post_reactions",
        sa.Column("post_id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column(
            "reaction",
            sa.Enum("like", "dislike", name="post_reaction_type"),
            nullable=False,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["post_id"], ["meal_posts.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("post_id", "user_id"),
    )
    op.create_index(
        op.f("ix_meal_post_reactions_user_id"),
        "meal_post_reactions",
        ["user_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index(
        op.f("ix_meal_post_reactions_user_id"), table_name="meal_post_reactions"
    )
    op.drop_table("meal_post_reactions")
    op.execute("DROP TYPE post_reaction_type")
