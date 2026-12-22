"""Service layer for viewing the public profile of a user."""

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.models.user import User
from app.schemas.meal_post import MealFeedPage
from app.schemas.user_profile import UserProfileRead
from app.services import friendship_service, meal_post_service, user_pp_service


def _user_or_404(db: Session, user_id: int) -> User:
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "User not found")
    return user


def get_profile(db: Session, viewer: User, user_id: int) -> UserProfileRead:
    user = _user_or_404(db, user_id)
    friend_status, request_id = friendship_service.get_friend_status(db, viewer, user.id)
    return UserProfileRead(
        id=user.id,
        user_name=user.user_name,
        name=user.name,
        surname=user.surname,
        has_photo=user.id in user_pp_service.ids_with_photo(db, [user.id]),
        post_count=meal_post_service.count_posts(db, user).count,
        friend_status=friend_status,
        friend_request_id=request_id,
    )


def list_posts(
    db: Session, viewer: User, user_id: int, limit: int, before_id: int | None = None
) -> MealFeedPage:
    """One page of the user's posts, newest first. Every post is public."""
    user = _user_or_404(db, user_id)
    return meal_post_service.list_posts_by(db, viewer, user, limit, before_id)
