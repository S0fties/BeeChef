"""Database and business logic for modular recipes, their review and favorite meals."""

import copy
import logging
from datetime import datetime, timezone
from typing import Any, get_args
from uuid import UUID, uuid4

from fastapi import HTTPException, UploadFile, status
from pydantic import ValidationError
from sqlalchemy import and_, delete, or_, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.session import release_connection
from app.models.diet import DietType, UserDiet
from app.models.household_member import HouseholdMember
from app.models.inventory_entry import InventoryEntry
from app.models.item import Item, ItemType
from app.models.preferences import (
    PrefLevel,
    UserAllergyItem,
    UserAllergyLabel,
    UserItemPreference,
)
from app.models.recipe import (
    FavoriteMeal,
    Recipe,
    RecipeConsumption,
    RecipeGeneration,
    RecipeImage,
    RecipeStatus,
)
from app.models.user import User
from app.schemas.recipe import (
    DeductionLine,
    DietFilter,
    FavoriteMealResponse,
    RecipeCreate,
    RecipeDecisionResponse,
    RecipeGenerateRequest,
    RecipeRead,
    RecipeUpdate,
)
from app.schemas.recipe_ai import RecipeIngredient, StructuredRecipe
from app.services import inventory_service
from app.services.image_moderator import ImageModerationError, ImageModerator
from app.services.image_validation import sniff_image_type
from app.services.receipt_service import COUNT_UNITS, _conversion_factor
from app.services.recipe_generator import (
    SUGGESTION_COUNT,
    NoRecipeSuggestionError,
    RecipeGenerationError,
    RecipeGenerator,
)

logger = logging.getLogger(__name__)


def _normalize_tags(raw_tags: list[str] | None) -> list[str]:
    """Split comma-separated values, trim, lowercase, and deduplicate."""
    normalized: list[str] = []
    for raw in raw_tags or []:
        for part in raw.split(","):
            cleaned = part.strip().lower()
            if cleaned and cleaned not in normalized:
                normalized.append(cleaned)
    return normalized


def _validate_recipe_ingredient_items(
    db: Session,
    ingredients: list[RecipeIngredient],
) -> None:
    item_ids = {ingredient.item_id for ingredient in ingredients if ingredient.item_id is not None}
    if not item_ids:
        return

    items = {
        item.id: item
        for item in db.scalars(select(Item).where(Item.id.in_(item_ids))).all()
    }
    unknown_ids = item_ids - items.keys()
    if unknown_ids:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unknown catalog item id(s): {sorted(unknown_ids)}",
        )

    non_ingredient_ids = {
        item_id
        for item_id, item in items.items()
        if item.item_type != ItemType.INGREDIENT
    }
    if non_ingredient_ids:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Catalog item id(s) are not ingredients: {sorted(non_ingredient_ids)}",
        )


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


def _recipe_photo_url(recipe_id: UUID, updated_at: datetime | None) -> str:
    version = int(updated_at.timestamp() * 1000) if updated_at is not None else 0
    return f"/api/recipes/{recipe_id}/photo?v={version}"


def _recipe_image_urls(db: Session, meal_ids: list[UUID]) -> dict[UUID, str]:
    if not meal_ids:
        return {}
    rows = db.execute(
        select(RecipeImage.recipe_id, RecipeImage.updated_at).where(
            RecipeImage.recipe_id.in_(meal_ids)
        )
    ).all()
    return {
        recipe_id: _recipe_photo_url(recipe_id, updated_at)
        for recipe_id, updated_at in rows
    }


def _to_recipe_read(
    recipe: Recipe,
    is_favorite: bool = False,
    image_url: str | None = None,
) -> RecipeRead:
    return RecipeRead(
        meal_id=recipe.meal_id,
        user_id=recipe.user_id,
        household_id=recipe.household_id,
        suggestion_group_id=recipe.suggestion_group_id,
        is_personal=recipe.is_personal,
        is_household_shared=recipe.is_household_shared,
        title=recipe.title,
        total_prep_minutes=recipe.total_prep_minutes,
        servings=recipe.servings,
        tags=list(recipe.tags or []),
        ingredients=recipe.ingredients or [],
        required_appliances=list(recipe.required_appliances or []),
        missing_appliances=list(recipe.missing_appliances or []),
        blocks=recipe.blocks,
        is_public=recipe.is_public,
        is_favorite=is_favorite,
        image_url=image_url,
        status=recipe.status or RecipeStatus.SUGGESTED,
        decided_at=recipe.decided_at,
        created_at=recipe.created_at,
    )


def _build_kitchen_context(db: Session, household_id: int | None) -> dict[str, Any]:
    """Available ingredients (with amounts) and appliances of the household (FR-19, FR-25)."""
    if household_id is None:
        return {"inventory": [], "appliances": []}
    rows = db.execute(
        select(InventoryEntry, Item)
        .join(Item, Item.id == InventoryEntry.item_id)
        .where(
            InventoryEntry.household_id == household_id,
            InventoryEntry.is_available.is_(True),
        )
        .order_by(Item.name)
    ).all()
    inventory = [
        {
            "item_id": item.id,
            "name": item.name,
            "quantity": entry.quantity,
            "unit": entry.unit,
        }
        for entry, item in rows
        if item.item_type == ItemType.INGREDIENT
    ]
    appliances = [item.name for _, item in rows if item.item_type == ItemType.APPLIANCE]
    return {"inventory": inventory, "appliances": appliances}


