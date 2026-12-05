"""Database and business logic for modular recipes and favorite meals."""

import copy
from typing import Any
from uuid import UUID

from fastapi import HTTPException, status
from pydantic import ValidationError
from sqlalchemy import delete, or_, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

# ASSUMED module paths / names: adjust to your project.
from app.models.household_member import HouseholdMember
from app.models.item import Item
from app.models.preferences import (
    PrefLevel,
    UserAllergyItem,
    UserAllergyLabel,
    UserItemPreference,
)
from app.models.recipe import FavoriteMeal, Recipe
from app.models.user import User
from app.schemas.recipe import (
    FavoriteMealResponse,
    RecipeGenerateRequest,
    RecipeRead,
    RecipeUpdate,
)
from app.schemas.recipe_ai import StructuredRecipe
from app.services.recipe_generator import RecipeGenerationError, RecipeGenerator


def _normalize_tags(raw_tags: list[str] | None) -> list[str]:
    """Split comma-separated values, trim, lowercase, and deduplicate."""
    normalized: list[str] = []
    for raw in raw_tags or []:
        for part in raw.split(","):
            cleaned = part.strip().lower()
            if cleaned and cleaned not in normalized:
                normalized.append(cleaned)
    return normalized


def _favorite_meal_ids(db: Session, user_id: int | None, meal_ids: list[UUID]) -> set[UUID]:
    if user_id is None or not meal_ids:
        return set()
    rows = db.scalars(
        select(FavoriteMeal.meal_id).where(
            FavoriteMeal.user_id == user_id,
            FavoriteMeal.meal_id.in_(meal_ids),
        )
    )
    return set(rows)


def _to_recipe_read(recipe: Recipe, is_favorite: bool = False) -> RecipeRead:
    return RecipeRead(
        meal_id=recipe.meal_id,
        user_id=recipe.user_id,
        title=recipe.title,
        total_prep_minutes=recipe.total_prep_minutes,
        tags=list(recipe.tags or []),
        blocks=recipe.blocks,
        is_public=recipe.is_public,
        is_favorite=is_favorite,
        created_at=recipe.created_at,
    )


def _get_accessible_recipe(db: Session, recipe_id: UUID, current_user: User | None) -> Recipe:
    recipe = db.get(Recipe, recipe_id)
    if recipe is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Recipe not found",
        )
    if not recipe.is_public and (current_user is None or recipe.user_id != current_user.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have access to this private recipe",
        )
    return recipe


def _display_name(user: User) -> str:
    full = f"{getattr(user, 'name', '') or ''} {getattr(user, 'surname', '') or ''}".strip()
    return full or user.user_name


def _build_member_preferences(
    db: Session,
    current_user: User,
    household_id: int | None,
    member_ids: list[int],
) -> dict[str, Any] | None:
    """Authorize the selection and load the selected members' stored preferences.

    Returns None when nobody is selected so the generator runs without preferences.
    Raises 403 unless the caller and every selected user belong to the household.
    """
    if not member_ids:
        return None

    wanted = {current_user.id, *member_ids}
    in_household = set(
        db.scalars(
            select(HouseholdMember.user_id).where(
                HouseholdMember.household_id == household_id,
                HouseholdMember.user_id.in_(wanted),
            )
        )
    )
    if current_user.id not in in_household:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not a member of this household",
        )
    if not set(member_ids) <= in_household:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Every selected user must be a member of this household",
        )

    users = {
        user.id: user
        for user in db.scalars(select(User).where(User.id.in_(member_ids)))
    }

    item_rows = db.execute(
        select(UserItemPreference.user_id, UserItemPreference.pref, Item.name)
        .join(Item, Item.id == UserItemPreference.item_id)
        .where(UserItemPreference.user_id.in_(member_ids))
    ).all()
    allergy_item_rows = db.execute(
        select(UserAllergyItem.user_id, Item.name)
        .join(Item, Item.id == UserAllergyItem.item_id)
        .where(UserAllergyItem.user_id.in_(member_ids))
    ).all()
    allergy_label_rows = db.execute(
        select(UserAllergyLabel.user_id, UserAllergyLabel.label).where(
            UserAllergyLabel.user_id.in_(member_ids)
        )
    ).all()

    preferred: dict[int, set[str]] = {uid: set() for uid in member_ids}
    restricted: dict[int, set[str]] = {uid: set() for uid in member_ids}
    allergies: dict[int, set[str]] = {uid: set() for uid in member_ids}

    for user_id, pref, name in item_rows:
        target = preferred if pref == PrefLevel.PREFERRED else restricted
        target[user_id].add(name)
    for user_id, name in allergy_item_rows:
        allergies[user_id].add(name)
    for user_id, label in allergy_label_rows:
        allergies[user_id].add(label)

    members = [
        {
            "name": _display_name(users[uid]),
            "allergies": sorted(allergies[uid]),
            "restricted_ingredients": sorted(restricted[uid]),
            "preferred_ingredients": sorted(preferred[uid]),
        }
        for uid in member_ids
        if uid in users
    ]
    return {"members": members} if members else None


def generate_and_save_recipe(
    db: Session,
    current_user: User,
    payload: RecipeGenerateRequest,
    generator: RecipeGenerator,
) -> RecipeRead:
    """Call the AI generator, validate against StructuredRecipe, and persist to DB."""
    prefs = _build_member_preferences(
        db, current_user, payload.household_id, payload.member_ids
    )

    try:
        raw_result = generator.generate(payload.prompt, preferences=prefs)
    except NotImplementedError as exc:
        raise HTTPException(
            status_code=status.HTTP_501_NOT_IMPLEMENTED,
            detail=str(exc),
        ) from exc
    except RecipeGenerationError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=str(exc),
        ) from exc

    try:
        structured = (
            raw_result
            if isinstance(raw_result, StructuredRecipe)
            else StructuredRecipe.model_validate(raw_result)
        )
    except ValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Generated recipe failed schema validation: {exc}",
        ) from exc

    recipe = Recipe(
        user_id=current_user.id,
        title=structured.title,
        total_prep_minutes=structured.total_prep_minutes,
        tags=[tag.value for tag in structured.tags],
        blocks=[block.model_dump(mode="json") for block in structured.blocks],
        is_public=payload.is_public,
    )
    db.add(recipe)
    db.commit()
    db.refresh(recipe)
    return _to_recipe_read(recipe, is_favorite=False)


