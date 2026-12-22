"""Service layer for user profile photos (UserPP)."""

import logging
from collections.abc import Iterable

from fastapi import HTTPException, UploadFile, status
from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.user import User
from app.models.user_pp import UserPP
from app.schemas.user_pp import UserPPRead
from app.services.image_validation import sniff_image_type

logger = logging.getLogger(__name__)

_UNSUPPORTED_PHOTO = "Unsupported file type. Upload a JPEG, PNG or WebP photo."
_SAVE_FAILED = "Could not save the profile photo. Please try again."


def photo_url(user_id: int) -> str:
    return f"/api/v1/user-pp/{user_id}"


def ids_with_photo(db: Session, user_ids: Iterable[int]) -> set[int]:
    """Which of the given users have a profile photo, without loading the photos."""
    ids = set(user_ids)
    if not ids:
        return set()
    return set(db.scalars(select(UserPP.user_id).where(UserPP.user_id.in_(ids))))


def _read_photo(file: UploadFile) -> tuple[bytes, str]:
    """Read and validate an uploaded profile photo, or raise 400/413."""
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
    return data, mime_type


def add_photo(db: Session, user: User, photo: UploadFile) -> UserPPRead:
    """Create a new UserPP entry or overwrite the existing one for ``user``."""
    data, mime_type = _read_photo(photo)

    pp = db.scalar(select(UserPP).where(UserPP.user_id == user.id))
    if pp is None:
        pp = UserPP(user_id=user.id, photo_data=data, mime_type=mime_type)
        db.add(pp)
    else:
        pp.photo_data = data
        pp.mime_type = mime_type

    try:
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        logger.exception("Saving profile photo failed")
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, _SAVE_FAILED)

    db.refresh(pp)
    return UserPPRead(
        pp_id=pp.pp_id,
        user_id=pp.user_id,
        mime_type=pp.mime_type,
        photo_url=photo_url(pp.user_id),
    )


def get_photo_or_404(db: Session, user_id: int) -> UserPP:
    """Return the UserPP entry for ``user_id``, or raise 404."""
    pp = db.scalar(select(UserPP).where(UserPP.user_id == user_id))
    if pp is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Profile photo not found")
    return pp
