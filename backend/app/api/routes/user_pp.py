"""User profile photo (PP) endpoints (/api/v1/user-pp)."""

from typing import Annotated

from fastapi import APIRouter, Depends, File, Response, UploadFile, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.user import User
from app.schemas.user_pp import UserPPRead
from app.services import user_pp_service

router = APIRouter(prefix="/api/v1/user-pp", tags=["user-pp"])

# Profile photos can be replaced in place, so clients must revalidate.
_IMAGE_CACHE_CONTROL = "private, no-cache"


def _photo_response(pp) -> Response:
    return Response(
        content=pp.photo_data,
        media_type=pp.mime_type,
        headers={
            "Cache-Control": _IMAGE_CACHE_CONTROL,
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.post("", response_model=UserPPRead, status_code=status.HTTP_200_OK)
def add_photo(
    photo: Annotated[
        UploadFile,
        File(description="JPEG, PNG or WebP profile photo"),
    ],
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Add a new profile photo or overwrite the current user's existing photo."""
    return user_pp_service.add_photo(db, current_user, photo)


@router.get(
    "",
    response_class=Response,
    responses={200: {"content": {"image/*": {}}}},
)
def get_my_photo(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return the current user's profile photo."""
    pp = user_pp_service.get_photo_or_404(db, current_user.id)
    return _photo_response(pp)


@router.get(
    "/{user_id}",
    response_class=Response,
    responses={200: {"content": {"image/*": {}}}},
)
def get_user_photo(
    user_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return the profile photo for the given user."""
    pp = user_pp_service.get_photo_or_404(db, user_id)
    return _photo_response(pp)
