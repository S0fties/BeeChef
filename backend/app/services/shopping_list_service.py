"""Service layer for household shopping-list operations."""

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.household import Household
from app.models.inventory_entry import InventoryEntry
from app.models.item import Item, ItemType
from app.models.recipe import Recipe, RecipeStatus
from app.models.shopping_list import ShoppingList, ShoppingListEntry
from app.models.user import User
from app.schemas.item import ItemRead
from app.schemas.shopping_list import (
    ShoppingListEntryCreate,
    ShoppingListEntryRead,
    ShoppingListEntryUpdate,
    ShoppingListRead,
)
from app.services import inventory_service

GRAM_LOW_STOCK_THRESHOLD = 300
KILOGRAM_LOW_STOCK_THRESHOLD = 0.3
MILLILITER_LOW_STOCK_THRESHOLD = 500
LITER_LOW_STOCK_THRESHOLD = 0.5
PIECE_LOW_STOCK_THRESHOLD = 1
PACK_LOW_STOCK_THRESHOLD = 1


def _get_list(db: Session, household_id: int) -> ShoppingList | None:
    return db.scalar(
        select(ShoppingList).where(ShoppingList.household_id == household_id)
    )


def _serialize_entry(
    entry: ShoppingListEntry, item: Item
) -> ShoppingListEntryRead:
    return ShoppingListEntryRead(
        id=entry.id,
        item_id=entry.item_id,
        quantity=entry.quantity,
        unit=entry.unit,
        is_bought=entry.is_bought,
        created_at=entry.created_at,
        updated_at=entry.updated_at,
        item=ItemRead.model_validate(item),
    )


def _serialize_list(db: Session, shopping_list: ShoppingList) -> ShoppingListRead:
    rows = db.execute(
        select(ShoppingListEntry, Item)
        .join(Item, ShoppingListEntry.item_id == Item.id)
        .where(ShoppingListEntry.shopping_list_id == shopping_list.id)
        .order_by(Item.name.asc(), ShoppingListEntry.id.asc())
    ).all()
    return ShoppingListRead(
        id=shopping_list.id,
        household_id=shopping_list.household_id,
        created_at=shopping_list.created_at,
        updated_at=shopping_list.updated_at,
        entries=[_serialize_entry(entry, item) for entry, item in rows],
    )


def _is_low_stock(entry: InventoryEntry | None, item: Item) -> bool:
    if entry is None or not entry.is_available:
        return True
    if entry.quantity is None:
        return False
    if entry.quantity <= 0:
        return True

    unit = (entry.unit or item.default_unit or "").strip().lower()
    if unit == "g":
        return entry.quantity < GRAM_LOW_STOCK_THRESHOLD
    if unit == "kg":
        return entry.quantity < KILOGRAM_LOW_STOCK_THRESHOLD
    if unit == "ml":
        return entry.quantity < MILLILITER_LOW_STOCK_THRESHOLD
    if unit == "l":
        return entry.quantity < LITER_LOW_STOCK_THRESHOLD
    if unit == "piece":
        return entry.quantity <= PIECE_LOW_STOCK_THRESHOLD
    if unit == "pack":
        return entry.quantity <= PACK_LOW_STOCK_THRESHOLD
    return False


def get_shopping_list(
    db: Session, household_id: int
) -> ShoppingListRead | None:
    shopping_list = _get_list(db, household_id)
    return _serialize_list(db, shopping_list) if shopping_list is not None else None


def _lock_household(db: Session, household_id: int) -> None:
    db.scalar(
        select(Household.id)
        .where(Household.id == household_id)
        .with_for_update()
    )


def _get_or_create_list(db: Session, household_id: int) -> ShoppingList:
    _lock_household(db, household_id)
    shopping_list = _get_list(db, household_id)
    if shopping_list is None:
        shopping_list = ShoppingList(household_id=household_id)
        db.add(shopping_list)
        db.flush()
    return shopping_list


def add_shopping_list_entry(
    db: Session,
    household_id: int,
    payload: ShoppingListEntryCreate,
) -> ShoppingListRead:
    item = db.get(Item, payload.item_id)
    if item is None or item.item_type != ItemType.INGREDIENT:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Ingredient not found",
        )

    shopping_list = _get_or_create_list(db, household_id)
    existing = db.scalar(
        select(ShoppingListEntry).where(
            ShoppingListEntry.shopping_list_id == shopping_list.id,
            ShoppingListEntry.item_id == payload.item_id,
        )
    )
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Ingredient already exists in the shopping list",
        )

    db.add(
        ShoppingListEntry(
            shopping_list_id=shopping_list.id,
            item_id=item.id,
            quantity=payload.quantity,
            unit=payload.unit or item.default_unit,
        )
    )
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Ingredient already exists in the shopping list",
        )
    db.refresh(shopping_list)
    return _serialize_list(db, shopping_list)


