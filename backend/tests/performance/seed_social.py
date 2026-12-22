"""Fill the isolated perf database with realistic social and household data.

Run it after setup_users.py, which creates the test users and their households:

    python tests/performance/seed_social.py

It adds a crowd of authors, friendships, shared households, open invitations,
and a feed whose posts have photos, comments and reactions. The rows are written
straight to the database, because publishing a photo over the API would call the
real AI moderation. The database is not reachable from the host, so the script
sends itself into the backend container and runs there.

Tokens and ids for the Locust scenarios are saved to perf_social.json. Running
it again only refreshes that file (tokens last 24 hours) and removes invitations
that a stopped run left behind, so do that before every run.
"""

from __future__ import annotations

import argparse
import base64
import json
import random
import subprocess
import sys
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from pathlib import Path

PERF_DATABASE = "beechef_perf_db"
PERF_EMAIL_DOMAIN = "@beechef-perf.com"
CROWD_PREFIX = "perf_crowd_"

DISHES = ("Tomato pasta", "Lentil soup", "Chicken rice bowl", "Mushroom risotto",
          "Shakshuka", "Vegetable curry", "Baked salmon", "Stuffed peppers")
INGREDIENTS = ("tomato", "onion", "garlic", "rice", "chicken", "milk", "egg", "olive oil",
               "lentil", "mushroom", "pepper", "butter", "parsley", "carrot")
COMMENTS = ("Looks delicious!", "Made this yesterday, the whole house loved it.",
            "How long did you leave it in the oven?", "Saving this for the weekend.",
            "I used chickpeas instead of chicken and it worked really well.")

# A tiny but valid JPEG, so that browsers can draw the photos.
_JPEG = base64.b64decode(
    "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDABQODxIPDRQSEBIXFRQYHjIhHhwcHj0sLiQySUBMS0dARkVQWnNi"
    "UFVtVkVGZIhlbXd7gYKBTmCNl4x9lnN+gXz/2wBDARUXFx4aHjshITt8U0ZTfHx8fHx8fHx8fHx8fHx8fHx8"
    "fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHz/wAARCAAMABADASIAAhEBAxEB/8QAFQABAQAAAAAA"
    "AAAAAAAAAAAAAwX/xAAWEAEBAQAAAAAAAAAAAAAAAAAAAgH/xAAUAQEAAAAAAAAAAAAAAAAAAAAE/8QAFxEA"
    "AwEAAAAAAAAAAAAAAAAAAAECA//aAAwDAQACEQMRAD8AoTpp0ElkCs0Iqz//2Q=="
)


@dataclass(frozen=True)
class Sizes:
    """How much data to create. Photo sizes follow the ones on the live feed."""

    crowd: int = 150
    posts: int = 400
    photo_kb: tuple[int, int] = (150, 450)
    avatar_kb: tuple[int, int] = (40, 120)


def check_database(name: str | None) -> None:
    if name != PERF_DATABASE:
        raise SystemExit(f"Refusing to seed '{name}': only {PERF_DATABASE} is allowed.")


def _photo(rng: random.Random, kb_range: tuple[int, int]) -> bytes:
    """A drawable JPEG, padded to the size of a real photo with random bytes."""
    size = rng.randint(kb_range[0] * 1024, kb_range[1] * 1024)
    return _JPEG + rng.randbytes(size - len(_JPEG))


def _recipe_content(rng: random.Random) -> dict:
    names = rng.sample(INGREDIENTS, rng.randint(6, 11))
    steps = [
        {
            "step_order": order,
            "action": "stir",
            "target_ingredients": [name],
            "parameters": {"duration_sec": 300},
            "instruction_text": f"Add the {name}, stir well and cook gently for five minutes.",
        }
        for order, name in enumerate(names, start=1)
    ]
    half = len(steps) // 2
    return {
        "title": rng.choice(DISHES),
        "total_prep_minutes": rng.randrange(15, 90, 5),
        "servings": rng.randint(1, 6),
        "tags": ["dinner", "homemade"],
        "ingredients": [
            {"item_id": None, "name": name, "quantity": 100, "unit": "g", "missing": False}
            for name in names
        ],
        "blocks": [
            {"block_id": "prep", "title": "Preparation", "is_assembly": False,
             "steps": steps[:half]},
            {"block_id": "finish", "title": "Finish", "is_assembly": True,
             "steps": steps[half:]},
        ],
    }


def seed(db, sizes: Sizes = Sizes()) -> dict:
    """Create the data in one transaction and return what the scenarios need."""
    from sqlalchemy import func, select

    from app.core.security import create_access_token
    from app.models.household_member import HouseholdMember, HouseholdRole
    from app.models.user import User

    owners = db.execute(
        select(User.id, func.min(HouseholdMember.household_id))
        .join(HouseholdMember, HouseholdMember.user_id == User.id)
        .where(
            User.email.like(f"%{PERF_EMAIL_DOMAIN}"),
            HouseholdMember.role == HouseholdRole.OWNER,
        )
        .group_by(User.id)
        .order_by(User.id)
    ).all()
    # Each user is linked to the next six, in a ring; fewer users would overlap.
    if len(owners) < 8:
        raise SystemExit("At least 8 test users are needed. Run setup_users.py first.")

    if db.scalar(select(User.id).where(User.user_name == f"{CROWD_PREFIX}1")) is None:
        _create_data(db, owners, sizes)
    _reset_invitees(db, owners)
    db.commit()

    return {
        "users": [
            {
                "user_id": user_id,
                "household_id": household_id,
                "token": create_access_token(str(user_id)),
                # A friend who is not in the household and not invited to it.
                "invitee_user_id": _invitee(owners, index),
            }
            for index, (user_id, household_id) in enumerate(owners)
        ]
    }


