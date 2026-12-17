"""Pydantic schemas for household shopping lists."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas.item import ItemRead


class ShoppingListEntryCreate(BaseModel):
    item_id: int
    quantity: float | None = Field(default=None, gt=0)
    unit: str | None = Field(default=None, max_length=20)

    @field_validator("unit")
    @classmethod
    def strip_unit(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return value.strip() or None


class ShoppingListEntryUpdate(BaseModel):
    quantity: float | None = Field(default=None, gt=0)
    unit: str | None = Field(default=None, max_length=20)
    is_bought: bool | None = None

    @field_validator("unit")
    @classmethod
    def strip_unit(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return value.strip() or None


class ShoppingListEntryRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    item_id: int
    quantity: float | None
    unit: str | None
    is_bought: bool
    is_manual: bool
    created_at: datetime
    updated_at: datetime
    item: ItemRead


class ShoppingListRead(BaseModel):
    id: int
    household_id: int
    created_at: datetime
    updated_at: datetime
    entries: list[ShoppingListEntryRead]


class ShoppingListCompleteItem(BaseModel):
    entry_id: int
    add_to_inventory: bool = True
    quantity: float | None = Field(default=None, gt=0)
    unit: str | None = Field(default=None, max_length=20)
    location: str | None = Field(default=None, max_length=50)

    @field_validator("unit", "location")
    @classmethod
    def strip_optional_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return value.strip() or None


class ShoppingListCompleteRequest(BaseModel):
    sync_to_inventory: bool = False
    keep_unbought: bool = True
    items: list[ShoppingListCompleteItem] = Field(default_factory=list)


class ShoppingTripItemRead(BaseModel):
    id: int
    item_id: int | None
    item_name: str
    category: str | None
    quantity: float | None
    unit: str | None
    added_to_inventory: bool
    item: ItemRead | None = None


class ShoppingTripRead(BaseModel):
    id: int
    household_id: int
    completed_by_user_id: int | None
    completed_by_name: str | None = None
    synced_to_inventory: bool
    completed_at: datetime
    items: list[ShoppingTripItemRead]


class ShoppingListCompleteResponse(BaseModel):
    trip: ShoppingTripRead
    remaining_list: ShoppingListRead | None
    synced_inventory_count: int
