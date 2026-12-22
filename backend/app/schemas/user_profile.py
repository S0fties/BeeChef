"""Pydantic schemas for the public profile of a user."""

import enum

from pydantic import BaseModel


class FriendStatus(str, enum.Enum):
    """How the viewer and the profile's owner are connected."""

    SELF = "self"
    NONE = "none"
    REQUEST_SENT = "request_sent"
    REQUEST_RECEIVED = "request_received"
    FRIENDS = "friends"


class UserProfileRead(BaseModel):
    """What any signed-in user may see. No email, diets, allergies or households."""

    id: int
    user_name: str
    name: str
    surname: str
    has_photo: bool
    post_count: int
    friend_status: FriendStatus
    # Set while a request is pending, so it can be cancelled or answered.
    friend_request_id: int | None = None
