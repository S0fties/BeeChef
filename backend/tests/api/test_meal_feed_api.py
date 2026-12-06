"""API tests for browsing the Global Feed and loading post photos (FR-38, UC-11)."""

import pytest

from tests.helpers import add_household, add_meal_post, register_and_login

POSTS_URL = "/api/v1/posts"

PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64


@pytest.fixture
def maya(client, db_session):
    """A household member who publishes meals."""
    user_id, headers = register_and_login(
        client, email="maya@example.com", name="Maya", surname="Chen"
    )
    household = add_household(db_session, user_id)
    return user_id, headers, household.id


@pytest.fixture
def omar_headers(client):
    """A signed-in user with no household and no friends."""
    _, headers = register_and_login(client, email="omar@example.com")
    return headers


def get_feed(client, headers, **params):
    return client.get(POSTS_URL, params=params, headers=headers)


def feed_ids(response):
    return [post["id"] for post in response.json()["items"]]


# ---------- browsing ----------

def test_another_user_sees_a_published_meal(client, db_session, maya, omar_headers):
    maya_id, _, household_id = maya
    post = add_meal_post(db_session, maya_id, household_id, image=(PNG, "image/png"))

    response = get_feed(client, omar_headers)

    assert response.status_code == 200
    body = response.json()
    assert body["next_before_id"] is None
    assert len(body["items"]) == 1
    item = body["items"][0]
    assert item["created_at"]
    assert {key: value for key, value in item.items() if key != "created_at"} == {
        "id": post.id,
        "title": "Tomato pasta",
        "description": None,
        "author": {
            "id": maya_id,
            "user_name": "maya",
            "name": "Maya",
            "surname": "Chen",
        },
        "image_url": f"{POSTS_URL}/{post.id}/image",
    }


def test_post_without_photo_has_no_image_url(client, db_session, maya, omar_headers):
    maya_id, _, household_id = maya
    add_meal_post(db_session, maya_id, household_id)

    response = get_feed(client, omar_headers)

    assert response.json()["items"][0]["image_url"] is None


def test_feed_lists_newest_posts_first(client, db_session, maya, omar_headers):
    maya_id, _, household_id = maya
    first = add_meal_post(db_session, maya_id, household_id, title="Breakfast")
    second = add_meal_post(db_session, maya_id, household_id, title="Lunch")
    third = add_meal_post(db_session, maya_id, household_id, title="Dinner")

    response = get_feed(client, omar_headers)

    assert feed_ids(response) == [third.id, second.id, first.id]


def test_feed_includes_posts_from_every_user_and_household(
    client, db_session, maya, omar_headers
):
    maya_id, maya_headers, maya_household_id = maya
    lina_id, _ = register_and_login(client, email="lina@example.com")
    lina_household = add_household(db_session, lina_id, name="Lina's Flat")
    maya_post = add_meal_post(db_session, maya_id, maya_household_id)
    lina_post = add_meal_post(db_session, lina_id, lina_household.id)

    # Neither friendship nor shared membership is needed to see a post,
    # and authors also see their own posts in the Global Feed.
    for headers in (omar_headers, maya_headers):
        assert feed_ids(get_feed(client, headers)) == [lina_post.id, maya_post.id]


def test_empty_feed(client, omar_headers):
    response = get_feed(client, omar_headers)

    assert response.status_code == 200
    assert response.json() == {"items": [], "next_before_id": None}


def test_feed_does_not_expose_private_details(client, db_session, maya, omar_headers):
    maya_id, _, household_id = maya
    add_meal_post(db_session, maya_id, household_id)

    post = get_feed(client, omar_headers).json()["items"][0]

    assert "household_id" not in post
    assert "email" not in post["author"]
    assert "hashed_password" not in post["author"]


def test_feed_requires_authentication(client):
    assert get_feed(client, {}).status_code == 401


# ---------- pagination ----------

def test_feed_is_paginated_with_before_id(client, db_session, maya, omar_headers):
    maya_id, _, household_id = maya
    ids = [add_meal_post(db_session, maya_id, household_id).id for _ in range(5)]
    newest_first = ids[::-1]

    page1 = get_feed(client, omar_headers, limit=2)
    assert feed_ids(page1) == newest_first[0:2]
    assert page1.json()["next_before_id"] == newest_first[1]

    page2 = get_feed(client, omar_headers, limit=2, before_id=page1.json()["next_before_id"])
    assert feed_ids(page2) == newest_first[2:4]
    assert page2.json()["next_before_id"] == newest_first[3]

    page3 = get_feed(client, omar_headers, limit=2, before_id=page2.json()["next_before_id"])
    assert feed_ids(page3) == newest_first[4:]
    assert page3.json()["next_before_id"] is None


def test_no_next_page_when_posts_exactly_fill_the_page(
    client, db_session, maya, omar_headers
):
    maya_id, _, household_id = maya
    add_meal_post(db_session, maya_id, household_id)
    add_meal_post(db_session, maya_id, household_id)

    response = get_feed(client, omar_headers, limit=2)

    assert len(response.json()["items"]) == 2
    assert response.json()["next_before_id"] is None


def test_default_page_size_is_twenty(client, db_session, maya, omar_headers):
    maya_id, _, household_id = maya
    for _ in range(21):
        add_meal_post(db_session, maya_id, household_id)

    response = get_feed(client, omar_headers)

    assert len(response.json()["items"]) == 20
    assert response.json()["next_before_id"] is not None


@pytest.mark.parametrize(
    "params",
    [{"limit": 0}, {"limit": 51}, {"before_id": 0}, {"limit": "many"}],
    ids=["zero-limit", "limit-too-big", "zero-before-id", "non-numeric-limit"],
)
def test_invalid_pagination_is_rejected(client, omar_headers, params):
    assert get_feed(client, omar_headers, **params).status_code == 400


# ---------- photos ----------

def test_another_user_can_load_a_post_photo(client, db_session, maya, omar_headers):
    maya_id, _, household_id = maya
    post = add_meal_post(db_session, maya_id, household_id, image=(PNG, "image/png"))

    response = client.get(f"{POSTS_URL}/{post.id}/image", headers=omar_headers)

    assert response.status_code == 200
    assert response.content == PNG
    assert response.headers["content-type"] == "image/png"
    assert response.headers["x-content-type-options"] == "nosniff"
    # Posts cannot be edited, so the browser may keep the photo in its private cache.
    assert "private" in response.headers["cache-control"]


def test_photo_of_a_post_without_one_is_not_found(client, db_session, maya, omar_headers):
    maya_id, _, household_id = maya
    post = add_meal_post(db_session, maya_id, household_id)

    response = client.get(f"{POSTS_URL}/{post.id}/image", headers=omar_headers)

    assert response.status_code == 404


def test_photo_of_an_unknown_post_is_not_found(client, omar_headers):
    response = client.get(f"{POSTS_URL}/999999/image", headers=omar_headers)

    assert response.status_code == 404


def test_photo_requires_authentication(client, db_session, maya):
    maya_id, _, household_id = maya
    post = add_meal_post(db_session, maya_id, household_id, image=(PNG, "image/png"))

    assert client.get(f"{POSTS_URL}/{post.id}/image").status_code == 401
