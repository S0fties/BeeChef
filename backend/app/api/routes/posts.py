"""Meal post endpoints for the social feeds (/api/v1/posts)."""

from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, UploadFile, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.user import User
from app.schemas.meal_post import MealPostDescription, MealPostRead, MealPostTitle
from app.services import meal_post_service

router = APIRouter(prefix="/api/v1/posts", tags=["posts"])


@router.post("", response_model=MealPostRead, status_code=status.HTTP_201_CREATED)
def publish_meal(
    household_id: Annotated[int, Form(gt=0)],
    title: Annotated[MealPostTitle, Form()],
    description: Annotated[MealPostDescription | None, Form()] = None,
    image: Annotated[
        UploadFile | None, File(description="Optional JPEG, PNG or WebP photo")
    ] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Publish a meal to the Global Feed. Requires membership in the household."""
    return meal_post_service.publish_meal(
        db, current_user, household_id, title, description, image
    )
