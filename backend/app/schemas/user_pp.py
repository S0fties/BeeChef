"""Pydantic schemas for user profile photos."""

from pydantic import BaseModel, ConfigDict


class UserPPRead(BaseModel):
    """Metadata returned after adding or updating a user's profile photo."""

    model_config = ConfigDict(from_attributes=True)

    pp_id: int
    user_id: int
    mime_type: str
    photo_url: str
