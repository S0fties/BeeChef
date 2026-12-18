"""Service layer for household shopping-list operations."""

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session

from app.models.household import Household
from app.models.inventory_entry import InventoryEntry
from app.models.item import Item, ItemType
from app.models.recipe import Recipe, RecipeStatus
from app.models.shopping_list import (
    ShoppingList,
    ShoppingListEntry,
    ShoppingTrip,
    ShoppingTripItem,
)
from app.models.user import User
from app.schemas.item import ItemRead
from app.schemas.shopping_list import (
    ShoppingListCompleteRequest,
    ShoppingListCompleteResponse,
    ShoppingListEntryCreate,
    ShoppingListEntryRead,
    ShoppingListEntryUpdate,
    ShoppingListRead,
    ShoppingTripItemRead,
    ShoppingTripRead,
)
from app.services import inventory_service

GRAM_LOW_STOCK_THRESHOLD = 300
KILOGRAM_LOW_STOCK_THRESHOLD = 0.3
MILLILITER_LOW_STOCK_THRESHOLD = 500
LITER_LOW_STOCK_THRESHOLD = 0.5
PIECE_LOW_STOCK_THRESHOLD = 1
PACK_LOW_STOCK_THRESHOLD = 1

UNIT_FACTORS = {
    ("kg", "g"): 1000.0,
    ("g", "kg"): 0.001,
    ("l", "ml"): 1000.0,
    ("ml", "l"): 0.001,
}


def _conversion_factor(from_unit: str | None, to_unit: str | None) -> float | None:
    src = (from_unit or "").strip().lower()
    dst = (to_unit or "").strip().lower()
    if not src or not dst or src == dst:
        return 1.0
    return UNIT_FACTORS.get((src, dst))


def _display_user_name(user: User | None) -> str | None:
    if user is None:
        return None
    full = f"{user.name or ''} {user.surname or ''}".strip()
    return full or user.user_name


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
        is_manual=entry.is_manual,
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

    unit = (payload.unit or item.default_unit) if payload.quantity is not None else None
    db.add(
        ShoppingListEntry(
            shopping_list_id=shopping_list.id,
            item_id=item.id,
            quantity=payload.quantity,
            unit=unit,
            is_manual=True,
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

    low_stock_ids = {item.id for item in items}
    shopping_list = _get_list(db, household_id)

    existing_entries: list[ShoppingListEntry] = []
    if shopping_list is not None:
        existing_entries = list(
            db.scalars(
                select(ShoppingListEntry).where(
                    ShoppingListEntry.shopping_list_id == shopping_list.id
                )
            ).all()
        )
        # Smart merge: preserve all manual entries and already-bought entries.
        # Only remove unchecked auto-generated entries that are no longer low stock.
        kept_entries: list[ShoppingListEntry] = []
        for entry in existing_entries:
            if not entry.is_manual and not entry.is_bought and entry.item_id not in low_stock_ids:
                db.delete(entry)
            else:
                kept_entries.append(entry)
        existing_entries = kept_entries

    existing_item_ids = {entry.item_id for entry in existing_entries}
    new_items = [item for item in items if item.id not in existing_item_ids]

    if shopping_list is None:
        if not new_items:
            db.commit()
            return None
        shopping_list = ShoppingList(household_id=household_id)
        db.add(shopping_list)
        db.flush()

    for item in new_items:
        db.add(
            ShoppingListEntry(
                shopping_list_id=shopping_list.id,
                item_id=item.id,
                quantity=None,
                unit=None,
                is_manual=False,
            )
        )

    if not existing_entries and not new_items:
        db.delete(shopping_list)
        db.commit()
        return None

    db.commit()
    db.refresh(shopping_list)
    return _serialize_list(db, shopping_list)


def _serialize_trip(
    trip: ShoppingTrip,
    user: User | None,
    trip_items: list[tuple[ShoppingTripItem, Item | None]],
) -> ShoppingTripRead:
    return ShoppingTripRead(
        id=trip.id,
        household_id=trip.household_id,
        completed_by_user_id=trip.completed_by_user_id,
        completed_by_name=_display_user_name(user),
        synced_to_inventory=trip.synced_to_inventory,
        completed_at=trip.completed_at,
        items=[
            ShoppingTripItemRead(
                id=ti.id,
                item_id=ti.item_id,
                item_name=ti.item_name,
                category=ti.category,
                quantity=ti.quantity,
                unit=ti.unit,
                added_to_inventory=ti.added_to_inventory,
                item=ItemRead.model_validate(item) if item is not None else None,
            )
            for ti, item in trip_items
        ],
    )


def _upsert_inventory_from_purchase(
    db: Session,
    household_id: int,
    item: Item,
    quantity: float | None,
    unit: str | None,
    location: str | None,
) -> None:
    inv_entry = db.scalar(
        select(InventoryEntry).where(
            InventoryEntry.household_id == household_id,
            InventoryEntry.item_id == item.id,
        )
    )
    if quantity is not None:
        resolved_unit = unit or item.default_unit
        if not resolved_unit:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Choose a unit for '{item.name}'.",
            )
    else:
        resolved_unit = None

    if inv_entry is None:
        db.add(
            InventoryEntry(
                household_id=household_id,
                item_id=item.id,
                is_available=True,
                quantity=round(quantity, 3) if quantity is not None else None,
                unit=resolved_unit,
                location=location,
            )
        )
        return

    inv_entry.is_available = True
    if location and not inv_entry.location:
        inv_entry.location = location

    if quantity is not None:
        if inv_entry.quantity is None:
            inv_entry.quantity = round(quantity, 3)
            inv_entry.unit = resolved_unit
        else:
            factor = _conversion_factor(resolved_unit, inv_entry.unit)
            if factor is None:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=(
                        f"'{item.name}' is stored in '{inv_entry.unit}' in your inventory, "
                        f"but you entered '{resolved_unit}'. Change the unit and try again."
                    ),
                )
            inv_entry.quantity = round(inv_entry.quantity + quantity * factor, 3)
    else:
        # Marked as "In stock" without a quantity: if the existing entry was low-stock,
        # clear the low numeric amount so it switches to binary availability and does not
        # immediately trigger low-stock again.
        if _is_low_stock(inv_entry, item):
            inv_entry.quantity = None
            inv_entry.unit = None


