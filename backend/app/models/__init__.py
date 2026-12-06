"""Entry point of the models package.

Every model must be imported here. Importing a model registers its table
on ``Base.metadata``, which is the list of tables that Alembic (migrations)
and the tests use. A model that is not imported here is invisible to them.
"""

from app.models.household import Household
from app.models.household_member import HouseholdMember, HouseholdRole
from app.models.friend_request import FriendRequest, FriendRequestStatus
from app.models.inventory_entry import InventoryEntry
from app.models.invitation import Invitation, InvitationStatus
from app.models.item import Item, ItemType
from app.models.meal_post import MealImage, MealPost
from app.models.user import User
from app.models.preferences import UserAllergyItem, UserAllergyLabel, UserItemPreference


__all__ = [
    "Household",
    "HouseholdMember",
    "HouseholdRole",
    "FriendRequest",
    "FriendRequestStatus",
    "InventoryEntry",
    "Invitation",
    "InvitationStatus",
    "Item",
    "ItemType",
    "MealImage",
    "MealPost",
    "User",
    "UserAllergyItem",
    "UserAllergyLabel",
    "UserItemPreference"
]
