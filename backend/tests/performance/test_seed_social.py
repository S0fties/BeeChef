"""Tests for the social data set the performance suite runs against."""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select

from app.core.security import decode_access_token
from app.db.session import get_db
from app.main import app
from app.models.friend_request import FriendRequest, FriendRequestStatus
from app.models.household_member import HouseholdMember
from app.models.invitation import Invitation, InvitationStatus
from app.models.meal_post import MealImage, MealPost
from app.models.meal_post_comment import MealPostComment
from app.models.meal_post_reaction import MealPostReaction
from tests.helpers import add_household, add_invitation, add_member, add_user, count_rows
from tests.performance import seed_social

SMALL = seed_social.Sizes(crowd=12, posts=30, photo_kb=(2, 4), avatar_kb=(1, 2))


@pytest.fixture
def client(db_session):
    app.dependency_overrides[get_db] = lambda: db_session
    yield TestClient(app)
    app.dependency_overrides.clear()


@pytest.fixture
def perf_users(db_session):
    """What setup_users.py leaves behind: users that each own one household."""
    users = []
    for number in range(1, 11):
        user = add_user(
            db_session, f"perf_user_{number}@beechef-perf.com", f"perf_user_{number}"
        )
        add_household(db_session, user.id, name=f"Perf Home {number}")
        users.append(user)
    return users


@pytest.fixture
def auth(perf_users, db_session):
    fixture = seed_social.seed(db_session, SMALL)
    return fixture, [{"Authorization": f"Bearer {u['token']}"} for u in fixture["users"]]


def test_feeds_are_full_for_every_test_user(client, auth):
    _, headers = auth
    for header in headers:
        global_feed = client.get("/api/v1/posts?limit=20", headers=header).json()
        friends_feed = client.get("/api/v1/posts/friends?limit=20", headers=header).json()

        assert len(global_feed["items"]) == 20
        assert global_feed["next_before_id"]
        assert friends_feed["items"]

    post = global_feed["items"][0]
    assert len(post["recipe"]["ingredients"]) >= 6
    assert post["recipe"]["blocks"][0]["steps"]


def test_recipe_list_can_be_opened(client, auth):
    _, headers = auth
    response = client.get("/api/recipes", headers=headers[0])

    assert response.status_code == 200
    assert response.json()


def test_photos_can_be_downloaded(client, db_session, auth):
    _, headers = auth
    image = db_session.scalars(select(MealImage)).first()

    response = client.get(
        f"/api/v1/posts/{image.post_id}/images/{image.id}", headers=headers[0]
    )

    assert response.status_code == 200
    assert response.headers["content-type"] == "image/jpeg"
    assert 2 * 1024 <= len(response.content) <= 4 * 1024


def test_posts_have_photos_comments_and_reactions(db_session, auth):
    assert count_rows(db_session, MealPost) == SMALL.posts
    with_photos = db_session.scalar(select(func.count(func.distinct(MealImage.post_id))))
    # Posts without a photo are normal too.
    assert 0 < with_photos < SMALL.posts
    assert count_rows(db_session, MealPostComment) > SMALL.posts
    assert count_rows(db_session, MealPostReaction) > SMALL.posts


def test_houses_have_members_and_open_invitations(db_session, auth):
    fixture, _ = auth
    for user in fixture["users"]:
        house = user["household_id"]
        members = set(
            db_session.scalars(
                select(HouseholdMember.user_id).where(HouseholdMember.household_id == house)
            )
        )
        invited = set(
            db_session.scalars(
                select(Invitation.invitee_user_id).where(
                    Invitation.household_id == house,
                    Invitation.status == InvitationStatus.PENDING,
                )
            )
        )
        assert user["user_id"] in members
        assert len(members) == 4
        assert len(invited) == 2
        assert not members & invited


def test_every_admin_has_a_friend_left_to_invite(client, auth):
    """The invitation scenario needs a friend who is not a member or invited yet."""
    fixture, headers = auth
    for user, header in zip(fixture["users"], headers):
        response = client.post(
            f"/api/v1/households/{user['household_id']}/invitations",
            json={"friend_user_id": user["invitee_user_id"]},
            headers=header,
        )
        assert response.status_code == 201, response.text


def test_tokens_belong_to_the_test_users(perf_users, auth):
    fixture, _ = auth
    assert [u["user_id"] for u in fixture["users"]] == [u.id for u in perf_users]
    for user in fixture["users"]:
        assert decode_access_token(user["token"])["sub"] == str(user["user_id"])


def test_friendships_are_not_duplicated(db_session, auth):
    pairs = [
        frozenset(pair)
        for pair in db_session.execute(
            select(FriendRequest.requester_user_id, FriendRequest.recipient_user_id).where(
                FriendRequest.status == FriendRequestStatus.ACCEPTED
            )
        )
    ]
    assert len(pairs) == len(set(pairs))


def test_running_twice_adds_nothing(db_session, auth):
    first, _ = auth
    second = seed_social.seed(db_session, SMALL)

    assert count_rows(db_session, MealPost) == SMALL.posts
    assert [u["user_id"] for u in second["users"]] == [u["user_id"] for u in first["users"]]


def test_running_again_clears_what_a_stopped_run_left(client, db_session, auth):
    fixture, headers = auth
    joined, invited = fixture["users"][0], fixture["users"][1]
    add_member(db_session, joined["invitee_user_id"], joined["household_id"])
    add_invitation(
        db_session, invited["household_id"], invited["user_id"], invited["invitee_user_id"]
    )

    seed_social.seed(db_session, SMALL)

    test_every_admin_has_a_friend_left_to_invite(client, (fixture, headers))
    assert count_rows(db_session, HouseholdMember) == 4 * len(fixture["users"])


def test_needs_the_users_of_setup_users_first(db_session):
    with pytest.raises(SystemExit, match="setup_users.py"):
        seed_social.seed(db_session, SMALL)


@pytest.mark.parametrize("database", ["beechef_db", "beechef", "beechef_perf_db_old"])
def test_refuses_any_database_but_the_perf_one(database):
    with pytest.raises(SystemExit, match="beechef_perf_db"):
        seed_social.check_database(database)

    seed_social.check_database("beechef_perf_db")