def complete_shopping_list(
    db: Session,
    household_id: int,
    user: User,
    payload: ShoppingListCompleteRequest,
) -> ShoppingListCompleteResponse:
    _lock_household(db, household_id)
    shopping_list = _get_list(db, household_id)
    if shopping_list is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="There is no active shopping list to complete.",
        )

    rows = db.execute(
        select(ShoppingListEntry, Item)
        .join(Item, ShoppingListEntry.item_id == Item.id)
        .where(ShoppingListEntry.shopping_list_id == shopping_list.id)
        .order_by(Item.name.asc(), ShoppingListEntry.id.asc())
    ).all()

    bought_rows = [(entry, item) for entry, item in rows if entry.is_bought]
    if not bought_rows:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Mark at least one item as bought before completing the shopping trip.",
        )

    overrides = {cfg.entry_id: cfg for cfg in payload.items}
    synced_count = 0
    created_items: list[tuple[ShoppingTripItem, Item]] = []

    try:
        trip = ShoppingTrip(
            household_id=household_id,
            completed_by_user_id=user.id,
            synced_to_inventory=False,
        )
        db.add(trip)
        db.flush()

        for entry, item in bought_rows:
            cfg = overrides.get(entry.id)
            should_sync = payload.sync_to_inventory and (
                cfg.add_to_inventory if cfg is not None else True
            )
            chosen_qty = cfg.quantity if cfg is not None else entry.quantity
            chosen_unit = (
                (cfg.unit if cfg is not None else entry.unit)
                if chosen_qty is not None
                else None
            )
            chosen_location = cfg.location if cfg is not None else None

            if should_sync:
                _upsert_inventory_from_purchase(
                    db,
                    household_id,
                    item,
                    chosen_qty,
                    chosen_unit,
                    chosen_location,
                )
                synced_count += 1

            trip_item = ShoppingTripItem(
                trip_id=trip.id,
                item_id=item.id,
                item_name=item.name,
                category=item.category,
                quantity=round(chosen_qty, 3) if chosen_qty is not None else None,
                unit=(chosen_unit or item.default_unit) if chosen_qty is not None else None,
                added_to_inventory=should_sync,
            )
            db.add(trip_item)
            created_items.append((trip_item, item))

        trip.synced_to_inventory = synced_count > 0

        has_unbought = len(bought_rows) < len(rows)
        if payload.keep_unbought and has_unbought:
            for entry, _ in bought_rows:
                db.delete(entry)
            keep_list = True
        else:
            db.delete(shopping_list)
            keep_list = False

        db.commit()
    except HTTPException:
        db.rollback()
        raise
    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not complete the shopping trip. Please try again.",
        )

    db.refresh(trip)
    for trip_item, _ in created_items:
        db.refresh(trip_item)

    remaining_list = None
    if keep_list:
        db.refresh(shopping_list)
        remaining_list = _serialize_list(db, shopping_list)

    return ShoppingListCompleteResponse(
        trip=_serialize_trip(trip, user, created_items),
        remaining_list=remaining_list,
        synced_inventory_count=synced_count,
    )