# ---------- Keeping suggestions fresh ----------

RECENT_GENERATIONS_TO_AVOID = 3  # meals suggested in the last 3 generations are not repeated
APPROVED_BAN_GENERATIONS = 5  # a cooked meal is not suggested again for 5 generations
REJECTED_TITLES_TO_AVOID = 20  # recently rejected meals are not suggested again


def _title_key(title: str) -> str:
    """Comparison key for meal titles: case and spacing do not matter."""
    return " ".join(title.lower().split())


def _scope_filters(model, user: User, household_id: int | None) -> list:
    """Rows of this household, or of this user's own house-less recipes."""
    if household_id is not None:
        return [model.household_id == household_id]
    return [model.household_id.is_(None), model.user_id == user.id]


def _titles_to_avoid(db: Session, user: User, household_id: int | None) -> list[str]:
    """Meals the AI must not suggest now.

    - suggested in the last few generations (ignored or regenerated ideas),
    - rejected recently,
    - approved (cooked) fewer than APPROVED_BAN_GENERATIONS generations ago.
    """
    generations = list(
        db.scalars(
            select(RecipeGeneration)
            .where(*_scope_filters(RecipeGeneration, user, household_id))
            .order_by(RecipeGeneration.created_at.desc())
            .limit(max(RECENT_GENERATIONS_TO_AVOID, APPROVED_BAN_GENERATIONS))
        )
    )
    recent_suggested = [
        title
        for generation in generations[:RECENT_GENERATIONS_TO_AVOID]
        for title in generation.titles
    ]

    rejected = list(
        db.scalars(
            select(Recipe.title)
            .where(
                *_scope_filters(Recipe, user, household_id),
                Recipe.status == RecipeStatus.REJECTED,
            )
            .order_by(Recipe.decided_at.desc())
            .limit(REJECTED_TITLES_TO_AVOID)
        )
    )

    # Approved after the start of the 5th-latest generation = fewer than 5 generations ago.
    approved_query = select(Recipe.title).where(
        *_scope_filters(Recipe, user, household_id),
        Recipe.status == RecipeStatus.APPROVED,
    )
    if len(generations) >= APPROVED_BAN_GENERATIONS:
        cutoff = generations[APPROVED_BAN_GENERATIONS - 1].created_at
        approved_query = approved_query.where(Recipe.decided_at > cutoff)
    banned_approved = list(db.scalars(approved_query))

    return list(dict.fromkeys(banned_approved + rejected + recent_suggested))


# Steps whose action needs a specific appliance; any one of the listed ones is enough.
ACTION_APPLIANCES = {
    "bake": {"oven", "air fryer"},
    "roast": {"oven", "air fryer"},
    "broil": {"oven"},
    "blend": {"hand blender"},
    "puree": {"hand blender"},
}
# Every kitchen is assumed to have these; they need not be in the inventory.
BASIC_TOOLS = {
    "hob", "stove", "cooktop", "pot", "steel pot", "saucepan", "pan", "frying pan",
    "knife", "cutting board", "bowl", "whisk", "spatula", "spoon", "grater",
}


def _missing_appliances(recipe: StructuredRecipe, appliances: list[str]) -> list[str]:
    """Appliances the recipe needs but the household does not have."""
    have = {name.lower() for name in appliances} | BASIC_TOOLS
    missing = [
        name for name in recipe.required_appliances if name.strip().lower() not in have
    ]
    listed = {name.strip().lower() for name in recipe.required_appliances}
    for block in recipe.blocks:
        for step in block.steps:
            options = ACTION_APPLIANCES.get(step.action.value)
            # Only report it if the recipe did not already list one of the options.
            if options and not options & have and not options & listed:
                missing.append(" or ".join(name.title() for name in sorted(options, reverse=True)))
                listed |= options
    return list(dict.fromkeys(missing))


# Diets the backend can check: a recipe tagged with one of these fits the diet (a vegan
# dish is vegetarian). The other diet filters have no tag, so only the AI follows them.
DIET_SATISFIED_BY = {
    "vegan": {"vegan"},
    "vegetarian": {"vegetarian", "vegan"},
    "pescatarian": {"pescatarian", "vegetarian", "vegan"},
    "gluten_free": {"gluten_free"},
    "dairy_free": {"dairy_free", "vegan"},
    "ketogenic": {"keto"},
    "low_carb": {"low_carb", "keto"},
    "high_protein": {"high_protein"},
}


# A member's saved diet (Diets page) under its diet-filter name.
MEMBER_DIET_NAMES = {diet: diet.name.lower() for diet in DietType} | {
    DietType.FODMAP: "low_fodmap",
}
_DIET_FILTERS = set(get_args(DietFilter))


def _with_member_diets(
    payload: RecipeGenerateRequest, member_prefs: dict[str, Any] | None
) -> RecipeGenerateRequest:
    """Add the selected members' saved diets to the request's diet filters, so a member's
    diet counts exactly as if it had been ticked in the form."""
    member_diets = [
        diet
        for member in (member_prefs or {}).get("members", [])
        for diet in member["diets"]
        if diet in _DIET_FILTERS
    ]
    diets = list(dict.fromkeys([*payload.diets, *member_diets]))
    if diets == list(payload.diets):
        return payload
    return payload.model_copy(update={"diets": diets})


