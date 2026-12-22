"""API tests for browsing the Global Feed and loading post photos (FR-38, UC-11)."""

import pytest

from tests.helpers import add_meal_post, add_profile_photo, add_recipe, register_and_login

POSTS_URL = "/api/v1/posts"

PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64
JPEG = b"\xff\xd8\xff\xe0" + b"\x00" * 64


@pytest.fixture
def maya(client, db_session):
    """An author with a private recipe."""
    user_id, headers = register_and_login(
        client, email="maya@example.com", name="Maya", surname="Chen"
    )
    return user_id, headers, add_recipe(db_session, user_id)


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

def test_feed_says_which_authors_have_a_profile_photo(
    client, db_session, maya, omar_headers
):
    maya_id, _, recipe = maya
    lina_id, _ = register_and_login(client, email="lina@example.com")
    lina_recipe = add_recipe(db_session, lina_id)
    add_meal_post(db_session, maya_id, recipe.meal_id)
    add_meal_post(db_session, lina_id, lina_recipe.meal_id)
    add_profile_photo(db_session, maya_id)

    items = get_feed(client, omar_headers).json()["items"]

    assert {item["author"]["id"]: item["author"]["has_photo"] for item in items} == {
        maya_id: True,
        lina_id: False,
    }


def test_my_posts_and_a_new_post_know_the_authors_photo(client, db_session, maya):
    maya_id, headers, recipe = maya
    add_profile_photo(db_session, maya_id)

    published = client.post(POSTS_URL, data={"recipe_id": str(recipe.meal_id)}, headers=headers)
    [mine] = client.get(f"{POSTS_URL}/mine", headers=headers).json()["items"]
    edited = client.patch(
        f"{POSTS_URL}/{mine['id']}", data={"description": "Even better"}, headers=headers
    )

    assert published.json()["author"]["has_photo"] is True
    assert mine["author"]["has_photo"] is True
    assert edited.json()["author"]["has_photo"] is True


def test_another_user_sees_a_published_meal_with_its_recipe(
    client, db_session, maya, omar_headers
):
    maya_id, _, recipe = maya
    post = add_meal_post(
        db_session, maya_id, recipe.meal_id, description="Tonight's dinner"
    )

    response = get_feed(client, omar_headers)

    assert response.status_code == 200
    assert response.json()["next_before_id"] is None
    [item] = response.json()["items"]
    assert item["id"] == post.id
    assert item["description"] == "Tonight's dinner"
    assert item["author"]["user_name"] == "maya"
    assert item["image_urls"] == []
    # The recipe is private, but sharing it in a post lets feed readers open it.
    assert item["recipe"]["meal_id"] == str(recipe.meal_id)
    assert item["recipe"]["title"] == "Tomato pasta"
    assert item["recipe"]["blocks"] == recipe.blocks


def test_feed_lists_photo_urls_in_upload_order(client, db_session, maya, omar_headers):
    maya_id, _, recipe = maya
    post = add_meal_post(
        db_session, maya_id, recipe.meal_id, images=[(PNG, "image/png"), (JPEG, "image/jpeg")]
    )

    [item] = get_feed(client, omar_headers).json()["items"]

    assert item["image_urls"] == [
        f"{POSTS_URL}/{post.id}/images/{image.id}" for image in post.images
    ]


def test_feed_lists_newest_posts_first(client, db_session, maya, omar_headers):
    maya_id, _, recipe = maya
    first = add_meal_post(db_session, maya_id, recipe.meal_id)
    second = add_meal_post(db_session, maya_id, recipe.meal_id)
    third = add_meal_post(db_session, maya_id, recipe.meal_id)

    assert feed_ids(get_feed(client, omar_headers)) == [third.id, second.id, first.id]