def list_shopping_history(
    db: Session, household_id: int, *, limit: int = 50
) -> list[ShoppingTripRead]:
    trip_rows = db.execute(
        select(ShoppingTrip, User)
        .outerjoin(User, ShoppingTrip.completed_by_user_id == User.id)
        .where(ShoppingTrip.household_id == household_id)
        .order_by(ShoppingTrip.completed_at.desc(), ShoppingTrip.id.desc())
        .limit(limit)
    ).all()
    if not trip_rows:
        return []

    trip_ids = [trip.id for trip, _ in trip_rows]
    item_rows = db.execute(
        select(ShoppingTripItem, Item)
        .outerjoin(Item, ShoppingTripItem.item_id == Item.id)
        .where(ShoppingTripItem.trip_id.in_(trip_ids))
        .order_by(ShoppingTripItem.item_name.asc(), ShoppingTripItem.id.asc())
    ).all()
    items_by_trip: dict[int, list[tuple[ShoppingTripItem, Item | None]]] = {
        tid: [] for tid in trip_ids
    }
    for trip_item, item in item_rows:
        items_by_trip[trip_item.trip_id].append((trip_item, item))

    return [
        _serialize_trip(trip, user, items_by_trip[trip.id])
        for trip, user in trip_rows
    ]


def readd_shopping_trip(
    db: Session, household_id: int, trip_id: int
) -> ShoppingListRead | None:
    _lock_household(db, household_id)
    trip = db.scalar(
        select(ShoppingTrip).where(
            ShoppingTrip.id == trip_id,
            ShoppingTrip.household_id == household_id,
        )
    )
    if trip is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Shopping trip not found",
        )

    valid_items = list(
        db.scalars(
            select(Item)
            .join(ShoppingTripItem, ShoppingTripItem.item_id == Item.id)
            .where(
                ShoppingTripItem.trip_id == trip.id,
                Item.item_type == ItemType.INGREDIENT,
            )
            .order_by(Item.name.asc(), Item.id.asc())
        ).all()
    )
    if not valid_items:
        return get_shopping_list(db, household_id)

    shopping_list = _get_list(db, household_id)
    if shopping_list is None:
        shopping_list = ShoppingList(household_id=household_id)
        db.add(shopping_list)
        db.flush()
        existing_ids: set[int] = set()
    else:
        existing_ids = set(
            db.scalars(
                select(ShoppingListEntry.item_id).where(
                    ShoppingListEntry.shopping_list_id == shopping_list.id
                )
            ).all()
        )

    for item in valid_items:
        if item.id not in existing_ids:
            db.add(
                ShoppingListEntry(
                    shopping_list_id=shopping_list.id,
                    item_id=item.id,
                    quantity=None,
                    unit=None,
                    is_manual=True,
                )
            )
            existing_ids.add(item.id)

    db.commit()
    db.refresh(shopping_list)
    return _serialize_list(db, shopping_list)


def delete_shopping_trip(db: Session, household_id: int, trip_id: int) -> None:
    _lock_household(db, household_id)
    trip = db.scalar(
        select(ShoppingTrip).where(
            ShoppingTrip.id == trip_id,
            ShoppingTrip.household_id == household_id,
        )
    )
    if trip is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Shopping trip not found",
        )
    db.delete(trip)
    db.commit()


def resolve_household_id(
    db: Session, user: User, household_id: int | None, *, allow_none: bool = False
) -> int | None:
    return inventory_service.resolve_user_household_id(
        db, user, household_id=household_id, allow_none=allow_none
    )