def _filter_violation(recipe: StructuredRecipe, payload: RecipeGenerateRequest) -> str | None:
    """Why the recipe breaks one of the checkable generation filters, if it does."""
    tags = {tag.value for tag in recipe.tags}
    for diet in payload.diets:
        if diet in DIET_SATISFIED_BY and not DIET_SATISFIED_BY[diet] & tags:
            return f"is not {diet.replace('_', '-')}"
    if (
        payload.max_prep_minutes is not None
        and recipe.total_prep_minutes > payload.max_prep_minutes
    ):
        return f"takes {recipe.total_prep_minutes} min (limit {payload.max_prep_minutes})"
    return None


def _sanitize_ingredients(
    ingredients: list[RecipeIngredient], inventory: list[dict[str, Any]]
) -> list[RecipeIngredient]:
    """Keep an item_id only if it is really in this household's stock, so the AI can
    never make the app deduct something the household does not have. An item_id that
    is not in stock means the household would have to buy it: it becomes "missing"."""
    names_by_id = {row["item_id"]: row["name"] for row in inventory}
    clean: list[RecipeIngredient] = []
    for ingredient in ingredients:
        if ingredient.item_id is not None and ingredient.item_id not in names_by_id:
            ingredient = ingredient.model_copy(update={"item_id": None, "missing": True})
        elif ingredient.item_id is not None:
            ingredient = ingredient.model_copy(
                update={"name": names_by_id[ingredient.item_id], "missing": False}
            )
        clean.append(ingredient)
    return clean


def _get_accessible_recipe(db: Session, recipe_id: UUID, current_user: User | None) -> Recipe:
    recipe = db.get(Recipe, recipe_id)
    if recipe is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Recipe not found",
        )
    is_owner = current_user is not None and recipe.user_id == current_user.id
    is_household_member = False
    if (
        recipe.is_personal
        and current_user is not None
        and recipe.household_id is not None
    ):
        is_household_member = db.scalar(
            select(HouseholdMember.id).where(
                HouseholdMember.household_id == recipe.household_id,
                HouseholdMember.user_id == current_user.id,
            )
        ) is not None
    is_shared_with_member = (
        recipe.is_personal and recipe.is_household_shared and is_household_member
    )
    if not recipe.is_public and not is_owner and not is_shared_with_member:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have access to this private recipe",
        )
    if recipe.is_household_shared and not is_household_member and not is_owner:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Recipe not found")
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

    diet_rows = db.execute(
        select(UserDiet.user_id, UserDiet.diet_type).where(UserDiet.user_id.in_(member_ids))
    ).all()

    preferred: dict[int, set[str]] = {uid: set() for uid in member_ids}
    restricted: dict[int, set[str]] = {uid: set() for uid in member_ids}
    allergies: dict[int, set[str]] = {uid: set() for uid in member_ids}
    diets: dict[int, set[str]] = {uid: set() for uid in member_ids}

    for user_id, pref, name in item_rows:
        target = preferred if pref == PrefLevel.PREFERRED else restricted
        target[user_id].add(name)
    for user_id, name in allergy_item_rows:
        allergies[user_id].add(name)
    for user_id, label in allergy_label_rows:
        allergies[user_id].add(label)
    for user_id, diet_type in diet_rows:
        try:
            diets[user_id].add(MEMBER_DIET_NAMES[DietType(diet_type)])
        except (ValueError, KeyError):  # a diet code this version does not know
            continue

    members = [
        {
            "name": _display_name(users[uid]),
            "allergies": sorted(allergies[uid]),
            "diets": sorted(diets[uid]),
            "restricted_ingredients": sorted(restricted[uid]),
            "preferred_ingredients": sorted(preferred[uid]),
        }
        for uid in member_ids
        if uid in users
    ]
    return {"members": members} if members else None


def _as_structured_list(raw_result: Any) -> list[StructuredRecipe]:
    """Accept a list of recipes (or a single one, from older generators) and validate it."""
    raw_items = raw_result if isinstance(raw_result, list) else [raw_result]
    try:
        return [
            item if isinstance(item, StructuredRecipe) else StructuredRecipe.model_validate(item)
            for item in raw_items
        ]
    except ValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="The generated recipes were invalid. Your inventory was not changed.",
        ) from exc


TOP_UP_ATTEMPTS = 1  # extra AI calls when fewer than SUGGESTION_COUNT meals are usable


def _describe(dropped: list[tuple[str, str]]) -> str:
    return "; ".join(f"'{title}' {reason}" for title, reason in dropped)


def _screen_suggestions(
    raw_result: Any,
    payload: RecipeGenerateRequest,
    kitchen: dict[str, Any],
    seen_keys: set[str],
    suggestions: list[tuple[StructuredRecipe, list[RecipeIngredient], list[str]]],
    dropped: list[tuple[str, str]],
) -> None:
    """Check the AI's meals against every rule; keep the good ones in ``suggestions``.

    ``seen_keys`` holds banned and already kept titles and grows with each kept meal.
    """
    for structured in _as_structured_list(raw_result):
        title = structured.title
        key = _title_key(title)
        if key in seen_keys:  # repeated or banned meal
            dropped.append((title, "was suggested or cooked recently"))
            continue
        violation = _filter_violation(structured, payload)
        if violation:
            dropped.append((title, violation))
            continue
        missing_appliances = _missing_appliances(structured, kitchen["appliances"])
        if missing_appliances and not payload.allow_missing_appliances:
            dropped.append((title, f"needs {missing_appliances[0]}"))
            continue
        ingredients = _sanitize_ingredients(structured.ingredients, kitchen["inventory"])
        # The user did not allow shopping: a meal that needs missing items is not offered.
        if not payload.allow_missing_ingredients and any(i.missing for i in ingredients):
            dropped.append((title, "needs ingredients you do not have"))
            continue
        seen_keys.add(key)
        suggestions.append((structured, ingredients, missing_appliances))


