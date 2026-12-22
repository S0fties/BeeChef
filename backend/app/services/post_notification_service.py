"""Tells users about new posts by their friends (badge on the Friends Feed)."""

from sqlalchemy import delete, func, literal, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.models.meal_post import MealPost
from app.models.post_notification import PostNotification
from app.models.user import User
from app.schemas.meal_post import MealPostCount
from app.services import friendship_service


class FriendNotificationObserver:
    """A PostObserver that leaves a notification for each friend of the author."""

    def on_post_published(self, db: Session, post: MealPost) -> None:
        # One INSERT ... SELECT, however many friends the author has.
        recipients = friendship_service.friend_ids(post.author_user_id).add_columns(
            literal(post.id)
        )
        db.execute(
            insert(PostNotification)
            .from_select(["user_id", "post_id"], recipients)
            .on_conflict_do_nothing()
        )


def count_unseen(db: Session, user: User) -> MealPostCount:
    """New friend posts since the user last opened the Friends Feed.

    Posts of people who are no longer friends are not counted, because the
    Friends Feed does not show them either.
    """
    count = db.scalar(
        select(func.count())
        .select_from(PostNotification)
        .join(MealPost, MealPost.id == PostNotification.post_id)
        .where(
            PostNotification.user_id == user.id,
            MealPost.author_user_id.in_(friendship_service.friend_ids(user.id)),
        )
    )
    return MealPostCount(count=count)


def mark_all_seen(db: Session, user: User) -> None:
    db.execute(delete(PostNotification).where(PostNotification.user_id == user.id))
    db.commit()
