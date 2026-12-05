"""API request and response schemas for stored recipes and favorite meals."""

from datetime import datetime
from uuid import UUID

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    field_validator,
    model_validator,
)

from app.schemas.recipe_ai import RecipeBlock, RecipeTag


class RecipeGenerateRequest(BaseModel):
    """Payload accepted by POST /api/recipes/generate.

    The client no longer sends tags or raw preferences. It sends the household
    and the members the recipe is for; the backend loads their stored
    preferences itself. An empty ``member_ids`` list means "no preferences".
    """

    prompt: str = Field(min_length=1, max_length=2000)
    household_id: int | None = None
    member_ids: list[int] = Field(default_factory=list, max_length=50)
    is_public: bool = False

    @field_validator("prompt")
    @classmethod
    def strip_prompt(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Prompt must not be empty")
        return cleaned

    @field_validator("member_ids")
    @classmethod
    def dedupe_member_ids(cls, value: list[int]) -> list[int]:
        return list(dict.fromkeys(value))

    @model_validator(mode="after")
    def require_household_for_members(self) -> "RecipeGenerateRequest":
        if self.member_ids and self.household_id is None:
            raise ValueError("household_id is required when member_ids is not empty")
        return self


class RecipeUpdate(BaseModel):
    """Payload for editing an owned or forked modular recipe."""

    title: str | None = Field(default=None, min_length=1, max_length=200)
    total_prep_minutes: int | None = Field(default=None, ge=1)
    tags: list[RecipeTag] | None = None
    blocks: list[RecipeBlock] | None = Field(default=None, min_length=1)
    is_public: bool | None = None


class RecipeRead(BaseModel):
    """Serialized recipe returned by recipe endpoints."""

    model_config = ConfigDict(from_attributes=True)

    meal_id: UUID
    user_id: int
    title: str
    total_prep_minutes: int | None
    tags: list[str]
    blocks: list[RecipeBlock]
    is_public: bool
    is_favorite: bool = False
    created_at: datetime


class FavoriteMealResponse(BaseModel):
    """Response confirming a favorite meal state."""

    meal_id: UUID
    user_id: int
    is_favorite: bool = True