def list_recipes(
    db: Session,
    current_user: User | None,
    tags: list[str] | None = None,
    match_all: bool = False,
    only_mine: bool = False,
) -> list[RecipeRead]:
    """List recipes with PostgreSQL GIN-indexed array overlap (&&) or containment (@>)."""
    stmt = select(Recipe)

    if only_mine:
        if current_user is None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Authentication required to filter your recipes",
            )
        stmt = stmt.where(Recipe.user_id == current_user.id)
    elif current_user is not None:
        stmt = stmt.where(
            or_(Recipe.is_public.is_(True), Recipe.user_id == current_user.id)
        )
    else:
        stmt = stmt.where(Recipe.is_public.is_(True))

    normalized_tags = _normalize_tags(tags)
    if normalized_tags:
        if match_all:
            # PostgreSQL array containment (@>)
            stmt = stmt.where(Recipe.tags.contains(normalized_tags))
        else:
            # PostgreSQL array overlap (&&)
            stmt = stmt.where(Recipe.tags.overlap(normalized_tags))

    stmt = stmt.order_by(Recipe.created_at.desc())
    recipes = list(db.scalars(stmt).all())

    fav_ids = _favorite_meal_ids(
        db,
        current_user.id if current_user else None,
        [r.meal_id for r in recipes],
    )
    return [_to_recipe_read(r, is_favorite=(r.meal_id in fav_ids)) for r in recipes]


def get_recipe(
    db: Session,
    recipe_id: UUID,
    current_user: User | None,
) -> RecipeRead:
    recipe = _get_accessible_recipe(db, recipe_id, current_user)
    fav_ids = _favorite_meal_ids(
        db,
        current_user.id if current_user else None,
        [recipe.meal_id],
    )
    return _to_recipe_read(recipe, is_favorite=(recipe.meal_id in fav_ids))


def update_recipe(
    db: Session,
    recipe_id: UUID,
    current_user: User,
    payload: RecipeUpdate,
) -> RecipeRead:
    recipe = db.get(Recipe, recipe_id)
    if recipe is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Recipe not found")
    if recipe.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the recipe owner can edit this recipe",
        )

    if payload.title is not None:
        recipe.title = payload.title
    if payload.total_prep_minutes is not None:
        recipe.total_prep_minutes = payload.total_prep_minutes
    if payload.tags is not None:
        recipe.tags = [tag.value for tag in payload.tags]
    if payload.blocks is not None:
        recipe.blocks = [block.model_dump(mode="json") for block in payload.blocks]
    if payload.is_public is not None:
        recipe.is_public = payload.is_public

    db.commit()
    db.refresh(recipe)
    fav_ids = _favorite_meal_ids(db, current_user.id, [recipe.meal_id])
    return _to_recipe_read(recipe, is_favorite=(recipe.meal_id in fav_ids))


def delete_recipe(db: Session, recipe_id: UUID, current_user: User) -> None:
    recipe = db.get(Recipe, recipe_id)
    if recipe is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Recipe not found")
    if recipe.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the recipe owner can delete this recipe",
        )
    db.delete(recipe)
    db.commit()


def fork_recipe(
    db: Session,
    recipe_id: UUID,
    current_user: User,
) -> RecipeRead:
    """Clone a public recipe's blocks and tags into a new editable recipe owned by current_user."""
    source = _get_accessible_recipe(db, recipe_id, current_user)

    forked = Recipe(
        user_id=current_user.id,
        title=source.title,
        total_prep_minutes=source.total_prep_minutes,
        tags=list(source.tags or []),
        blocks=copy.deepcopy(source.blocks),
        is_public=False,
    )
    db.add(forked)
    db.commit()
    db.refresh(forked)
    return _to_recipe_read(forked, is_favorite=False)


def list_favorite_meals(db: Session, current_user: User) -> list[RecipeRead]:
    stmt = (
        select(Recipe)
        .join(FavoriteMeal, FavoriteMeal.meal_id == Recipe.meal_id)
        .where(
            FavoriteMeal.user_id == current_user.id,
            or_(Recipe.is_public.is_(True), Recipe.user_id == current_user.id),
        )
        .order_by(FavoriteMeal.created_at.desc())
    )
    recipes = list(db.scalars(stmt).all())
    return [_to_recipe_read(r, is_favorite=True) for r in recipes]


def add_favorite_meal(
    db: Session,
    meal_id: UUID,
    current_user: User,
) -> FavoriteMealResponse:
    _get_accessible_recipe(db, meal_id, current_user)
    stmt = (
        insert(FavoriteMeal)
        .values(user_id=current_user.id, meal_id=meal_id)
        .on_conflict_do_nothing()
    )
    db.execute(stmt)
    db.commit()
    return FavoriteMealResponse(meal_id=meal_id, user_id=current_user.id, is_favorite=True)


def remove_favorite_meal(
    db: Session,
    meal_id: UUID,
    current_user: User,
) -> None:
    db.execute(
        delete(FavoriteMeal).where(
            FavoriteMeal.user_id == current_user.id,
            FavoriteMeal.meal_id == meal_id,
        )
    )
    db.commit()