def generate_and_save_recipes(
    db: Session,
    current_user: User,
    payload: RecipeGenerateRequest,
    generator: RecipeGenerator,
) -> list[RecipeRead]:
    """Suggest up to 3 different meals from the household's storage, appliances and the
    selected members' preferences, and save them as SUGGESTED recipes of one batch.

    Never touches inventory, so a failure (UC E1) or no suggestion (UC A1) leaves it unchanged.
    """
    member_prefs = _build_member_preferences(
        db, current_user, payload.household_id, payload.member_ids
    )
    # From here on the selected members' checkable diets count as diet filters too.
    payload = _with_member_diets(payload, member_prefs)
    household_id = inventory_service.resolve_user_household_id(
        db, current_user, household_id=payload.household_id, allow_none=True
    )
    kitchen = _build_kitchen_context(db, household_id)
    avoid_titles = _titles_to_avoid(db, current_user, household_id)
    context = {
        **kitchen,
        **(member_prefs or {}),
        "allow_missing_ingredients": payload.allow_missing_ingredients,
        "allow_missing_appliances": payload.allow_missing_appliances,
        "diets": list(payload.diets),
        "meal_types": list(payload.meal_types),
        "servings": payload.servings,
        "max_prep_minutes": payload.max_prep_minutes,
        "avoid_titles": avoid_titles,
    }

    release_connection(db)  # nothing is read or written until the AI has answered
    try:
        raw_result = generator.generate(
            payload.prompt, preferences={**context, "count": SUGGESTION_COUNT}
        )
    except NoRecipeSuggestionError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=f"No recipe suggestions are available: {exc} Your inventory was not changed.",
        ) from exc
    except RecipeGenerationError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Recipe suggestions could not be generated: {exc} Your inventory was not changed.",
        ) from exc

    # The AI is told all of the rules, but its answer is checked anyway.
    seen_keys = {_title_key(title) for title in avoid_titles}
    suggestions: list[tuple[StructuredRecipe, list[RecipeIngredient], list[str]]] = []
    dropped: list[tuple[str, str]] = []  # (title, why it was not kept)
    _screen_suggestions(raw_result, payload, kitchen, seen_keys, suggestions, dropped)

    # Fewer than 3 survived (the AI returned fewer, or some broke a filter): ask once
    # more for the rest, telling the AI which meals it already used or got wrong.
    for _ in range(TOP_UP_ATTEMPTS):
        missing_count = SUGGESTION_COUNT - len(suggestions)
        if missing_count <= 0:
            break
        logger.info(
            "Only %d of %d suggestions usable (%s); asking for %d more",
            len(suggestions), SUGGESTION_COUNT, _describe(dropped) or "AI returned fewer",
            missing_count,
        )
        try:
            more = generator.generate(
                payload.prompt,
                preferences={
                    **context,
                    "count": missing_count,
                    "avoid_titles": avoid_titles
                    + [structured.title for structured, _, _ in suggestions]
                    + [title for title, _ in dropped],
                },
            )
        except (NoRecipeSuggestionError, RecipeGenerationError) as exc:
            logger.info("Top-up generation gave nothing: %s", exc)
            break
        _screen_suggestions(more, payload, kitchen, seen_keys, suggestions, dropped)
    del suggestions[SUGGESTION_COUNT:]

    if dropped:
        logger.info("Dropped recipe suggestions: %s", _describe(dropped))
    if not suggestions:
        tips = []
        if payload.diets or payload.meal_types or payload.max_prep_minutes:
            tips.append("using fewer filters")
        if not payload.allow_missing_ingredients:
            tips.append("allowing a few missing ingredients")
        hint = f" Try {' or '.join(tips)}." if tips else " Try again."
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=(
                f"No new recipe suggestions are available ({_describe(dropped) or 'no ideas'})."
                f"{hint} Your inventory was not changed."
            ),
        )

    # "Regenerate": the user's earlier undecided suggestions in this house are replaced.
    previous = db.scalars(
        select(Recipe).where(
            *_scope_filters(Recipe, current_user, household_id),
            Recipe.user_id == current_user.id,
            Recipe.status == RecipeStatus.SUGGESTED,
            Recipe.suggestion_group_id.is_not(None),
        )
    )
    for old in previous:
        db.delete(old)

    group_id = uuid4()
    recipes = [
        Recipe(
            user_id=current_user.id,
            household_id=household_id,
            suggestion_group_id=group_id,
            title=structured.title,
            total_prep_minutes=structured.total_prep_minutes,
            servings=payload.servings,
            tags=[tag.value for tag in structured.tags],
            ingredients=[ingredient.model_dump(mode="json") for ingredient in ingredients],
            required_appliances=list(dict.fromkeys(structured.required_appliances)),
            missing_appliances=missing_appliances,
            blocks=[block.model_dump(mode="json") for block in structured.blocks],
            is_public=payload.is_public,
            status=RecipeStatus.SUGGESTED,
        )
        for structured, ingredients, missing_appliances in suggestions
    ]
    db.add_all(recipes)
    db.add(
        RecipeGeneration(
            household_id=household_id,
            user_id=current_user.id,
            titles=[structured.title for structured, _, _ in suggestions],
            # Same clock as Recipe.decided_at, which the approved-recipe ban compares it with.
            created_at=datetime.now(timezone.utc),
        )
    )
    db.commit()
    for recipe in recipes:
        db.refresh(recipe)
    return [_to_recipe_read(recipe, is_favorite=False) for recipe in recipes]


