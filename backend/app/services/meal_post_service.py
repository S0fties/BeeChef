"""Service layer for publishing meals to the social feeds."""

import logging

from fastapi import HTTPException, UploadFile, status
from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.meal_post import MealImage, MealPost
from app.models.user import User
from app.schemas.meal_post import MealFeedPage, MealPostAuthor, MealPostRead
from app.services import household_service
from app.services.image_validation import sniff_image_type

logger = logging.getLogger(__name__)

_UNSUPPORTED_PHOTO = "Unsupported file type. Upload a JPEG, PNG or WebP photo."
_PUBLISH_FAILED = "Could not publish the meal. Please try again."


def image_url(post_id: int) -> str:
    return f"/api/v1/posts/{post_id}/image"


def to_read(post: MealPost, author: User, has_image: bool) -> MealPostRead:
    return MealPostRead(
        id=post.id,
        title=post.title,
        description=post.description,
        created_at=post.created_at,
        author=MealPostAuthor.model_validate(author),
        image_url=image_url(post.id) if has_image else None,
    )


def _read_photo(file: UploadFile) -> MealImage:
    """Read the upload into a MealImage, or raise 400/413 for a bad file."""
    if file.content_type not in settings.ALLOWED_IMAGE_TYPES:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, _UNSUPPORTED_PHOTO)

    max_bytes = settings.MAX_FILE_SIZE_MB * 1024 * 1024
    # Reading one byte past the limit is enough to know the file is too big.
    data = file.file.read(max_bytes + 1)
    if not data:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "The uploaded photo is empty.")
    if len(data) > max_bytes:
        raise HTTPException(
            status.HTTP_413_CONTENT_TOO_LARGE,
            f"Photo exceeds the {settings.MAX_FILE_SIZE_MB} MB limit.",
        )

    mime_type = sniff_image_type(data)
    if mime_type is None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, _UNSUPPORTED_PHOTO)
    return MealImage(image_data=data, mime_type=mime_type)


def publish_meal(
    db: Session,
    author: User,
    household_id: int,
    title: str,
    description: str | None,
    photo: UploadFile | None,
) -> MealPostRead:
    """Publish a meal from a household the author belongs to.

    The post and its photo are saved in one transaction, so a failure leaves
    nothing behind (UC-11 E1).
    """
    household_service.get_membership_or_404(db, author, household_id)
    image = _read_photo(photo) if photo is not None else None

    post = MealPost(
        author_user_id=author.id,
        household_id=household_id,
        title=title,
        description=description or None,
        image=image,
    )
    db.add(post)
    try:
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        logger.exception("Publishing a meal post failed")
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, _PUBLISH_FAILED)

    db.refresh(post)
    return to_read(post, author, has_image=image is not None)


def list_global_feed(
    db: Session, limit: int, before_id: int | None = None
) -> MealFeedPage:
    """Return one page of every user's posts, newest first.

    Ids grow with every insert, so ordering by id is the same as ordering by
    publish time, and "id < before_id" picks up exactly where the last page
    ended (keyset pagination). The photo table is only joined to check whether
    a photo exists; image bytes are never loaded here.
    """
    query = (
        select(MealPost, User, MealImage.id)
        .join(User, User.id == MealPost.author_user_id)
        .outerjoin(MealImage, MealImage.post_id == MealPost.id)
        .order_by(MealPost.id.desc())
        # One extra row tells us whether another page exists.
        .limit(limit + 1)
    )
    if before_id is not None:
        query = query.where(MealPost.id < before_id)

    rows = db.execute(query).all()
    has_more = len(rows) > limit
    items = [
        to_read(post, author, has_image=image_id is not None)
        for post, author, image_id in rows[:limit]
    ]
    return MealFeedPage(
        items=items,
        next_before_id=items[-1].id if has_more else None,
    )


def get_image_or_404(db: Session, post_id: int) -> MealImage:
    image = db.scalar(select(MealImage).where(MealImage.post_id == post_id))
    if image is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Image not found")
    return image
