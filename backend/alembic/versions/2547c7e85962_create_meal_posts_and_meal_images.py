"""create meal posts and meal images

Revision ID: 2547c7e85962
Revises: 8d2183941656
Create Date: 2026-12-06 23:11:07.549283

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = "2547c7e85962"
down_revision: Union[str, Sequence[str], None] = "8d2183941656"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "meal_posts",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("author_user_id", sa.Integer(), nullable=False),
        sa.Column("recipe_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("description", sa.String(length=500), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["author_user_id"], ["users.id"], ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(
            ["recipe_id"], ["recipes.meal_id"], ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_meal_posts_author_user_id"),
        "meal_posts",
        ["author_user_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_meal_posts_recipe_id"),
        "meal_posts",
        ["recipe_id"],
        unique=False,
    )
    op.create_table(
        "meal_images",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("post_id", sa.Integer(), nullable=False),
        sa.Column("position", sa.SmallInteger(), nullable=False),
        sa.Column("image_data", sa.LargeBinary(), nullable=False),
        sa.Column("mime_type", sa.String(length=20), nullable=False),
        sa.CheckConstraint(
            "mime_type IN ('image/jpeg', 'image/png', 'image/webp')",
            name="ck_meal_images_mime_type",
        ),
        sa.ForeignKeyConstraint(
            ["post_id"], ["meal_posts.id"], ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "post_id", "position", name="uq_meal_images_post_position"
        ),
    )


def downgrade() -> None:
    op.drop_table("meal_images")
    op.drop_index(op.f("ix_meal_posts_recipe_id"), table_name="meal_posts")
    op.drop_index(op.f("ix_meal_posts_author_user_id"), table_name="meal_posts")
    op.drop_table("meal_posts")