def create_personal_recipe(
    db: Session,
    current_user: User,
    payload: RecipeCreate,
) -> RecipeRead:
    household_id = (
        inventory_service.resolve_user_household_id(
            db, current_user, household_id=payload.household_id
        )
        if payload.is_household_shared
        else None
    )
    _validate_recipe_ingredient_items(db, payload.ingredients)
    recipe = Recipe(
        user_id=current_user.id,
        household_id=household_id,
        title=payload.title,
        total_prep_minutes=payload.total_prep_minutes,
        servings=payload.servings,
        tags=[tag.value for tag in payload.tags],
        ingredients=[ingredient.model_dump(mode="json") for ingredient in payload.ingredients],
        required_appliances=payload.required_appliances,
        blocks=[block.model_dump(mode="json") for block in payload.blocks],
        is_public=False,
        is_personal=True,
        is_household_shared=payload.is_household_shared,
        status=RecipeStatus.SUGGESTED,
    )
    db.add(recipe)
    db.commit()
    db.refresh(recipe)
    return _to_recipe_read(recipe)


def list_personal_recipes(
    db: Session,
    current_user: User,
    household_id: int | None,
) -> list[RecipeRead]:
    authorized_household_id = (
        inventory_service.resolve_user_household_id(
            db, current_user, household_id=household_id
        )
        if household_id is not None
        else None
    )
    owned_recipes = Recipe.user_id == current_user.id
    if authorized_household_id is None:
        visibility_filter = owned_recipes
    else:
        household_shared_recipes = and_(
            Recipe.household_id == authorized_household_id,
            Recipe.is_household_shared.is_(True),
        )
        visibility_filter = or_(owned_recipes, household_shared_recipes)
    recipes = list(
        db.scalars(
            select(Recipe)
            .where(
                Recipe.is_personal.is_(True),
                visibility_filter,
            )
            .order_by(Recipe.created_at.desc())
        ).all()
    )
    meal_ids = [recipe.meal_id for recipe in recipes]
    favorite_ids = _favorite_meal_ids(db, current_user.id, meal_ids)
    image_urls = _recipe_image_urls(db, meal_ids)
    return [
        _to_recipe_read(
            recipe,
            is_favorite=recipe.meal_id in favorite_ids,
            image_url=image_urls.get(recipe.meal_id),
        )
        for recipe in recipes
    ]


