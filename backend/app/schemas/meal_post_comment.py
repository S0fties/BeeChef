"""Pydantic schemas for comments on meal posts."""

from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, StringConstraints

from app.models.meal_post_comment import COMMENT_MAX_LENGTH
from app.schemas.meal_post import MealPostAuthor


class CommentCreate(BaseModel):
    body: Annotated[
        str,
        # The pattern refuses the NUL character, which PostgreSQL cannot store.
        StringConstraints(
            strip_whitespace=True,
            min_length=1,
            max_length=COMMENT_MAX_LENGTH,
            pattern=r"^[^\x00]*$",
        ),
    ]


class CommentRead(BaseModel):
    id: int
    body: str
    created_at: datetime
    author: MealPostAuthor
    # True for the comment's writer and for the author of the post.
    can_delete: bool


class CommentPage(BaseModel):
    """One page of a post's comments, newest first.

    Pass ``next_before_id`` as ``before_id`` to get the next page; it is null
    on the last page.
    """

    items: list[CommentRead]
    next_before_id: int | None
