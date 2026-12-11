"""Meal posts shared to the social feeds, and their photos."""

from datetime import datetime
from uuid import UUID

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    LargeBinary,
    SmallInteger,
    String,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.session import Base

DESCRIPTION_MAX_LENGTH = 500


class MealPost(Base):
    """A recipe a user shared to the Global Feed, with an optional caption.

    Every post is built around one recipe card, so readers can open the full
    recipe. Deleting the author or the recipe removes the post.
    """

    __tablename__ = "meal_posts"

    id: Mapped[int] = mapped_column(primary_key=True)
    author_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    recipe_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("recipes.meal_id", ondelete="CASCADE"),
        index=True,
    )
    description: Mapped[str | None] = mapped_column(String(DESCRIPTION_MAX_LENGTH))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )

    # Photos live in their own table so feed queries never load image bytes.
    # passive_deletes leaves the cleanup to ON DELETE CASCADE in the database.
    images: Mapped[list["MealImage"]] = relationship(
        back_populates="post",
        cascade="all, delete-orphan",
        passive_deletes=True,
        order_by="MealImage.position",
    )


class MealImage(Base):
    """One photo of a meal post, stored in the database."""

    __tablename__ = "meal_images"
    __table_args__ = (
        UniqueConstraint("post_id", "position", name="uq_meal_images_post_position"),
        CheckConstraint(
            "mime_type IN ('image/jpeg', 'image/png', 'image/webp')",
            name="ck_meal_images_mime_type",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    post_id: Mapped[int] = mapped_column(
        ForeignKey("meal_posts.id", ondelete="CASCADE")
    )
    # Upload order, starting at 0; the first photo is the cover.
    position: Mapped[int] = mapped_column(SmallInteger)
    image_data: Mapped[bytes] = mapped_column(LargeBinary)
    mime_type: Mapped[str] = mapped_column(String(20))

    post: Mapped[MealPost] = relationship(back_populates="images")