def list_recipes(
    db: Session,
    current_user: User | None,
    tags: list[str] | None = None,
    match_all: bool = False,
    only_mine: bool = False,
    statuses: list[RecipeStatus] | None = None,
    exclude_personal: bool = False,
) -> list[RecipeRead]:
    """List recipes with PostgreSQL GIN-indexed array overlap (&&) or containment (@>).

    ``statuses`` narrows the list to review states: SUGGESTED is the "In progress"
    tab (waiting for approve / reject), APPROVED the cooking history.
    """
    stmt = select(Recipe)
    if statuses:
        stmt = stmt.where(Recipe.status.in_(statuses))
    if exclude_personal:
        stmt = stmt.where(Recipe.is_personal.is_(False))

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

    # Most recently cooked first in the history; undecided recipes have no decided_at.
    stmt = stmt.order_by(Recipe.decided_at.desc().nulls_last(), Recipe.created_at.desc())
    recipes = list(db.scalars(stmt).all())

    meal_ids = [r.meal_id for r in recipes]
    fav_ids = _favorite_meal_ids(
        db,
        current_user.id if current_user else None,
        meal_ids,
    )
    image_urls = _recipe_image_urls(db, meal_ids)
    return [
        _to_recipe_read(
            r,
            is_favorite=(r.meal_id in fav_ids),
            image_url=image_urls.get(r.meal_id),
        )
        for r in recipes
    ]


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
    image_urls = _recipe_image_urls(db, [recipe.meal_id])
    return _to_recipe_read(
        recipe,
        is_favorite=(recipe.meal_id in fav_ids),
        image_url=image_urls.get(recipe.meal_id),
    )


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
    if payload.is_household_shared is not None:
        if not recipe.is_personal:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Only personal recipes can be shared with a household",
            )
        recipe.is_household_shared = payload.is_household_shared
        if payload.is_household_shared:
            recipe.household_id = inventory_service.resolve_user_household_id(
                db, current_user, household_id=payload.household_id
            )
        else:
            recipe.household_id = None

    # A cooked recipe can be edited too: what it took from inventory is recorded in
    # RecipeConsumption, so changing the recipe never changes stock or that record.
    if payload.ingredients is not None:
        _validate_recipe_ingredient_items(db, payload.ingredients)
        recipe.ingredients = [i.model_dump(mode="json") for i in payload.ingredients]

    if payload.title is not None:
        recipe.title = payload.title
    if payload.total_prep_minutes is not None:
        recipe.total_prep_minutes = payload.total_prep_minutes
    if payload.servings is not None:
        recipe.servings = payload.servings
    if payload.tags is not None:
        recipe.tags = [tag.value for tag in payload.tags]
    if payload.required_appliances is not None:
        recipe.required_appliances = payload.required_appliances
    if payload.blocks is not None:
        recipe.blocks = [block.model_dump(mode="json") for block in payload.blocks]
    if payload.is_public is not None:
        recipe.is_public = payload.is_public

    db.commit()
    db.refresh(recipe)
    fav_ids = _favorite_meal_ids(db, current_user.id, [recipe.meal_id])
    image_urls = _recipe_image_urls(db, [recipe.meal_id])
    return _to_recipe_read(
        recipe,
        is_favorite=(recipe.meal_id in fav_ids),
        image_url=image_urls.get(recipe.meal_id),
    )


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
    """Clone an accessible recipe, with its cover photo, into a new editable recipe
    owned by current_user ("Cook again")."""
    source = _get_accessible_recipe(db, recipe_id, current_user)

    forked = Recipe(
        user_id=current_user.id,
        # A fork can be cooked in the forking user's own household.
        household_id=inventory_service.resolve_user_household_id(
            db, current_user, allow_none=True
        ),
        title=source.title,
        total_prep_minutes=source.total_prep_minutes,
        servings=source.servings,
        tags=list(source.tags or []),
        ingredients=copy.deepcopy(source.ingredients or []),
        required_appliances=list(source.required_appliances or []),
        missing_appliances=list(source.missing_appliances or []),
        blocks=copy.deepcopy(source.blocks),
        is_public=False,
        status=RecipeStatus.SUGGESTED,
    )
    db.add(forked)
    db.flush()  # assigns forked.meal_id
    source_image = db.get(RecipeImage, source.meal_id)
    if source_image is not None:  # already moderated when it was uploaded
        db.add(
            RecipeImage(
                recipe_id=forked.meal_id,
                image_data=source_image.image_data,
                mime_type=source_image.mime_type,
                updated_at=datetime.now(timezone.utc),
            )
        )
    db.commit()
    db.refresh(forked)
    image_urls = _recipe_image_urls(db, [forked.meal_id])
    return _to_recipe_read(
        forked, is_favorite=False, image_url=image_urls.get(forked.meal_id)
    )


def list_favorite_meals(db: Session, current_user: User) -> list[RecipeRead]:
    member_households = select(HouseholdMember.household_id).where(
        HouseholdMember.user_id == current_user.id
    )
    stmt = (
        select(Recipe)
        .join(FavoriteMeal, FavoriteMeal.meal_id == Recipe.meal_id)
        .where(
            FavoriteMeal.user_id == current_user.id,
            or_(
                Recipe.is_public.is_(True),
                Recipe.user_id == current_user.id,
                and_(
                    Recipe.is_personal.is_(True),
                    Recipe.is_household_shared.is_(True),
                    Recipe.household_id.in_(member_households),
                ),
            ),
        )
        .order_by(FavoriteMeal.created_at.desc())
    )
    recipes = list(db.scalars(stmt).all())
    image_urls = _recipe_image_urls(db, [r.meal_id for r in recipes])
    return [
        _to_recipe_read(r, is_favorite=True, image_url=image_urls.get(r.meal_id))
        for r in recipes
    ]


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


# ---------- Review: approve / reject (FR-29 – FR-33) ----------

def _decision_household(db: Session, recipe: Recipe, user: User) -> int:
    """Any member of the recipe's household may approve or reject it."""
    if recipe.household_id is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This recipe is not linked to a household, so it cannot be cooked.",
        )
    is_member = db.scalar(
        select(HouseholdMember.id).where(
            HouseholdMember.household_id == recipe.household_id,
            HouseholdMember.user_id == user.id,
        )
    )
    if is_member is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Recipe not found")
    return recipe.household_id


def _line(
    ingredient: RecipeIngredient,
    status_: str,
    *,
    requested: float | None = None,
    unit: str | None = None,
    deducted: float = 0,
    remaining: float | None = None,
) -> DeductionLine:
    return DeductionLine(
        item_id=ingredient.item_id,
        name=ingredient.name,
        requested=ingredient.quantity if requested is None else requested,
        unit=ingredient.unit if unit is None else unit,
        deducted=deducted,
        remaining=remaining,
        status=status_,
    )


