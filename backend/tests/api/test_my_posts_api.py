"""API tests for the user's own posts (the My posts page).

Own posts are left out of the Global and Friends Feeds, so this is where an
author sees, edits and deletes them. The count backs the Shares number on the
profile.
"""

import pytest

from tests.helpers import add_friendship, add_meal_post, add_recipe, register_and_login

MY_POSTS_URL = "/api/v1/posts/mine"
COUNT_URL = "/api/v1/posts/mine/count"

PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64


@pytest.fixture
def maya(client, db_session):
    user_id, headers = register_and_login(client, email="maya@example.com")
    return user_id, headers, add_recipe(db_session, user_id)


def post_by(db_session, author, **extra):
    user_id, _, recipe = author
    return add_meal_post(db_session, user_id, recipe.meal_id, **extra)


def ids(response):
    return [post["id"] for post in response.json()["items"]]


# ---------- listing ----------

def test_lists_only_the_users_own_posts_newest_first(client, db_session, maya):
    _, headers, _ = maya
    first = post_by(db_session, maya)
    lina_id, _ = register_and_login(client, email="lina@example.com")
    add_friendship(db_session, maya[0], lina_id)
    add_meal_post(db_session, lina_id, add_recipe(db_session, lina_id).meal_id)
    second = post_by(db_session, maya)

    response = client.get(MY_POSTS_URL, headers=headers)

    assert response.status_code == 200
    assert ids(response) == [second.id, first.id]


def test_posts_have_the_same_shape_as_in_the_feeds(client, db_session, maya):
    _, headers, _ = maya
    post = post_by(db_session, maya, description="Sunday lunch", images=[(PNG, "image/png")])
    _, omar_headers = register_and_login(client, email="omar@example.com")
    client.put(f"/api/v1/posts/{post.id}/reaction", json={"reaction": "like"}, headers=headers)

    [mine] = client.get(MY_POSTS_URL, headers=headers).json()["items"]
    [seen_by_omar] = client.get("/api/v1/posts", headers=omar_headers).json()["items"]

    assert mine["description"] == "Sunday lunch"
    assert mine["image_urls"] == seen_by_omar["image_urls"]
    assert mine["reactions"] == {"like_count": 1, "dislike_count": 0, "my_reaction": "like"}
    assert {key: value for key, value in mine.items() if key != "reactions"} == {
        key: value for key, value in seen_by_omar.items() if key != "reactions"
    }


def test_own_posts_are_not_in_either_feed(client, db_session, maya):
    _, headers, _ = maya
    post_by(db_session, maya)

    assert ids(client.get("/api/v1/posts", headers=headers)) == []
    assert ids(client.get("/api/v1/posts/friends", headers=headers)) == []
    assert len(ids(client.get(MY_POSTS_URL, headers=headers))) == 1


def test_empty_list(client):
    _, headers = register_and_login(client, email="omar@example.com")

    assert client.get(MY_POSTS_URL, headers=headers).json() == {
        "items": [],
        "next_before_id": None,
    }


def test_is_paged_with_before_id(client, db_session, maya):
    _, headers, _ = maya
    newest_first = [post_by(db_session, maya).id for _ in range(3)][::-1]

    page1 = client.get(MY_POSTS_URL, params={"limit": 2}, headers=headers).json()
    page2 = client.get(
        MY_POSTS_URL,
        params={"limit": 2, "before_id": page1["next_before_id"]},
        headers=headers,
    ).json()

    assert [post["id"] for post in page1["items"]] == newest_first[:2]
    assert [post["id"] for post in page2["items"]] == newest_first[2:]
    assert page2["next_before_id"] is None


@pytest.mark.parametrize("params", [{"limit": 0}, {"limit": 51}, {"before_id": 0}])
def test_invalid_paging_is_rejected(client, maya, params):
    assert client.get(MY_POSTS_URL, params=params, headers=maya[1]).status_code == 400


# ---------- count ----------

def test_count_is_zero_without_posts(client):
    _, headers = register_and_login(client, email="omar@example.com")

    response = client.get(COUNT_URL, headers=headers)

    assert response.status_code == 200
    assert response.json() == {"count": 0}


def test_count_includes_every_own_post_and_nobody_elses(client, db_session, maya):
    _, headers, _ = maya
    for _ in range(25):  # more than one feed page
        post_by(db_session, maya)
    lina_id, _ = register_and_login(client, email="lina@example.com")
    add_meal_post(db_session, lina_id, add_recipe(db_session, lina_id).meal_id)

    assert client.get(COUNT_URL, headers=headers).json() == {"count": 25}


def test_count_goes_down_when_a_post_is_deleted(client, db_session, maya):
    _, headers, _ = maya
    post = post_by(db_session, maya)
    post_by(db_session, maya)

    assert client.delete(f"/api/v1/posts/{post.id}", headers=headers).status_code == 204
    assert client.get(COUNT_URL, headers=headers).json() == {"count": 1}


@pytest.mark.parametrize("url", [MY_POSTS_URL, COUNT_URL])
def test_requires_authentication(client, url):
    assert client.get(url).status_code == 401
