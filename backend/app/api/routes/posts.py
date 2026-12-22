"""Meal post endpoints for the social feeds (/api/v1/posts)."""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, Query, Response, UploadFile, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.rate_limit import user_rate_limit
from app.db.session import get_db
from app.models.user import User
from app.schemas.meal_post import (
    MealFeedPage,
    MealPostCount,
    MealPostDescription,
    MealPostRead,
    PostReactions,
    ReactionUpdate,
)
from app.schemas.meal_post_comment import CommentCreate, CommentPage, CommentRead
from app.services import comment_service, meal_post_service, post_notification_service
from app.services.image_moderator import ImageModerator, get_image_moderator

router = APIRouter(prefix="/api/v1/posts", tags=["posts"])

# Likes and dislikes share one budget per user, so toggling cannot get around it.
_react_rate_limit = Depends(user_rate_limit("posts_react", max_requests=60, window_seconds=60))

# Each photo id is immutable once created (editing only adds new photo ids or removes old ones).
_IMAGE_CACHE_CONTROL = "private, max-age=86400, immutable"


@router.post("", response_model=MealPostRead, status_code=status.HTTP_201_CREATED)
def publish_meal(
    recipe_id: Annotated[UUID, Form()],
    # Swagger UI only shows file pickers in an array whose items are marked
    # "format: binary"; FastAPI's OpenAPI 3.1 output uses contentMediaType instead.
    # A plain list (not "list | None") also keeps anyOf out of the schema.
    images: Annotated[
        list[UploadFile],
        File(
            default_factory=list,
            description="Optional JPEG, PNG or WebP photos",
            json_schema_extra={"items": {"type": "string", "format": "binary"}},
        ),
    ],
    description: Annotated[MealPostDescription | None, Form()] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    moderator: ImageModerator | None = Depends(get_image_moderator),
):
    """Share a recipe card to the Global Feed, with an optional caption and photos.

    Photos are checked for family-safe content before anything is saved.
    """
    return meal_post_service.publish_meal(
        db, current_user, recipe_id, description, images, moderator
    )


@router.get("", response_model=MealFeedPage)
def list_global_feed(
    limit: Annotated[int, Query(ge=1, le=50)] = 20,
    before_id: Annotated[int | None, Query(gt=0)] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Global Feed: meals published by all users, newest first."""
    return meal_post_service.list_global_feed(db, current_user, limit, before_id)


@router.get("/friends", response_model=MealFeedPage)
def list_friends_feed(
    limit: Annotated[int, Query(ge=1, le=50)] = 20,
    before_id: Annotated[int | None, Query(gt=0)] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Friends Feed: meals by the user's accepted friends, newest first."""
    return meal_post_service.list_friends_feed(db, current_user, limit, before_id)


@router.get("/friends/unseen-count", response_model=MealPostCount)
def count_unseen_friend_posts(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Number of friend posts published since the user last opened the Friends Feed."""
    return post_notification_service.count_unseen(db, current_user)


@router.post("/friends/seen", status_code=status.HTTP_204_NO_CONTENT)
def mark_friend_posts_seen(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Clear the new friend posts badge."""
    post_notification_service.mark_all_seen(db, current_user)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/mine", response_model=MealFeedPage)
def list_my_posts(
    limit: Annotated[int, Query(ge=1, le=50)] = 20,
    before_id: Annotated[int | None, Query(gt=0)] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """The user's own posts, newest first. They are not shown in the feeds."""
    return meal_post_service.list_my_posts(db, current_user, limit, before_id)


@router.get("/mine/count", response_model=MealPostCount)
def count_my_posts(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Number of posts the user has published."""
    return meal_post_service.count_posts(db, current_user)


@router.get(
    "/{post_id}/recipe-photo",
    response_class=Response,
    responses={200: {"content": {"image/*": {}}}},
)
def get_post_recipe_photo(
    post_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return the photo of the recipe a post shares.

    The URL in the feed carries a version, so the photo can be cached for a
    long time and a replaced photo still shows up.
    """
    image = meal_post_service.get_recipe_photo_or_404(db, post_id)
    return Response(
        content=image.image_data,
        media_type=image.mime_type,
        headers={
            "Cache-Control": _IMAGE_CACHE_CONTROL,
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.get(
    "/{post_id}/images/{image_id}",
    response_class=Response,
    responses={200: {"content": {"image/*": {}}}},
)
def get_post_image(
    post_id: int,
    image_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return one photo of a post."""
    image = meal_post_service.get_image_or_404(db, post_id, image_id)
    return Response(
        content=image.image_data,
        media_type=image.mime_type,
        headers={
            "Cache-Control": _IMAGE_CACHE_CONTROL,
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.patch("/{post_id}", response_model=MealPostRead)
def update_meal_post(
    post_id: int,
    remove_image_ids: Annotated[list[int], Form(default_factory=list)],
    images: Annotated[
        list[UploadFile],
        File(
            default_factory=list,
            description="Optional new JPEG, PNG or WebP photos to add",
            json_schema_extra={"items": {"type": "string", "format": "binary"}},
        ),
    ],
    description: Annotated[MealPostDescription | None, Form()] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    moderator: ImageModerator | None = Depends(get_image_moderator),
):
    """Edit the caption and/or photos of one of the current user's posts."""
    return meal_post_service.update_meal_post(
        db, current_user, post_id, description, remove_image_ids, images, moderator
    )


@router.delete("/{post_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_meal_post(
    post_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Delete one of the current user's posts and its photos."""
    meal_post_service.delete_meal_post(db, current_user, post_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.put(
    "/{post_id}/reaction",
    response_model=PostReactions,
    dependencies=[_react_rate_limit],
)
def set_reaction(
    post_id: int,
    payload: ReactionUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Like or dislike a post. Sending the other reaction switches it."""
    return meal_post_service.set_reaction(db, current_user, post_id, payload.reaction)


@router.delete(
    "/{post_id}/reaction",
    response_model=PostReactions,
    dependencies=[_react_rate_limit],
)
def remove_reaction(
    post_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Take back your like or dislike."""
    return meal_post_service.remove_reaction(db, current_user, post_id)


@router.get("/{post_id}/comments", response_model=CommentPage)
def list_comments(
    post_id: int,
    limit: Annotated[int, Query(ge=1, le=50)] = 20,
    before_id: Annotated[int | None, Query(gt=0)] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Comments under a post, newest first."""
    return comment_service.list_comments(db, current_user, post_id, limit, before_id)


@router.post(
    "/{post_id}/comments",
    response_model=CommentRead,
    status_code=status.HTTP_201_CREATED,
)
def add_comment(
    post_id: int,
    payload: CommentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Comment on a post."""
    return comment_service.add_comment(db, current_user, post_id, payload.body)


@router.delete("/{post_id}/comments/{comment_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_comment(
    post_id: int,
    comment_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Delete your own comment, or any comment under your own post."""
    comment_service.delete_comment(db, current_user, post_id, comment_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