def _apply_deductions(db: Session, household_id: int, recipe: Recipe) -> list[DeductionLine]:
    """Take the recipe's ingredients out of inventory.

    Raises before anything is committed, so a failure leaves inventory untouched (FR-33).
    """
    lines: list[DeductionLine] = []
    wanted: dict[int, RecipeIngredient] = {}
    for raw in recipe.ingredients or []:
        ingredient = RecipeIngredient.model_validate(raw)
        if ingredient.missing:  # bought separately, never in stock: nothing to deduct
            lines.append(_line(ingredient, "missing"))
            continue
        if ingredient.item_id is None or ingredient.quantity is None:
            lines.append(_line(ingredient, "untracked"))
            continue
        if ingredient.item_id in wanted:  # the same item listed twice: add them up
            previous = wanted[ingredient.item_id]
            factor = _conversion_factor(ingredient.unit, previous.unit)
            if factor is None:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=(
                        f"'{ingredient.name}' is listed twice with incompatible units. "
                        "Nothing was deducted."
                    ),
                )
            wanted[ingredient.item_id] = previous.model_copy(
                update={"quantity": previous.quantity + ingredient.quantity * factor}
            )
        else:
            wanted[ingredient.item_id] = ingredient

    if not wanted:
        return lines

    entries = {
        entry.item_id: entry
        for entry in db.scalars(
            select(InventoryEntry)
            .where(
                InventoryEntry.household_id == household_id,
                InventoryEntry.item_id.in_(list(wanted)),
            )
            .with_for_update()  # no other request can change these rows until we commit
        )
    }

    for item_id, ingredient in wanted.items():
        entry = entries.get(item_id)
        if entry is None:
            lines.append(_line(ingredient, "not_in_inventory"))
            continue
        if entry.quantity is None:  # tracked only as available / not available (e.g. spices)
            lines.append(_line(ingredient, "availability_only"))
            continue
        if ingredient.unit is None and entry.unit not in COUNT_UNITS:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Choose a unit for '{ingredient.name}' before approving. Nothing was deducted.",
            )
        factor = _conversion_factor(ingredient.unit, entry.unit)
        if factor is None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=(
                    f"'{ingredient.name}' is stored in '{entry.unit}' but the recipe uses "
                    f"'{ingredient.unit}'. Edit the recipe and approve again. Nothing was deducted."
                ),
            )
        needed = round(ingredient.quantity * factor, 3)
        used = min(needed, entry.quantity)
        remaining = round(entry.quantity - used, 3)
        if remaining <= 0:
            # Used up: the item leaves the inventory instead of lingering as "0 eggs".
            # The consumption row below keeps the history (it references the item, not
            # the entry), and the delete is part of the approval's transaction (FR-33).
            remaining = 0
            db.delete(entry)
        else:
            entry.quantity = remaining
        db.add(
            RecipeConsumption(
                meal_id=recipe.meal_id,
                household_id=household_id,
                item_id=item_id,
                quantity=used,
                unit=entry.unit,
            )
        )
        lines.append(
            _line(
                ingredient,
                "deducted" if used >= needed else "partial",
                requested=needed,
                unit=entry.unit,
                deducted=used,
                remaining=remaining,
            )
        )
    return lines


def _recorded_deductions(db: Session, recipe: Recipe) -> list[DeductionLine]:
    rows = db.execute(
        select(RecipeConsumption, Item.name)
        .join(Item, Item.id == RecipeConsumption.item_id)
        .where(RecipeConsumption.meal_id == recipe.meal_id)
    ).all()
    return [
        DeductionLine(
            item_id=row.item_id,
            name=name,
            requested=row.quantity,
            unit=row.unit,
            deducted=row.quantity,
            remaining=None,
            status="deducted",
        )
        for row, name in rows
    ]


def _lock_recipe(db: Session, recipe_id: UUID) -> Recipe:
    recipe = db.scalar(select(Recipe).where(Recipe.meal_id == recipe_id).with_for_update())
    if recipe is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Recipe not found")
    return recipe


def approve_recipe(db: Session, recipe_id: UUID, current_user: User) -> RecipeDecisionResponse:
    """Record the approval and deduct the ingredients exactly once, all or nothing."""
    recipe = _lock_recipe(db, recipe_id)  # a parallel approve waits here until we commit
    household_id = _decision_household(db, recipe, current_user)
    is_favorite = recipe.meal_id in _favorite_meal_ids(db, current_user.id, [recipe.meal_id])
    image_url = _recipe_image_urls(db, [recipe.meal_id]).get(recipe.meal_id)

    if recipe.status == RecipeStatus.APPROVED:  # UC review A3 / FR-32: never deduct twice
        return RecipeDecisionResponse(
            recipe=_to_recipe_read(recipe, is_favorite, image_url=image_url),
            already_processed=True,
            deductions=_recorded_deductions(db, recipe),
        )
    if recipe.status == RecipeStatus.REJECTED:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This recipe was rejected and cannot be approved.",
        )

    try:
        lines = _apply_deductions(db, household_id, recipe)
        now = datetime.now(timezone.utc)
        recipe.status = RecipeStatus.APPROVED
        recipe.decided_by_user_id = current_user.id
        recipe.decided_at = now
        not_chosen_ids = _delete_other_suggestions(db, recipe)
        db.commit()
    except HTTPException:
        db.rollback()
        raise
    except SQLAlchemyError as exc:  # UC review E1 / FR-33
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="The inventory update failed. Nothing was deducted; please try again.",
        ) from exc

    db.refresh(recipe)
    return RecipeDecisionResponse(
        recipe=_to_recipe_read(recipe, is_favorite, image_url=image_url),
        already_processed=False,
        deductions=lines,
        not_chosen_ids=not_chosen_ids,
    )


