"""Observer pattern: lets other features react when a meal is published.

PostPublisher is the subject. It only knows the PostObserver interface, so a
new reaction to a post is a new observer, not a change to the publishing code.
Observers are attached once, in app/main.py.
"""

import logging
from typing import Protocol

from sqlalchemy.orm import Session

from app.models.meal_post import MealPost

logger = logging.getLogger(__name__)


class PostObserver(Protocol):
    """Something that wants to know about new posts."""

    def on_post_published(self, db: Session, post: MealPost) -> None: ...


class PostPublisher:
    """The subject: keeps the observers and tells them about each new post."""

    def __init__(self) -> None:
        self._observers: list[PostObserver] = []

    def attach(self, observer: PostObserver) -> None:
        if observer not in self._observers:
            self._observers.append(observer)

    def detach(self, observer: PostObserver) -> None:
        if observer in self._observers:
            self._observers.remove(observer)

    def notify(self, db: Session, post: MealPost) -> None:
        """Tell every observer about a post that is already saved.

        Each observer's work is saved on its own: when one fails, the post and
        the other observers are not affected.
        """
        post_id = post.id
        for observer in list(self._observers):
            try:
                observer.on_post_published(db, post)
                db.commit()
            except Exception:
                db.rollback()
                logger.exception(
                    "%s failed for meal post %s", type(observer).__name__, post_id
                )


post_publisher = PostPublisher()
