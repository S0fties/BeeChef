"""API tests for the Friends Feed (FR-48, UC-11 A3).

The Friends Feed shows posts from the viewer's accepted friends, newest
first; the viewer's own posts are on the My posts page instead. Friendship is read from accepted
FriendRequest rows in either direction, so pending, declined and removed
friendships never let posts through.
"""

import pytest

from app.models.friend_request import FriendRequest, FriendRequestStatus
from tests.helpers import add_friendship, add_meal_post, add_recipe, register_and_login

FRIENDS_FEED_URL = "/api/v1/posts/friends"

PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64


@pytest.fixture
def omar(client):
    """The viewer."""
    return register_and_login(client, email="omar@example.com")


def make_author(client, db_session, email):
    """A user with a recipe they can share. Returns (user_id, recipe)."""
    user_id, _ = register_and_login(client, email=email)
    return user_id, add_recipe(db_session, user_id)


def post_by(db_session, author, **extra):
    user_id, recipe = author
    return add_meal_post(db_session, user_id, recipe.meal_id, **extra)


def add_request(db_session, requester_id, recipient_id, status):
    db_session.add(
        FriendRequest(
            requester_user_id=requester_id,
            recipient_user_id=recipient_id,
            status=status,
        )
    )
    db_session.commit()


def get_feed(client, headers, **params):
    return client.get(FRIENDS_FEED_URL, params=params, headers=headers)


def feed_ids(response):
    return [post["id"] for post in response.json()["items"]]


# ---------- who is in the feed ----------

def test_shows_posts_of_accepted_friends_in_either_direction(client, db_session, omar):
    omar_id, headers = omar
    maya = make_author(client, db_session, "maya@example.com")
    lina = make_author(client, db_session, "lina@example.com")
    add_friendship(db_session, omar_id, maya[0])  # Omar sent the request
    add_friendship(db_session, lina[0], omar_id)  # Lina sent the request
    maya_post = post_by(db_session, maya)
    lina_post = post_by(db_session, lina)

    response = get_feed(client, headers)

    assert response.status_code == 200
    assert feed_ids(response) == [lina_post.id, maya_post.id]


def test_leaves_out_the_viewers_own_posts(client, db_session, omar):
    omar_id, headers = omar
    post_by(db_session, (omar_id, add_recipe(db_session, omar_id)))

    assert feed_ids(get_feed(client, headers)) == []


def test_leaves_out_users_who_are_not_friends(client, db_session, omar):
    _, headers = omar
    stranger = make_author(client, db_session, "stranger@example.com")
    post_by(db_session, stranger)

    assert feed_ids(get_feed(client, headers)) == []


@pytest.mark.parametrize(
    "status", [FriendRequestStatus.PENDING, FriendRequestStatus.DECLINED]
)
@pytest.mark.parametrize("viewer_sent", [True, False], ids=["sent", "received"])
def test_leaves_out_requests_that_were_not_accepted(
    client, db_session, omar, status, viewer_sent
):
    omar_id, headers = omar
    maya = make_author(client, db_session, "maya@example.com")
    requester, recipient = (omar_id, maya[0]) if viewer_sent else (maya[0], omar_id)
    add_request(db_session, requester, recipient, status)
    post_by(db_session, maya)

    assert feed_ids(get_feed(client, headers)) == []


def test_removing_a_friend_removes_their_posts(client, db_session, omar):
    omar_id, headers = omar
    maya = make_author(client, db_session, "maya@example.com")
    add_friendship(db_session, omar_id, maya[0])
    post_by(db_session, maya)
    assert len(feed_ids(get_feed(client, headers))) == 1

    removed = client.delete(f"/api/v1/friends/{maya[0]}", headers=headers)

    assert removed.status_code == 204
    assert feed_ids(get_feed(client, headers)) == []


def test_friends_of_friends_are_not_included(client, db_session, omar):
    omar_id, headers = omar
    maya = make_author(client, db_session, "maya@example.com")
    lina = make_author(client, db_session, "lina@example.com")
    add_friendship(db_session, omar_id, maya[0])
    add_friendship(db_session, maya[0], lina[0])
    post_by(db_session, lina)

    assert feed_ids(get_feed(client, headers)) == []


def test_each_viewer_gets_their_own_friends(client, db_session, omar):
    omar_id, omar_headers = omar
    maya = make_author(client, db_session, "maya@example.com")
    _, lina_headers = register_and_login(client, email="lina@example.com")
    add_friendship(db_session, omar_id, maya[0])
    maya_post = post_by(db_session, maya)

    assert feed_ids(get_feed(client, omar_headers)) == [maya_post.id]
    assert feed_ids(get_feed(client, lina_headers)) == []


# ---------- shape, order and paging ----------

def test_posts_have_the_same_shape_as_in_the_global_feed(client, db_session, omar):
    omar_id, headers = omar
    maya = make_author(client, db_session, "maya@example.com")
    add_friendship(db_session, omar_id, maya[0])
    post = post_by(db_session, maya, description="Sunday lunch", images=[(PNG, "image/png")])

    [item] = get_feed(client, headers).json()["items"]
    global_item = next(
        entry
        for entry in client.get("/api/v1/posts", headers=headers).json()["items"]
        if entry["id"] == post.id
    )

    assert item == global_item
    assert item["image_urls"] == [f"/api/v1/posts/{post.id}/images/{post.images[0].id}"]


def test_empty_feed(client, omar):
    _, headers = omar

    response = get_feed(client, headers)

    assert response.status_code == 200
    assert response.json() == {"items": [], "next_before_id": None}


def test_is_newest_first_and_paged_with_before_id(client, db_session, omar):
    omar_id, headers = omar
    maya = make_author(client, db_session, "maya@example.com")
    stranger = make_author(client, db_session, "stranger@example.com")
    add_friendship(db_session, omar_id, maya[0])
    friend_posts = []
    for _ in range(3):
        friend_posts.append(post_by(db_session, maya).id)
        post_by(db_session, stranger)  # interleaved posts that must be skipped
    newest_first = friend_posts[::-1]

    page1 = get_feed(client, headers, limit=2)
    assert feed_ids(page1) == newest_first[:2]
    assert page1.json()["next_before_id"] == newest_first[1]

    page2 = get_feed(client, headers, limit=2, before_id=page1.json()["next_before_id"])
    assert feed_ids(page2) == newest_first[2:]
    assert page2.json()["next_before_id"] is None


@pytest.mark.parametrize(
    "params",
    [{"limit": 0}, {"limit": 51}, {"before_id": 0}],
    ids=["zero-limit", "limit-too-big", "zero-before-id"],
)
def test_invalid_paging_is_rejected(client, omar, params):
    _, headers = omar

    assert get_feed(client, headers, **params).status_code == 400


def test_requires_authentication(client):
    assert client.get(FRIENDS_FEED_URL).status_code == 401