def test_feed_includes_every_other_user_but_not_the_viewer(
    client, db_session, maya, omar_headers
):
    maya_id, maya_headers, maya_recipe = maya
    lina_id, lina_headers = register_and_login(client, email="lina@example.com")
    maya_post = add_meal_post(db_session, maya_id, maya_recipe.meal_id)
    lina_post = add_meal_post(db_session, lina_id, add_recipe(db_session, lina_id).meal_id)

    # Your own posts live on the My posts page, not in the feeds.
    assert feed_ids(get_feed(client, omar_headers)) == [lina_post.id, maya_post.id]
    assert feed_ids(get_feed(client, maya_headers)) == [lina_post.id]
    assert feed_ids(get_feed(client, lina_headers)) == [maya_post.id]


def test_empty_feed(client, omar_headers):
    response = get_feed(client, omar_headers)

    assert response.status_code == 200
    assert response.json() == {"items": [], "next_before_id": None}


def test_feed_does_not_expose_private_details(client, db_session, maya, omar_headers):
    maya_id, _, recipe = maya
    add_meal_post(db_session, maya_id, recipe.meal_id)

    [item] = get_feed(client, omar_headers).json()["items"]

    assert "email" not in item["author"]
    assert "hashed_password" not in item["author"]
    for private_field in ("household_id", "is_public", "status", "missing_appliances"):
        assert private_field not in item["recipe"]
    assert item["recipe"]["ingredients"] == [
        {"name": "tomato", "quantity": 3.0, "unit": "piece"}
    ]


def test_feed_requires_authentication(client):
    assert get_feed(client, {}).status_code == 401


# ---------- pagination ----------

def test_feed_is_paginated_with_before_id(client, db_session, maya, omar_headers):
    maya_id, _, recipe = maya
    ids = [add_meal_post(db_session, maya_id, recipe.meal_id).id for _ in range(5)]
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
    maya_id, _, recipe = maya
    add_meal_post(db_session, maya_id, recipe.meal_id)
    add_meal_post(db_session, maya_id, recipe.meal_id)

    response = get_feed(client, omar_headers, limit=2)

    assert len(response.json()["items"]) == 2
    assert response.json()["next_before_id"] is None


def test_default_page_size_is_twenty(client, db_session, maya, omar_headers):
    maya_id, _, recipe = maya
    for _ in range(21):
        add_meal_post(db_session, maya_id, recipe.meal_id)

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
    maya_id, _, recipe = maya
    post = add_meal_post(
        db_session, maya_id, recipe.meal_id, images=[(PNG, "image/png"), (JPEG, "image/jpeg")]
    )
    second = post.images[1]

    response = client.get(f"{POSTS_URL}/{post.id}/images/{second.id}", headers=omar_headers)

    assert response.status_code == 200
    assert response.content == JPEG
    assert response.headers["content-type"] == "image/jpeg"
    assert response.headers["x-content-type-options"] == "nosniff"
    # Posts cannot be edited, so the browser may keep the photo in its private cache.
    assert "private" in response.headers["cache-control"]


def test_photo_must_belong_to_the_post_in_the_url(client, db_session, maya, omar_headers):
    maya_id, _, recipe = maya
    with_photo = add_meal_post(db_session, maya_id, recipe.meal_id, images=[(PNG, "image/png")])
    other = add_meal_post(db_session, maya_id, recipe.meal_id)
    image_id = with_photo.images[0].id

    response = client.get(f"{POSTS_URL}/{other.id}/images/{image_id}", headers=omar_headers)

    assert response.status_code == 404


def test_unknown_photo_is_not_found(client, db_session, maya, omar_headers):
    maya_id, _, recipe = maya
    post = add_meal_post(db_session, maya_id, recipe.meal_id)

    response = client.get(f"{POSTS_URL}/{post.id}/images/999999", headers=omar_headers)

    assert response.status_code == 404


def test_photo_requires_authentication(client, db_session, maya):
    maya_id, _, recipe = maya
    post = add_meal_post(db_session, maya_id, recipe.meal_id, images=[(PNG, "image/png")])

    response = client.get(f"{POSTS_URL}/{post.id}/images/{post.images[0].id}")

    assert response.status_code == 401
