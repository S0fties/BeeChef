"""Pydantic schemas for meal posts."""

from datetime import datetime
from typing import Annotated, Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from app.models.meal_post import DESCRIPTION_MAX_LENGTH
from app.models.meal_post_reaction import ReactionType

MealPostDescription = Annotated[
    str,
    StringConstraints(strip_whitespace=True, max_length=DESCRIPTION_MAX_LENGTH),
]


class MealPostAuthor(BaseModel):
    """Public profile of the user who published a post. No email."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    user_name: str
    name: str
    surname: str
    has_photo: bool = False


class PostRecipeIngredient(BaseModel):
    name: str
    quantity: float | None = None
    unit: str | None = None


class PostRecipe(BaseModel):
    """The part of a recipe that is shared with a post.

    Household, review status and stock details (item_id, missing items or
    appliances) describe the author's kitchen, so they are left out.
    """

    meal_id: UUID
    title: str
    total_prep_minutes: int | None
    servings: int | None
    tags: list[str]
    ingredients: list[PostRecipeIngredient]
    required_appliances: list[str]
    blocks: list[dict[str, Any]]
    # The recipe's own cover photo, served through the post; null if it has none.
    photo_url: str | None = None


class PostReactions(BaseModel):
    """Like and dislike counts of a post, and the viewer's own reaction."""

    like_count: int = 0
    dislike_count: int = 0
    my_reaction: ReactionType | None = None


class ReactionUpdate(BaseModel):
    reaction: ReactionType


class MealPostRead(BaseModel):
    id: int
    description: str | None
    created_at: datetime
    author: MealPostAuthor
    recipe: PostRecipe
    image_urls: list[str]
    reactions: PostReactions = Field(default_factory=PostReactions)
    comment_count: int = 0


class MealPostCount(BaseModel):
    count: int


class MealFeedPage(BaseModel):
    """One page of a feed, newest first.

    Pass ``next_before_id`` as ``before_id`` to get the next page; it is null
    on the last page.
    """

    items: list[MealPostRead]
    next_before_id: int | None
