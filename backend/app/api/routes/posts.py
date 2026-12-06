"""Meal post endpoints for the social feeds (/api/v1/posts)."""

from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, Query, Response, UploadFile, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.user import User
from app.schemas.meal_post import (
    MealFeedPage,
    MealPostDescription,
    MealPostRead,
    MealPostTitle,
)
from app.services import meal_post_service

router = APIRouter(prefix="/api/v1/posts", tags=["posts"])

# Posts cannot be edited, so a photo never changes once it is published.
_IMAGE_CACHE_CONTROL = "private, max-age=86400, immutable"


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


@router.get("", response_model=MealFeedPage)
def list_global_feed(
    limit: Annotated[int, Query(ge=1, le=50)] = 20,
    before_id: Annotated[int | None, Query(gt=0)] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Global Feed: meals published by all users, newest first."""
    return meal_post_service.list_global_feed(db, limit, before_id)


@router.get(
    "/{post_id}/image",
    response_class=Response,
    responses={200: {"content": {"image/*": {}}}},
)
def get_post_image(
    post_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return the photo of a post."""
    image = meal_post_service.get_image_or_404(db, post_id)
    return Response(
        content=image.image_data,
        media_type=image.mime_type,
        headers={
            "Cache-Control": _IMAGE_CACHE_CONTROL,
            "X-Content-Type-Options": "nosniff",
        },
    )
