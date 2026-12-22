"""Unseen friend posts, shown as a badge on the Friends Feed."""

from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db.session import Base


class PostNotification(Base):
    """Tells one user about one friend's post they have not seen yet.

    The row is removed once the user opens the Friends Feed. Deleting the post
    or the user removes it as well.
    """

    __tablename__ = "post_notifications"

    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    # Indexed on its own so deleting a post does not scan every notification.
    post_id: Mapped[int] = mapped_column(
        ForeignKey("meal_posts.id", ondelete="CASCADE"), primary_key=True, index=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
