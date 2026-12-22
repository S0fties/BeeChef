"""Comments on meal posts."""

from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Index, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db.session import Base

COMMENT_MAX_LENGTH = 300


class MealPostComment(Base):
    """A short text a user left under a post.

    Deleting the post or the user removes their comments.
    """

    __tablename__ = "meal_post_comments"
    # Serves both the newest-first list of one post and its comment count.
    __table_args__ = (Index("ix_meal_post_comments_post_id_id", "post_id", "id"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    post_id: Mapped[int] = mapped_column(ForeignKey("meal_posts.id", ondelete="CASCADE"))
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    body: Mapped[str] = mapped_column(String(COMMENT_MAX_LENGTH))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