def _invitee(owners, index: int) -> int:
    return owners[(index + 6) % len(owners)].id


def _reset_invitees(db, owners) -> None:
    """Undo half-finished invitations; the next invitation would get a 409."""
    from sqlalchemy import delete

    from app.models.household_member import HouseholdMember
    from app.models.invitation import Invitation

    for index, (_, household_id) in enumerate(owners):
        for model, user_column in (
            (Invitation, Invitation.invitee_user_id),
            (HouseholdMember, HouseholdMember.user_id),
        ):
            db.execute(
                delete(model).where(
                    model.household_id == household_id,
                    user_column == _invitee(owners, index),
                )
            )


def _create_data(db, owners, sizes: Sizes) -> None:
    from app.models.friend_request import FriendRequest, FriendRequestStatus
    from app.models.household_member import HouseholdMember
    from app.models.invitation import Invitation
    from app.models.meal_post import MealImage, MealPost
    from app.models.meal_post_comment import MealPostComment
    from app.models.meal_post_reaction import MealPostReaction, ReactionType
    from app.models.recipe import Recipe, RecipeStatus
    from app.models.user import User
    from app.models.user_pp import UserPP

    rng = random.Random(104)  # the same data set on every run

    crowd = [
        User(
            email=f"{CROWD_PREFIX}{number}@beechef-crowd.com",
            hashed_password="!",  # nobody signs in with these accounts
            name="Crowd",
            surname=f"User{number}",
            user_name=f"{CROWD_PREFIX}{number}",
        )
        for number in range(1, sizes.crowd + 1)
    ]
    db.add_all(crowd)
    db.flush()
    owner_ids = [owner.id for owner in owners]
    everyone = owner_ids + [user.id for user in crowd]

    for user_id in everyone:
        if rng.random() < 0.7:
            db.add(UserPP(user_id=user_id, photo_data=_photo(rng, sizes.avatar_kb),
                          mime_type="image/jpeg"))

    friendships = set()
    for index, (user_id, household_id) in enumerate(owners):
        following = [owner_ids[(index + step) % len(owners)] for step in range(1, 7)]
        friendships.update(frozenset((user_id, other)) for other in following)
        friendships.update(
            frozenset((user_id, user.id)) for user in rng.sample(crowd, min(8, len(crowd)))
        )
        for member_id in following[:3]:
            db.add(HouseholdMember(user_id=member_id, household_id=household_id))
        for invitee_id in following[3:5]:
            db.add(Invitation(household_id=household_id, invited_by_user_id=user_id,
                              invitee_user_id=invitee_id))
    for pair in sorted(sorted(pair) for pair in friendships):
        db.add(FriendRequest(requester_user_id=pair[0], recipient_user_id=pair[1],
                             status=FriendRequestStatus.ACCEPTED))

    now = datetime.now(timezone.utc)
    for number in range(sizes.posts):
        author_id = rng.choice(everyone)
        # Oldest first, spread over the last 30 days.
        created_at = now - timedelta(days=30) * (1 - number / sizes.posts)
        recipe = Recipe(user_id=author_id, is_public=True, is_personal=True,
                        status=RecipeStatus.APPROVED, created_at=created_at,
                        **_recipe_content(rng))
        db.add(recipe)
        db.flush()
        post = MealPost(author_user_id=author_id, recipe_id=recipe.meal_id,
                        description="Tonight's dinner, recipe below.", created_at=created_at)
        photo_count = rng.choices((0, 1, 2, 3), weights=(30, 45, 15, 10))[0]
        post.images = [
            MealImage(position=position, image_data=_photo(rng, sizes.photo_kb),
                      mime_type="image/jpeg")
            for position in range(photo_count)
        ]
        db.add(post)
        db.flush()

        for user_id in rng.sample(everyone, rng.randint(0, len(everyone) // 3)):
            reaction = ReactionType.LIKE if rng.random() < 0.9 else ReactionType.DISLIKE
            db.add(MealPostReaction(post_id=post.id, user_id=user_id, reaction=reaction))
        # Most posts get a few comments, some get a long thread.
        for _ in range(min(60, int(rng.expovariate(1 / 8)))):
            db.add(MealPostComment(post_id=post.id, user_id=rng.choice(everyone),
                                   body=rng.choice(COMMENTS), created_at=created_at))
        db.flush()


def _run_inside_container() -> None:
    from app import models  # noqa: F401  (registers every model)
    from app.db.session import SessionLocal, engine

    check_database(engine.url.database)
    with SessionLocal() as db:
        print(json.dumps(seed(db)))


def main() -> int:
    parser = argparse.ArgumentParser(description="Seed social data for the perf tests.")
    parser.add_argument("--container", default="beechef_perf_backend")
    parser.add_argument("--inside", action="store_true", help=argparse.SUPPRESS)
    args = parser.parse_args()
    if args.inside:
        _run_inside_container()
        return 0

    here = Path(__file__).resolve()
    result = subprocess.run(
        ["docker", "exec", "-i", args.container, "python", "-", "--inside"],
        input=here.read_bytes(),
        stdout=subprocess.PIPE,
    )
    if result.returncode != 0:
        return result.returncode
    fixture = json.loads(result.stdout)
    output = here.with_name("perf_social.json")
    output.write_text(json.dumps(fixture, indent=2), encoding="utf-8")
    print(f"Social data ready for {len(fixture['users'])} users. Saved {output.name}.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
