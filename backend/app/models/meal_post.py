"""Meal posts shared to the social feeds, and their optional photo."""

from datetime import datetime

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    LargeBinary,
    String,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.session import Base

TITLE_MAX_LENGTH = 100
DESCRIPTION_MAX_LENGTH = 500


class MealPost(Base):
    """A meal a household member published to the Global Feed.

    The household is the membership context of the post: only a current member
    of that household may publish it. Deleting the author or the household
    removes the post.
    """

    __tablename__ = "meal_posts"
    __table_args__ = (
        CheckConstraint(
            "length(btrim(title)) > 0", name="ck_meal_posts_title_not_blank"
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    author_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    household_id: Mapped[int] = mapped_column(
        ForeignKey("households.id", ondelete="CASCADE"), index=True
    )
    title: Mapped[str] = mapped_column(String(TITLE_MAX_LENGTH))
    description: Mapped[str | None] = mapped_column(String(DESCRIPTION_MAX_LENGTH))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )

    # The photo is kept in its own table so feed queries never load image bytes.
    # passive_deletes leaves the cleanup to the ON DELETE CASCADE in the database.
    image: Mapped["MealImage | None"] = relationship(
        back_populates="post",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )


class MealImage(Base):
    """The photo of a meal post, stored in the database (at most one per post)."""

    __tablename__ = "meal_images"
    __table_args__ = (
        CheckConstraint(
            "mime_type IN ('image/jpeg', 'image/png', 'image/webp')",
            name="ck_meal_images_mime_type",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    post_id: Mapped[int] = mapped_column(
        ForeignKey("meal_posts.id", ondelete="CASCADE"), unique=True
    )
    image_data: Mapped[bytes] = mapped_column(LargeBinary)
    mime_type: Mapped[str] = mapped_column(String(20))

    post: Mapped[MealPost] = relationship(back_populates="image")
