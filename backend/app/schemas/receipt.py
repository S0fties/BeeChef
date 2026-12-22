"""Pydantic schemas for receipt scanning (UC-13)."""

from uuid import UUID

from pydantic import BaseModel, Field, field_validator, model_validator

from app.schemas.inventory import InventoryEntryRead


class ReceiptUploadResponse(BaseModel):
    """Returned after a receipt image is validated and stored temporarily."""

    receipt_id: UUID
    expires_in_seconds: int


class ReceiptCandidate(BaseModel):
    """One extracted receipt line shown for review. Nothing is persisted yet.

    ``matched_item_id`` is the catalog item this line was matched to. When it is
    ``None`` no catalog item fits, and the line will not be added unless the user
    links it to a catalog item or adds it as a new item.

    ``is_food`` is False for lines that are not kitchen groceries (detergent, bags, ...).
    They are never matched, and the review screen sets them aside.
    """

    candidate_id: int
    raw_text: str
    extracted_name: str
    is_food: bool = True
    quantity: float | None
    unit: str | None
    matched_item_id: int | None
    matched_item_name: str | None


class ReceiptScanResponse(BaseModel):
    candidates: list[ReceiptCandidate]


# Ingredient categories a new item from a receipt can go in, each with the default
# subcategory the inventory's "Add custom item" uses for it.
NEW_ITEM_CATEGORIES = {
    "FRUIT": "CITRUS",
    "VEGETABLE": "FRUITING_VEGETABLES",
    "GRAIN_LEGUME": "GRAIN",
    "DAIRY_BREAKFAST": "MILK_YOGURT",
    "SPICE_SAUCE": "DRY_SPICE",
    "BAKERY_PANTRY": "BAKERY_BREAD",
    "MEAT": "POULTRY",
}


class ReceiptNewItem(BaseModel):
    """An ingredient the catalog does not have yet, named by the user during review.

    It is created only when the receipt is confirmed, in the same transaction as the
    inventory update, so a cancelled review never leaves a stray catalog item behind.
    """

    name: str = Field(min_length=1, max_length=100)
    category: str

    @field_validator("name")
    @classmethod
    def strip_name(cls, v: str) -> str:
        v = " ".join(v.split())
        if not v:
            raise ValueError("Item name must not be blank")
        return v

    @field_validator("category")
    @classmethod
    def known_category(cls, v: str) -> str:
        v = v.strip().upper().replace(" ", "_")
        if v not in NEW_ITEM_CATEGORIES:
            raise ValueError(f"Category must be one of: {', '.join(NEW_ITEM_CATEGORIES)}")
        return v


class ReceiptConfirmItem(BaseModel):
    """A reviewed candidate that the user chose to add.

    Exactly one of ``item_id`` (an existing catalog ingredient) or ``new_item``
    (an ingredient to add to the catalog) must be given.
    """

    item_id: int | None = None
    new_item: ReceiptNewItem | None = None
    quantity: float | None = Field(default=None, gt=0)
    unit: str | None = Field(default=None, max_length=20)
    location: str | None = Field(default=None, max_length=50)

    @field_validator("unit", "location")
    @classmethod
    def strip_optional(cls, v: str | None) -> str | None:
        if v is None:
            return None
        v = v.strip()
        return v or None

    @model_validator(mode="after")
    def exactly_one_item(self) -> "ReceiptConfirmItem":
        if (self.item_id is None) == (self.new_item is None):
            raise ValueError("Give either item_id or new_item for each receipt item")
        return self


class ReceiptConfirmRequest(BaseModel):
    household_id: int | None = None
    items: list[ReceiptConfirmItem] = Field(default_factory=list, max_length=100)


class ReceiptConfirmResponse(BaseModel):
    added_count: int
    entries: list[InventoryEntryRead]
