"""Service layer for catalog items and household inventory CRUD operations."""

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.household_member import HouseholdMember, HouseholdRole
from app.models.inventory_entry import InventoryEntry
from app.models.item import Item, ItemType
from app.models.user import User
from app.schemas.inventory import (
    InventoryEntryCreate,
    InventoryEntryRead,
    InventoryEntryUpdate,
)
from app.schemas.item import ItemCreate, ItemRead, ItemUpdate
from app.services import household_service


# ---------- Catalog Item CRUD ----------

def list_catalog_items(
    db: Session,
    *,
    search: str | None = None,
    category: str | None = None,
    subcategory: str | None = None,
    item_type: ItemType | None = None,
    skip: int = 0,
    limit: int = 100,
) -> list[Item]:
    """List catalog items with optional search and taxonomy filters."""
    stmt = select(Item)

    if search and search.strip():
        q = f"%{search.strip()}%"
        stmt = stmt.where(Item.name.ilike(q))

    if category and category.strip():
        stmt = stmt.where(func.upper(Item.category) == category.strip().upper())

    if subcategory and subcategory.strip():
        stmt = stmt.where(func.upper(Item.subcategory) == subcategory.strip().upper())

    if item_type is not None:
        stmt = stmt.where(Item.item_type == item_type)

    stmt = stmt.order_by(Item.name.asc(), Item.id.asc()).offset(skip).limit(limit)
    return list(db.scalars(stmt).all())


def get_catalog_item(db: Session, item_id: int) -> Item:
    """Return a single catalog item by ID or raise 404."""
    item = db.get(Item, item_id)
    if item is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Catalog item not found",
        )
    return item


def next_custom_item_id(db: Session) -> int:
    """Id for a user-created item: above the 5-digit seeded range (99001 and up)."""
    max_id = db.scalar(select(func.max(Item.id))) or 99000
    return max(max_id + 1, 99001)


def create_catalog_item(db: Session, payload: ItemCreate) -> Item:
    """Create a new shared catalog item."""
    existing = db.scalar(
        select(Item).where(func.lower(Item.name) == payload.name.lower())
    )
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Catalog item with this name already exists",
        )

    item = Item(
        id=next_custom_item_id(db),
        name=payload.name,
        item_type=payload.item_type,
        category=payload.category,
        subcategory=payload.subcategory,
        default_unit=None if payload.item_type == ItemType.APPLIANCE else payload.default_unit,
    )
    db.add(item)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Catalog item with this name already exists",
        )
    db.refresh(item)
    return item


def update_catalog_item(db: Session, item_id: int, payload: ItemUpdate) -> Item:
    """Update an existing shared catalog item."""
    item = get_catalog_item(db, item_id)
    updates = payload.model_dump(exclude_unset=True)

    if "name" in updates and updates["name"] is not None:
        conflict = db.scalar(
            select(Item).where(
                func.lower(Item.name) == updates["name"].lower(),
                Item.id != item_id,
            )
        )
        if conflict is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Catalog item with this name already exists",
            )
        item.name = updates["name"]

    if "item_type" in updates and updates["item_type"] is not None:
        item.item_type = updates["item_type"]

    if "category" in updates and updates["category"] is not None:
        item.category = updates["category"]

    if "subcategory" in updates and updates["subcategory"] is not None:
        item.subcategory = updates["subcategory"]

    if "default_unit" in updates:
        item.default_unit = updates["default_unit"]

    if item.item_type == ItemType.APPLIANCE:
        item.default_unit = None

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Catalog item with this name already exists",
        )
    db.refresh(item)
    return item


def delete_catalog_item(
    db: Session, item_id: int, *, user: User | None = None
) -> None:
    """Delete a catalog item if the user is an owner and the item is not in use."""
    item = get_catalog_item(db, item_id)

    if user is not None:
        is_owner = db.scalar(
            select(HouseholdMember.id)
            .where(
                HouseholdMember.user_id == user.id,
                HouseholdMember.role == HouseholdRole.OWNER,
            )
            .limit(1)
        )
        if is_owner is None:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only household owners can delete catalog items",
            )

    in_use = db.scalar(
        select(InventoryEntry.id).where(InventoryEntry.item_id == item_id).limit(1)
    )
    if in_use is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete catalog item because it is used in household inventories",
        )

    db.delete(item)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete catalog item because it is used in household inventories",
        )


# ---------- Household Resolution ----------

def resolve_user_household_id(
    db: Session,
    user: User,
    household_id: int | None = None,
    *,
    allow_none: bool = False,
    required_roles: set[HouseholdRole] | None = None,
) -> int | None:
    """Resolve and authorize a household ID for the authenticated user.

    - If ``household_id`` is explicitly passed and the user is not a member of
      that household, raises **404 Not Found** to avoid leaking household existence.
    - If ``household_id`` is omitted, resolves the user's first household
      membership. If the user has no household membership:
      - returns ``None`` when ``allow_none=True`` (used by ``GET /api/v1/inventory``
        to return ``[]`` without side effects), or
      - raises **404 Not Found** when ``allow_none=False``.
    - If ``required_roles`` is provided and the user's membership role is not in
      ``required_roles``, raises **403 Forbidden**.
    """
    if household_id is not None:
        membership = household_service.get_membership_or_404(db, user, household_id)
    else:
        membership = db.scalar(
            select(HouseholdMember)
            .where(HouseholdMember.user_id == user.id)
            .order_by(HouseholdMember.id.asc())
        )
        if membership is None:
            if allow_none:
                return None
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Household not found",
            )

    if required_roles is not None and membership.role not in required_roles:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Insufficient permissions in this household",
        )

    return membership.household_id


# ---------- Household Inventory CRUD ----------

