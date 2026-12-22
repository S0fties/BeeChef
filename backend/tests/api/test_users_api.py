"""API tests for viewing another user's public profile and their posts."""

import pytest

from tests.helpers import (
    add_friendship,
    add_meal_post,
    add_profile_photo,
    add_recipe,
    register_and_login,
)

USERS_URL = "/api/v1/users"
FRIENDS_URL = "/api/v1/friends"


@pytest.fixture
def maya(client):
    """The person whose profile is viewed."""
    return register_and_login(
        client, email="maya@example.com", name="Maya", surname="Chen"
    )


@pytest.fixture
def omar(client):
    """The viewer; has no household and no friends."""
    return register_and_login(client, email="omar@example.com")


def profile(client, headers, user_id):
    return client.get(f"{USERS_URL}/{user_id}", headers=headers)


def friend_state(client, headers, user_id):
    body = profile(client, headers, user_id).json()
    return body["friend_status"], body["friend_request_id"]


def send_request(client, headers, user_id):
    return client.post(
        f"{FRIENDS_URL}/requests", json={"friend_user_id": user_id}, headers=headers
    ).json()["id"]


def share(db_session, user_id, **extra):
    recipe = add_recipe(db_session, user_id)
    return add_meal_post(db_session, user_id, recipe.meal_id, **extra)


# ---------- profile ----------

def test_profile_shows_only_public_details(client, db_session, maya, omar):
    maya_id, _ = maya
    add_profile_photo(db_session, maya_id)
    share(db_session, maya_id)
    share(db_session, maya_id)
    share(db_session, omar[0])

    response = profile(client, omar[1], maya_id)

    assert response.status_code == 200
    # Spelled out in full: email, diets, allergies and households stay private.
    assert response.json() == {
        "id": maya_id,
        "user_name": "maya",
        "name": "Maya",
        "surname": "Chen",
        "has_photo": True,
        "post_count": 2,
        "friend_status": "none",
        "friend_request_id": None,
    }


def test_own_profile_is_marked_as_self(client, omar):
    assert friend_state(client, omar[1], omar[0]) == ("self", None)


def test_pending_request_looks_different_from_each_side(client, maya, omar):
    request_id = send_request(client, omar[1], maya[0])

    assert friend_state(client, omar[1], maya[0]) == ("request_sent", request_id)
    assert friend_state(client, maya[1], omar[0]) == ("request_received", request_id)


@pytest.mark.parametrize("viewer_sent_it", [True, False])
def test_friends_see_each_other_as_friends(client, db_session, maya, omar, viewer_sent_it):
    pair = (omar[0], maya[0]) if viewer_sent_it else (maya[0], omar[0])
    add_friendship(db_session, *pair)

    assert friend_state(client, omar[1], maya[0]) == ("friends", None)


def test_declined_request_can_be_sent_again(client, maya, omar):
    request_id = send_request(client, omar[1], maya[0])
    client.post(f"{FRIENDS_URL}/requests/{request_id}/decline", headers=maya[1])

    assert friend_state(client, omar[1], maya[0]) == ("none", None)

    again = send_request(client, omar[1], maya[0])
    assert friend_state(client, omar[1], maya[0]) == ("request_sent", again)


def test_other_peoples_friendships_do_not_matter(client, db_session, maya, omar):
    lina_id, _ = register_and_login(client, email="lina@example.com")
    add_friendship(db_session, maya[0], lina_id)
    add_friendship(db_session, omar[0], lina_id)

    assert friend_state(client, omar[1], maya[0]) == ("none", None)


# ---------- posts ----------

def test_posts_are_only_theirs_newest_first_with_paging(client, db_session, maya, omar):
    ids = [share(db_session, maya[0], description=f"Post {n}").id for n in range(3)]
    share(db_session, omar[0])
    url = f"{USERS_URL}/{maya[0]}/posts"

    first = client.get(url, params={"limit": 2}, headers=omar[1]).json()
    last = client.get(
        url, params={"limit": 2, "before_id": first["next_before_id"]}, headers=omar[1]
    ).json()

    assert [post["id"] for post in first["items"]] == [ids[2], ids[1]]
    assert [post["id"] for post in last["items"]] == [ids[0]]
    assert last["next_before_id"] is None


def test_user_without_posts_has_an_empty_page(client, maya, omar):
    response = client.get(f"{USERS_URL}/{maya[0]}/posts", headers=omar[1])

    assert response.json() == {"items": [], "next_before_id": None}


# ---------- errors ----------

def test_unknown_user_is_not_found(client, omar):
    assert profile(client, omar[1], 999_999).status_code == 404
    assert client.get(f"{USERS_URL}/999999/posts", headers=omar[1]).status_code == 404


def test_profiles_require_authentication(client, maya):
    assert client.get(f"{USERS_URL}/{maya[0]}").status_code == 401
    assert client.get(f"{USERS_URL}/{maya[0]}/posts").status_code == 401