def update_shopping_list_entry(
    db: Session,
    household_id: int,
    entry_id: int,
    payload: ShoppingListEntryUpdate,
) -> ShoppingListRead:
    _lock_household(db, household_id)
    shopping_list = _get_list(db, household_id)
    entry = (
        db.scalar(
            select(ShoppingListEntry).where(
                ShoppingListEntry.id == entry_id,
                ShoppingListEntry.shopping_list_id == shopping_list.id,
            )
        )
        if shopping_list is not None
        else None
    )
    if entry is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Shopping-list entry not found",
        )

    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        setattr(entry, field, value)
    db.commit()
    db.refresh(shopping_list)
    return _serialize_list(db, shopping_list)


def remove_shopping_list_entry(
    db: Session, household_id: int, entry_id: int
) -> None:
    _lock_household(db, household_id)
    shopping_list = _get_list(db, household_id)
    entry = (
        db.scalar(
            select(ShoppingListEntry).where(
                ShoppingListEntry.id == entry_id,
                ShoppingListEntry.shopping_list_id == shopping_list.id,
            )
        )
        if shopping_list is not None
        else None
    )
    if entry is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Shopping-list entry not found",
        )

    db.delete(entry)
    db.flush()
    remaining = db.scalar(
        select(ShoppingListEntry.id)
        .where(ShoppingListEntry.shopping_list_id == shopping_list.id)
        .limit(1)
    )
    if remaining is None:
        db.delete(shopping_list)
    db.commit()


def clear_shopping_list(db: Session, household_id: int) -> None:
    _lock_household(db, household_id)
    shopping_list = _get_list(db, household_id)
    if shopping_list is None:
        return
    db.delete(shopping_list)
    db.commit()


def generate_shopping_list(
    db: Session, household_id: int
) -> ShoppingListRead | None:
    _lock_household(db, household_id)
    history_recipes = db.scalars(
        select(Recipe).where(
            Recipe.household_id == household_id,
            Recipe.status == RecipeStatus.APPROVED,
        )
    ).all()
    history_item_ids = {
        ingredient["item_id"]
        for recipe in history_recipes
        for ingredient in recipe.ingredients
        if isinstance(ingredient, dict)
        and isinstance(ingredient.get("item_id"), int)
    }
    inventory_rows = db.execute(
        select(InventoryEntry, Item)
        .join(Item, InventoryEntry.item_id == Item.id)
        .where(
            InventoryEntry.household_id == household_id,
            Item.item_type == ItemType.INGREDIENT,
        )
    ).all()
    inventory_by_item_id = {item.id: entry for entry, item in inventory_rows}
    history_item_ids.update(
        item.id
        for entry, item in inventory_rows
        if entry.is_available and entry.quantity is not None and entry.quantity > 0
    )
    candidate_items = (
        list(
            db.scalars(
                select(Item)
                .where(
                    Item.id.in_(history_item_ids),
                    Item.item_type == ItemType.INGREDIENT,
                )
                .order_by(Item.name.asc(), Item.id.asc())
            ).all()
        )
        if history_item_ids
        else []
    )
    items = [
        item
        for item in candidate_items
        if _is_low_stock(inventory_by_item_id.get(item.id), item)
    ]

    shopping_list = _get_list(db, household_id)
    if shopping_list is not None:
        db.query(ShoppingListEntry).filter(
            ShoppingListEntry.shopping_list_id == shopping_list.id
        ).delete(synchronize_session=False)
        if not items:
            db.delete(shopping_list)
            db.commit()
            return None
    elif not items:
        db.commit()
        return None
    else:
        shopping_list = ShoppingList(household_id=household_id)
        db.add(shopping_list)
        db.flush()

    for item in items:
        inventory_entry = inventory_by_item_id.get(item.id)
        stock_unit = (
            inventory_entry.unit
            if inventory_entry is not None and inventory_entry.unit
            else item.default_unit
        )
        normalized_unit = (stock_unit or "").strip().lower()
        if normalized_unit in {"g", "kg"}:
            quantity, unit = 1, "kg"
        elif normalized_unit == "piece":
            quantity, unit = 3, "piece"
        elif normalized_unit in {"ml", "l"}:
            quantity, unit = 1, "l"
        else:
            quantity, unit = 1, "pack"
        db.add(
            ShoppingListEntry(
                shopping_list_id=shopping_list.id,
                item_id=item.id,
                quantity=quantity,
                unit=unit,
            )
        )

    db.commit()
    db.refresh(shopping_list)
    return _serialize_list(db, shopping_list)


def resolve_household_id(
    db: Session, user: User, household_id: int | None, *, allow_none: bool = False
) -> int | None:
    return inventory_service.resolve_user_household_id(
        db, user, household_id=household_id, allow_none=allow_none
    )