def _serialize_inventory_entry(entry: InventoryEntry, item: Item) -> InventoryEntryRead:
    return InventoryEntryRead(
        id=entry.id,
        household_id=entry.household_id,
        item_id=entry.item_id,
        is_available=entry.is_available,
        quantity=entry.quantity,
        unit=entry.unit,
        location=entry.location,
        created_at=entry.created_at,
        updated_at=entry.updated_at,
        item=ItemRead.model_validate(item),
    )


def list_inventory_entries(
    db: Session,
    household_id: int,
    *,
    search: str | None = None,
    item_type: ItemType | None = None,
    category: str | None = None,
    location: str | None = None,
    is_available: bool | None = None,
) -> list[InventoryEntryRead]:
    """List inventory entries for a household joined with their catalog Item."""
    stmt = (
        select(InventoryEntry, Item)
        .join(Item, InventoryEntry.item_id == Item.id)
        .where(InventoryEntry.household_id == household_id)
    )

    if search and search.strip():
        q = f"%{search.strip()}%"
        stmt = stmt.where(Item.name.ilike(q))

    if item_type is not None:
        stmt = stmt.where(Item.item_type == item_type)

    if category and category.strip():
        stmt = stmt.where(func.upper(Item.category) == category.strip().upper())

    if location and location.strip():
        stmt = stmt.where(func.lower(InventoryEntry.location) == location.strip().lower())

    if is_available is not None:
        stmt = stmt.where(InventoryEntry.is_available == is_available)

    stmt = stmt.order_by(Item.name.asc(), InventoryEntry.id.asc())
    rows = db.execute(stmt).all()
    return [_serialize_inventory_entry(entry, item) for entry, item in rows]


def get_inventory_entry(
    db: Session, entry_id: int, household_id: int
) -> InventoryEntryRead:
    """Return one inventory entry belonging to the household or raise 404."""
    row = db.execute(
        select(InventoryEntry, Item)
        .join(Item, InventoryEntry.item_id == Item.id)
        .where(
            InventoryEntry.id == entry_id,
            InventoryEntry.household_id == household_id,
        )
    ).first()
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Inventory entry not found",
        )
    entry, item = row
    return _serialize_inventory_entry(entry, item)


def create_inventory_entry(
    db: Session, household_id: int, payload: InventoryEntryCreate
) -> InventoryEntryRead:
    """Create a new household inventory entry."""
    item = get_catalog_item(db, payload.item_id)

    duplicate = db.scalar(
        select(InventoryEntry).where(
            InventoryEntry.household_id == household_id,
            InventoryEntry.item_id == payload.item_id,
        )
    )
    if duplicate is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Item already exists in household inventory",
        )

    if item.item_type == ItemType.APPLIANCE:
        quantity = None
        unit = None
        is_available = payload.is_available
    else:
        quantity = payload.quantity
        if quantity == 0:
            # An ingredient with nothing left is not kept in the inventory.
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Enter an amount above 0 to add this item.",
            )
        unit = payload.unit if quantity is not None else None
        if quantity is not None and unit is None:
            unit = item.default_unit
        is_available = payload.is_available

    entry = InventoryEntry(
        household_id=household_id,
        item_id=item.id,
        is_available=is_available,
        quantity=quantity,
        unit=unit,
        location=payload.location,
    )
    db.add(entry)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Item already exists in household inventory",
        )
    db.refresh(entry)
    return _serialize_inventory_entry(entry, item)


def update_inventory_entry(
    db: Session,
    entry_id: int,
    household_id: int,
    payload: InventoryEntryUpdate,
) -> InventoryEntryRead:
    """Update an existing household inventory entry."""
    row = db.execute(
        select(InventoryEntry, Item)
        .join(Item, InventoryEntry.item_id == Item.id)
        .where(
            InventoryEntry.id == entry_id,
            InventoryEntry.household_id == household_id,
        )
    ).first()
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Inventory entry not found",
        )

    entry, item = row
    updates = payload.model_dump(exclude_unset=True)

    if "location" in updates:
        entry.location = updates["location"]

    if item.item_type == ItemType.APPLIANCE:
        entry.quantity = None
        entry.unit = None
        if "is_available" in updates and updates["is_available"] is not None:
            entry.is_available = updates["is_available"]
    else:
        if "quantity" in updates:
            entry.quantity = updates["quantity"]
            if entry.quantity is None:
                entry.unit = None
            elif "unit" not in updates and entry.unit is None:
                entry.unit = item.default_unit

        if "unit" in updates and entry.quantity is not None:
            entry.unit = updates["unit"] or item.default_unit

        if "is_available" in updates and updates["is_available"] is not None:
            entry.is_available = updates["is_available"]
        elif "quantity" in updates and entry.quantity is not None:
            entry.is_available = entry.quantity > 0

        # Used up (0 or less): the ingredient leaves the inventory instead of showing
        # "0 eggs", the same as when an approved recipe uses it up.
        if "quantity" in updates and entry.quantity is not None and entry.quantity <= 0:
            removed = _serialize_inventory_entry(entry, item).model_copy(
                update={"quantity": 0, "is_available": False, "removed": True}
            )
            db.delete(entry)
            db.commit()
            return removed

    db.commit()
    db.refresh(entry)
    return _serialize_inventory_entry(entry, item)


def delete_inventory_entry(db: Session, entry_id: int, household_id: int) -> None:
    """Delete an inventory entry belonging to the household."""
    entry = db.scalar(
        select(InventoryEntry).where(
            InventoryEntry.id == entry_id,
            InventoryEntry.household_id == household_id,
        )
    )
    if entry is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Inventory entry not found",
        )
    db.delete(entry)
    db.commit()

