"""API tests for the new friend posts badge (FriendNotificationObserver)."""

import pytest
from sqlalchemy import delete

from app.models import MealPost, PostNotification
from app.models.friend_request import FriendRequest, FriendRequestStatus
from tests.helpers import add_friendship, add_recipe, count_rows, register_and_login

POSTS_URL = "/api/v1/posts"
COUNT_URL = f"{POSTS_URL}/friends/unseen-count"
SEEN_URL = f"{POSTS_URL}/friends/seen"


@pytest.fixture
def omar(client):
    """The viewer."""
    return register_and_login(client, email="omar@example.com")


@pytest.fixture
def maya(client):
    """The author."""
    return register_and_login(client, email="maya@example.com")


def publish(client, db_session, author):
    user_id, headers = author
    recipe = add_recipe(db_session, user_id)
    response = client.post(POSTS_URL, data={"recipe_id": str(recipe.meal_id)}, headers=headers)
    assert response.status_code == 201
    return response.json()["id"]


def unseen(client, user):
    response = client.get(COUNT_URL, headers=user[1])
    assert response.status_code == 200
    return response.json()["count"]


@pytest.mark.parametrize("author_sent_the_request", [True, False])
def test_friends_are_told_about_a_new_post(
    client, db_session, omar, maya, author_sent_the_request
):
    pair = (maya[0], omar[0]) if author_sent_the_request else (omar[0], maya[0])
    add_friendship(db_session, *pair)

    publish(client, db_session, maya)
    publish(client, db_session, maya)

    assert unseen(client, omar) == 2
    assert unseen(client, maya) == 0


def test_people_who_are_not_friends_are_not_told(client, db_session, omar, maya):
    lina = register_and_login(client, email="lina@example.com")
    db_session.add(
        FriendRequest(
            requester_user_id=omar[0],
            recipient_user_id=maya[0],
            status=FriendRequestStatus.PENDING,
        )
    )
    db_session.commit()

    publish(client, db_session, maya)

    assert unseen(client, omar) == 0
    assert unseen(client, lina) == 0


def test_seen_clears_only_your_own_badge(client, db_session, omar, maya):
    lina = register_and_login(client, email="lina@example.com")
    add_friendship(db_session, omar[0], maya[0])
    add_friendship(db_session, lina[0], maya[0])
    publish(client, db_session, maya)

    assert client.post(SEEN_URL, headers=omar[1]).status_code == 204

    assert unseen(client, omar) == 0
    assert unseen(client, lina) == 1

    publish(client, db_session, maya)
    assert unseen(client, omar) == 1


def test_a_deleted_post_is_no_longer_counted(client, db_session, omar, maya):
    add_friendship(db_session, omar[0], maya[0])
    post_id = publish(client, db_session, maya)

    client.delete(f"{POSTS_URL}/{post_id}", headers=maya[1])

    assert unseen(client, omar) == 0
    assert count_rows(db_session, MealPost) == 0
    assert count_rows(db_session, PostNotification) == 0


def test_posts_of_a_removed_friend_are_not_counted(client, db_session, omar, maya):
    friendship = add_friendship(db_session, omar[0], maya[0])
    publish(client, db_session, maya)

    db_session.execute(delete(FriendRequest).where(FriendRequest.id == friendship.id))
    db_session.commit()

    assert unseen(client, omar) == 0


def test_both_endpoints_need_a_signed_in_user(client):
    assert client.get(COUNT_URL).status_code == 401
    assert client.post(SEEN_URL).status_code == 401
