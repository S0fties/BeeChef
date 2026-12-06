"""Pydantic schemas for meal posts."""

from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, ConfigDict, StringConstraints

from app.models.meal_post import DESCRIPTION_MAX_LENGTH, TITLE_MAX_LENGTH

MealPostTitle = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=TITLE_MAX_LENGTH),
]
MealPostDescription = Annotated[
    str,
    StringConstraints(strip_whitespace=True, max_length=DESCRIPTION_MAX_LENGTH),
]


class MealPostAuthor(BaseModel):
    """Public profile of the user who published a post. No email or household."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    user_name: str
    name: str
    surname: str


class MealPostRead(BaseModel):
    id: int
    title: str
    description: str | None
    created_at: datetime
    author: MealPostAuthor
    image_url: str | None
