"""FastAPI router for modular AI recipes and favorite meals (/api/recipes)."""

from uuid import UUID

import jwt
from fastapi import APIRouter, Depends, File, HTTPException, Query, Response, UploadFile, status
from fastapi.security import HTTPAuthorizationCredentials
from sqlalchemy.orm import Session

from app.api.deps import bearer_scheme, get_current_user
from app.core.rate_limit import user_rate_limit
from app.core.security import decode_access_token
from app.db.session import get_db
from app.models.recipe import RecipeStatus
from app.models.user import User
from app.schemas.recipe import (
    FavoriteMealResponse,
    RecipeCreate,
    RecipeDecisionResponse,
    RecipeGenerateRequest,
    RecipeRead,
    RecipeUpdate,
)
from app.services import recipe_service
from app.services.image_moderator import ImageModerator, get_image_moderator
from app.services.recipe_generator import RecipeGenerator, get_recipe_generator

router = APIRouter(prefix="/api/recipes", tags=["recipes"])


def get_optional_current_user(
    creds: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User | None:
    """Return the authenticated user when a Bearer token is supplied, else None."""
    if creds is None:
        return None
    try:
        payload = decode_access_token(creds.credentials)
        user_id = int(payload["sub"])
    except (jwt.InvalidTokenError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc

    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return user


@router.post(
    "/generate",
    response_model=list[RecipeRead],
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(user_rate_limit("recipes_generate", max_requests=10, window_seconds=60))],
)
def generate_recipes(
    payload: RecipeGenerateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    generator: RecipeGenerator = Depends(get_recipe_generator),
):
    """Suggest up to 3 different meals from the household's storage and save them."""
    return recipe_service.generate_and_save_recipes(db, current_user, payload, generator)


@router.post(
    "/personal", response_model=RecipeRead, status_code=status.HTTP_201_CREATED
)
def create_personal_recipe(
    payload: RecipeCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Create a profile-only or household-shared recipe without marking it as cooked."""
    return recipe_service.create_personal_recipe(db, current_user, payload)


@router.get("/personal", response_model=list[RecipeRead])
def list_personal_recipes(
    household_id: int | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return the user's recipes and recipes shared with their selected household."""
    return recipe_service.list_personal_recipes(db, current_user, household_id)


@router.get("", response_model=list[RecipeRead])
def list_recipes(
    tags: list[str] | None = Query(default=None),
    match_all: bool = Query(default=False),
    only_mine: bool = Query(default=False),
    exclude_personal: bool = Query(default=False),
    recipe_status: list[RecipeStatus] | None = Query(default=None, alias="status"),
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_current_user),
):
    """List recipes optionally filtered by tags (PostgreSQL && or @>) and review status."""
    return recipe_service.list_recipes(
        db,
        current_user=current_user,
        tags=tags,
        match_all=match_all,
        only_mine=only_mine,
        statuses=recipe_status,
        exclude_personal=exclude_personal,
    )


@router.get("/favorites", response_model=list[RecipeRead])
def list_favorite_meals(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return the current user's favorited meals."""
    return recipe_service.list_favorite_meals(db, current_user)


@router.get("/{recipe_id}", response_model=RecipeRead)
def get_recipe(
    recipe_id: UUID,
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_current_user),
):
    """Fetch a single public or owned recipe."""
    return recipe_service.get_recipe(db, recipe_id, current_user)


@router.patch("/{recipe_id}", response_model=RecipeRead)
def update_recipe(
    recipe_id: UUID,
    payload: RecipeUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Edit an owned or forked recipe."""
    return recipe_service.update_recipe(db, recipe_id, current_user, payload)


@router.delete("/{recipe_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_recipe(
    recipe_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Delete an owned recipe."""
    recipe_service.delete_recipe(db, recipe_id, current_user)


@router.post("/{recipe_id}/fork", response_model=RecipeRead, status_code=status.HTTP_201_CREATED)
def fork_recipe(
    recipe_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Clone a public recipe's blocks and tags into a new editable recipe."""
    return recipe_service.fork_recipe(db, recipe_id, current_user)


@router.post("/{recipe_id}/approve", response_model=RecipeDecisionResponse)
def approve_recipe(
    recipe_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Approve a suggested recipe and deduct its ingredients from inventory, once."""
    return recipe_service.approve_recipe(db, recipe_id, current_user)


@router.post("/{recipe_id}/reject", response_model=RecipeRead)
def reject_recipe(
    recipe_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Reject a suggested recipe; inventory stays unchanged."""
    return recipe_service.reject_recipe(db, recipe_id, current_user)


@router.post(
    "/{meal_id}/favorite",
    response_model=FavoriteMealResponse,
    status_code=status.HTTP_201_CREATED,
)
def favorite_meal(
    meal_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Bookmark a meal into favorite_meals for the current user."""
    return recipe_service.add_favorite_meal(db, meal_id, current_user)


@router.delete("/{meal_id}/favorite", status_code=status.HTTP_204_NO_CONTENT)
def unfavorite_meal(
    meal_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Remove a meal from favorite_meals for the current user."""
    recipe_service.remove_favorite_meal(db, meal_id, current_user)


@router.put("/{recipe_id}/photo", response_model=RecipeRead)
def upload_recipe_photo(
    recipe_id: UUID,
    file: UploadFile = File(..., description="JPEG, PNG or WebP cover photo"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    moderator: ImageModerator | None = Depends(get_image_moderator),
):
    """Upload or replace the cover photo for an owned recipe."""
    return recipe_service.set_recipe_photo(db, recipe_id, current_user, file, moderator)


@router.delete("/{recipe_id}/photo", response_model=RecipeRead)
def delete_recipe_photo(
    recipe_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Remove the cover photo from an owned recipe."""
    return recipe_service.delete_recipe_photo(db, recipe_id, current_user)


@router.get(
    "/{recipe_id}/photo",
    response_class=Response,
    responses={200: {"content": {"image/*": {}}}},
)
def get_recipe_photo(
    recipe_id: UUID,
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_current_user),
):
    """Return the cover photo of an accessible recipe."""
    image = recipe_service.get_recipe_photo(db, recipe_id, current_user)
    return Response(
        content=image.image_data,
        media_type=image.mime_type,
        headers={
            "Cache-Control": "private, max-age=3600",
            "X-Content-Type-Options": "nosniff",
        },
    )
