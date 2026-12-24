"""API request and response schemas for stored recipes and favorite meals."""

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    field_validator,
    model_validator,
)

from app.core.prompt_guard import sanitize_user_prompt
from app.models.recipe import RecipeStatus
from app.schemas.recipe_ai import RecipeBlock, RecipeIngredient, RecipeTag


# Quick filters of the generation form (UI-05). Diet filters are the diets of the Diets
# page (DietType); the backend checks the ones that map to a recipe tag, the AI follows
# the rest. Meal filters only steer the AI.
DietFilter = Literal[
    "vegan",
    "vegetarian",
    "gluten_free",
    "dairy_free",
    "pescatarian",
    "flexitarian",
    "mediterranean",
    "ketogenic",
    "low_carb",
    "high_carb",
    "low_fat",
    "high_protein",
    "paleo",
    "whole30",
    "whole_foods",
    "dash",
    "anti_inflammatory",
    "low_fodmap",
]
MealFilter = Literal[
    "meat",
    "stew",
    "soup",
    "bread_pastry",
    "dessert",
    "breakfast",
    "light",
    "salad",
    "snack",
    "olive_oil",
    "pasta_rice",
    "side_dish",
]


class RecipeGenerateRequest(BaseModel):
    """Payload accepted by POST /api/recipes/generate.

    No text prompt is needed: the backend suggests 3 different meals from the
    household's storage. It sends the household and the members the meals are for;
    the backend loads their stored preferences itself. An empty ``member_ids`` list
    means "no preferences". ``allow_missing_ingredients`` lets the AI suggest dishes
    that need a few ingredients the household would have to buy, and
    ``allow_missing_appliances`` dishes that need an appliance the household lacks.
    """

    prompt: str | None = Field(default=None, max_length=2000)  # optional extra wish
    household_id: int | None = None
    member_ids: list[int] = Field(default_factory=list, max_length=50)
    allow_missing_ingredients: bool = False
    allow_missing_appliances: bool = False
    diets: list[DietFilter] = Field(default_factory=list)  # every meal must fit all of them
    meal_types: list[MealFilter] = Field(default_factory=list)  # every meal fits one of them
    servings: int = Field(default=2, ge=1, le=12)
    max_prep_minutes: int | None = Field(default=None, ge=5, le=600)  # None = any time
    is_public: bool = False

    @field_validator("prompt")
    @classmethod
    def strip_prompt(cls, value: str | None) -> str | None:
        return sanitize_user_prompt(value)

    @field_validator("member_ids", "diets", "meal_types")
    @classmethod
    def dedupe(cls, value: list) -> list:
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
    servings: int | None = Field(default=None, ge=1, le=12)
    tags: list[RecipeTag] | None = None
    required_appliances: list[str] | None = None
    household_id: int | None = None
    is_household_shared: bool | None = None
    # Editing a cooked recipe never changes inventory; only approving deducts stock.
    ingredients: list[RecipeIngredient] | None = Field(default=None, max_length=60)
    blocks: list[RecipeBlock] | None = Field(default=None, min_length=1)
    is_public: bool | None = None

    @model_validator(mode="after")
    def validate_household_sharing(self) -> "RecipeUpdate":
        if self.is_household_shared is True and self.household_id is None:
            raise ValueError("household_id is required when sharing a recipe")
        if self.household_id is not None and self.is_household_shared is not True:
            raise ValueError("is_household_shared must be true when household_id is provided")
        return self


class RecipeCreate(BaseModel):
    """Payload for a manually authored profile-only or household-shared recipe."""

    household_id: int | None = None
    is_household_shared: bool = False
    title: str = Field(min_length=1, max_length=200)
    total_prep_minutes: int = Field(ge=1)
    servings: int = Field(ge=1, le=12)
    tags: list[RecipeTag] = Field(default_factory=list)
    ingredients: list[RecipeIngredient] = Field(default_factory=list, max_length=60)
    required_appliances: list[str] = Field(default_factory=list, max_length=20)
    blocks: list[RecipeBlock] = Field(min_length=1)

    @field_validator("title")
    @classmethod
    def strip_title(cls, value: str) -> str:
        title = value.strip()
        if not title:
            raise ValueError("title must not be blank")
        return title

    @model_validator(mode="after")
    def validate_household_sharing(self) -> "RecipeCreate":
        if self.is_household_shared and self.household_id is None:
            raise ValueError("household_id is required when sharing a recipe")
        if not self.is_household_shared and self.household_id is not None:
            raise ValueError("household_id must be empty for a profile-only recipe")
        return self


class RecipeRead(BaseModel):
    """Serialized recipe returned by recipe endpoints."""

    model_config = ConfigDict(from_attributes=True)

    meal_id: UUID
    user_id: int
    household_id: int | None = None
    suggestion_group_id: UUID | None = None  # the 3 meals suggested together share it
    is_personal: bool = False
    is_household_shared: bool = False
    title: str
    total_prep_minutes: int | None
    servings: int | None = None
    tags: list[str]
    ingredients: list[RecipeIngredient] = Field(default_factory=list)
    required_appliances: list[str] = Field(default_factory=list)
    missing_appliances: list[str] = Field(default_factory=list)  # needed but not owned
    blocks: list[RecipeBlock]
    is_public: bool
    is_favorite: bool = False
    image_url: str | None = None
    status: RecipeStatus = RecipeStatus.SUGGESTED
    decided_at: datetime | None = None
    created_at: datetime


class DeductionLine(BaseModel):
    """What happened to one ingredient when the meal was approved."""

    item_id: int | None
    name: str
    requested: float | None
    unit: str | None
    deducted: float
    remaining: float | None
    status: Literal[
        "deducted", "partial", "not_in_inventory", "availability_only", "untracked", "missing"
    ]


class RecipeDecisionResponse(BaseModel):
    """Result of approving a recipe."""

    recipe: RecipeRead
    already_processed: bool = False  # True when an approval was repeated (UC review A3)
    deductions: list[DeductionLine] = Field(default_factory=list)
    # The other meals of the same suggestion batch, deleted because this one was chosen.
    not_chosen_ids: list[UUID] = Field(default_factory=list)


class FavoriteMealResponse(BaseModel):
    """Response confirming a favorite meal state."""

    meal_id: UUID
    user_id: int
    is_favorite: bool = True