def _delete_other_suggestions(db: Session, chosen: Recipe) -> list[UUID]:
    """The user picked ``chosen`` out of its batch of suggestions: the other, still
    undecided suggestions of that batch are deleted (their favorites go with them).

    Runs inside the approval's transaction, so it is undone if the approval fails.
    """
    if chosen.suggestion_group_id is None:
        return []
    others = list(
        db.scalars(
            select(Recipe)
            .where(
                Recipe.suggestion_group_id == chosen.suggestion_group_id,
                Recipe.meal_id != chosen.meal_id,
                Recipe.status == RecipeStatus.SUGGESTED,
            )
            .with_for_update()
        )
    )
    deleted_ids = [other.meal_id for other in others]
    for other in others:
        db.delete(other)
    return deleted_ids


def reject_recipe(db: Session, recipe_id: UUID, current_user: User) -> RecipeRead:
    """Record the rejection; inventory is never touched (FR-30, UC review A2)."""
    recipe = _lock_recipe(db, recipe_id)
    _decision_household(db, recipe, current_user)
    if recipe.status == RecipeStatus.APPROVED:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This recipe was already approved and cooked.",
        )
    if recipe.status != RecipeStatus.REJECTED:  # rejecting twice is harmless
        recipe.status = RecipeStatus.REJECTED
        recipe.decided_by_user_id = current_user.id
        recipe.decided_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(recipe)
    is_favorite = recipe.meal_id in _favorite_meal_ids(db, current_user.id, [recipe.meal_id])
    image_url = _recipe_image_urls(db, [recipe.meal_id]).get(recipe.meal_id)
    return _to_recipe_read(recipe, is_favorite, image_url=image_url)


# ---------- Recipe cover photo ----------

_UNSUPPORTED_RECIPE_PHOTO = "Unsupported file type. Upload a JPEG, PNG or WebP photo."
_UNSUITABLE_RECIPE_PHOTO = (
    "This photo isn't suitable for BeeChef. Please choose another one."
)
_RECIPE_MODERATION_UNAVAILABLE = (
    "Photos can't be checked right now. Please try again later."
)


def _read_and_validate_recipe_photo(photo: UploadFile) -> tuple[bytes, str]:
    if photo.content_type not in settings.ALLOWED_IMAGE_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=_UNSUPPORTED_RECIPE_PHOTO,
        )

    max_bytes = settings.MAX_FILE_SIZE_MB * 1024 * 1024
    data = photo.file.read(max_bytes + 1)
    if not data:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="The uploaded photo is empty.",
        )
    if len(data) > max_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail=f"Photo exceeds the {settings.MAX_FILE_SIZE_MB} MB limit.",
        )

    mime_type = sniff_image_type(data)
    if mime_type is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=_UNSUPPORTED_RECIPE_PHOTO,
        )
    return data, mime_type


def _moderate_recipe_photo(
    db: Session, image_data: bytes, mime_type: str, moderator: ImageModerator | None
) -> None:
    if moderator is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=_RECIPE_MODERATION_UNAVAILABLE,
        )
    release_connection(db)
    try:
        is_safe = moderator.is_safe(image_data, mime_type)
    except ImageModerationError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=_RECIPE_MODERATION_UNAVAILABLE,
        ) from exc
    if not is_safe:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=_UNSUITABLE_RECIPE_PHOTO,
        )


def set_recipe_photo(
    db: Session,
    recipe_id: UUID,
    current_user: User,
    photo: UploadFile,
    moderator: ImageModerator | None,
) -> RecipeRead:
    """Attach or replace the cover photo of an owned recipe after safety moderation."""
    recipe = db.get(Recipe, recipe_id)
    if recipe is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Recipe not found")
    if recipe.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the recipe owner can update this recipe's photo",
        )

    image_data, mime_type = _read_and_validate_recipe_photo(photo)
    _moderate_recipe_photo(db, image_data, mime_type, moderator)

    now = datetime.now(timezone.utc)
    existing = db.get(RecipeImage, recipe.meal_id)
    if existing is None:
        existing = RecipeImage(
            recipe_id=recipe.meal_id,
            image_data=image_data,
            mime_type=mime_type,
            updated_at=now,
        )
        db.add(existing)
    else:
        existing.image_data = image_data
        existing.mime_type = mime_type
        existing.updated_at = now

    db.commit()
    db.refresh(existing)
    fav_ids = _favorite_meal_ids(db, current_user.id, [recipe.meal_id])
    return _to_recipe_read(
        recipe,
        is_favorite=(recipe.meal_id in fav_ids),
        image_url=_recipe_photo_url(recipe.meal_id, existing.updated_at),
    )


def delete_recipe_photo(
    db: Session,
    recipe_id: UUID,
    current_user: User,
) -> RecipeRead:
    """Remove the cover photo from an owned recipe."""
    recipe = db.get(Recipe, recipe_id)
    if recipe is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Recipe not found")
    if recipe.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the recipe owner can remove this recipe's photo",
        )

    existing = db.get(RecipeImage, recipe.meal_id)
    if existing is not None:
        db.delete(existing)
        db.commit()

    fav_ids = _favorite_meal_ids(db, current_user.id, [recipe.meal_id])
    return _to_recipe_read(
        recipe,
        is_favorite=(recipe.meal_id in fav_ids),
        image_url=None,
    )


def get_recipe_photo(
    db: Session,
    recipe_id: UUID,
    current_user: User | None,
) -> RecipeImage:
    """Return the cover photo for any recipe the caller is allowed to view."""
    recipe = _get_accessible_recipe(db, recipe_id, current_user)
    image = db.get(RecipeImage, recipe.meal_id)
    if image is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Photo not found")
    return image