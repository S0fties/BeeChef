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
    created_at: datetime
    updated_at: datetime
    item: ItemRead


class ShoppingListRead(BaseModel):
    id: int
    household_id: int
    created_at: datetime
    updated_at: datetime
    entries: list[ShoppingListEntryRead]
