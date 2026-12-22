"""Public user profiles (/api/v1/users)."""

from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.user import User
from app.schemas.meal_post import MealFeedPage
from app.schemas.user_profile import UserProfileRead
from app.services import user_profile_service

router = APIRouter(prefix="/api/v1/users", tags=["users"])


@router.get("/{user_id}", response_model=UserProfileRead)
def get_user_profile(
    user_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Public details of a user and how they are connected to you."""
    return user_profile_service.get_profile(db, current_user, user_id)


@router.get("/{user_id}/posts", response_model=MealFeedPage)
def list_user_posts(
    user_id: int,
    limit: Annotated[int, Query(ge=1, le=50)] = 20,
    before_id: Annotated[int | None, Query(gt=0)] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Meals this user has shared, newest first."""
    return user_profile_service.list_posts(db, current_user, user_id, limit, before_id)
