"""Shared helpers for API tests."""

from sqlalchemy import func, select

from app.models.household import Household
from app.models.household_member import HouseholdMember, HouseholdRole
from app.models.friend_request import FriendRequest, FriendRequestStatus
from app.models.invitation import Invitation, InvitationStatus
from app.models.meal_post import MealImage, MealPost
from app.models.recipe import Recipe
from app.models.user import User
from app.models.user_pp import UserPP

PASSWORD = "correct-horse-battery"


def register_and_login(
    client,
    email="owner@example.com",
    password=PASSWORD,
    name="Bee",
    surname="Chef",
    user_name=None,
):
    if user_name is None:
        user_name = email.split("@")[0].replace(".", "_")
    user_id = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": password,
            "name": name,
            "surname": surname,
            "user_name": user_name,
        },
    ).json()["id"]
    token = client.post(
        "/api/v1/auth/login", json={"email": email, "password": password}
    ).json()["access_token"]
    return user_id, {"Authorization": f"Bearer {token}"}


def add_household(
    db_session,
    user_id,
    name="Softies House",
    role=HouseholdRole.OWNER,
) -> Household:
    household = Household(name=name)
    db_session.add(household)
    db_session.flush()
    db_session.add(
        HouseholdMember(user_id=user_id, household_id=household.id, role=role)
    )
    db_session.commit()
    return household


def add_member(
    db_session, user_id, household_id, role=HouseholdRole.MEMBER
) -> None:
    db_session.add(
        HouseholdMember(user_id=user_id, household_id=household_id, role=role)
    )
    db_session.commit()


def add_invitation(
    db_session,
    household_id,
    invited_by_user_id,
    invitee_user_id,
    status=InvitationStatus.PENDING,
) -> Invitation:
    invitation = Invitation(
        household_id=household_id,
        invited_by_user_id=invited_by_user_id,
        invitee_user_id=invitee_user_id,
        status=status,
    )
    db_session.add(invitation)
    db_session.commit()
    return invitation


def count_rows(db_session, model, *conditions) -> int:
    stmt = select(func.count()).select_from(model).where(*conditions)
    return db_session.scalar(stmt)


def add_user(db_session, email, user_name) -> User:
    user = User(
        email=email,
        hashed_password="hash",
        name="Bee",
        surname="Chef",
        user_name=user_name,
    )
    db_session.add(user)
    db_session.commit()
    return user


def add_profile_photo(db_session, user_id, data=b"\x89PNG", mime_type="image/png") -> UserPP:
    photo = UserPP(user_id=user_id, photo_data=data, mime_type=mime_type)
    db_session.add(photo)
    db_session.commit()
    return photo


def add_friendship(db_session, requester_user_id, recipient_user_id) -> FriendRequest:
    request = FriendRequest(
        requester_user_id=requester_user_id,
        recipient_user_id=recipient_user_id,
        status=FriendRequestStatus.ACCEPTED,
    )
    db_session.add(request)
    db_session.commit()
    return request

SAMPLE_BLOCKS = [
    {
        "block_id": "sauce",
        "title": "Tomato sauce",
        "is_assembly": False,
        "steps": [
            {
                "step_order": 1,
                "action": "simmer",
                "target_ingredients": ["tomato"],
                "parameters": {"duration_sec": 600},
                "instruction_text": "Simmer the tomatoes for 10 minutes.",
            }
        ],
    }
]


def add_recipe(db_session, user_id, title="Tomato pasta", is_public=False) -> Recipe:
    recipe = Recipe(
        user_id=user_id,
        title=title,
        total_prep_minutes=25,
        servings=2,
        tags=["quick"],
        blocks=SAMPLE_BLOCKS,
        ingredients=[
            {"item_id": 7, "name": "tomato", "quantity": 3, "unit": "piece", "missing": True}
        ],
        required_appliances=["stove"],
        is_public=is_public,
    )
    db_session.add(recipe)
    db_session.commit()
    return recipe


def add_meal_post(
    db_session, author_user_id, recipe_id, description=None, images=()
) -> MealPost:
    """Insert a post directly. `images` is a list of (bytes, mime_type) pairs."""
    post = MealPost(
        author_user_id=author_user_id,
        recipe_id=recipe_id,
        description=description,
        images=[
            MealImage(position=index, image_data=data, mime_type=mime_type)
            for index, (data, mime_type) in enumerate(images)
        ],
    )
    db_session.add(post)
    db_session.commit()
    return post
