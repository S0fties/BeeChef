"""Likes and dislikes on meal posts."""

import enum
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, func
from sqlalchemy import Enum as SAEnum
from sqlalchemy.orm import Mapped, mapped_column

from app.db.session import Base


class ReactionType(str, enum.Enum):
    LIKE = "like"
    DISLIKE = "dislike"


class MealPostReaction(Base):
    """One user's reaction to one post.

    The (post_id, user_id) primary key allows a single reaction per user and
    post; switching from like to dislike updates the same row. Deleting the
    post or the user removes their reactions.
    """

    __tablename__ = "meal_post_reactions"

    post_id: Mapped[int] = mapped_column(
        ForeignKey("meal_posts.id", ondelete="CASCADE"), primary_key=True
    )
    # Indexed on its own so deleting a user does not scan every reaction;
    # lookups by post use the primary key, which starts with post_id.
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True, index=True
    )
    reaction: Mapped[ReactionType] = mapped_column(
        SAEnum(
            ReactionType,
            name="post_reaction_type",
            values_callable=lambda enum_class: [member.value for member in enum_class],
        )
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
