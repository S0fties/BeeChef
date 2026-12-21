"""API tests for showing a shared recipe's own photo on posts.

A recipe can have one cover photo. Posts show it as the recipe card cover,
served through the post so that readers can see it even when the recipe
itself is private. Post photos never stand in for it.
"""

import re
from datetime import datetime, timedelta, timezone

import pytest

from app.main import app
from app.models.recipe import RecipeImage
from app.services.image_moderator import get_image_moderator
from tests.helpers import add_friendship, add_meal_post, add_recipe, register_and_login

POSTS_URL = "/api/v1/posts"

RECIPE_PHOTO = b"\xff\xd8\xff\xe0" + b"recipe" * 8
POST_PHOTO = b"\x89PNG\r\n\x1a\n" + b"post" * 8


@pytest.fixture
def maya(client, db_session):
    """An author whose private recipe has a cover photo."""
    user_id, headers = register_and_login(client, email="maya@example.com")
    recipe = add_recipe(db_session, user_id, is_public=False)
    db_session.add(
        RecipeImage(recipe_id=recipe.meal_id, image_data=RECIPE_PHOTO, mime_type="image/jpeg")
    )
    db_session.commit()
    return user_id, headers, recipe


@pytest.fixture
def omar_headers(client):
    return register_and_login(client, email="omar@example.com")[1]


def recipe_photo_url(item):
    return item["recipe"]["photo_url"]


def only_item(client, headers, url=POSTS_URL):
    [item] = client.get(url, headers=headers).json()["items"]
    return item


def test_feed_links_the_recipe_photo_through_the_post(client, db_session, maya, omar_headers):
    maya_id, _, recipe = maya
    post = add_meal_post(db_session, maya_id, recipe.meal_id)

    url = recipe_photo_url(only_item(client, omar_headers))

    assert re.fullmatch(rf"{POSTS_URL}/{post.id}/recipe-photo\?v=\d+", url)


def test_recipe_without_a_photo_has_none(client, db_session, omar_headers):
    lina_id, _ = register_and_login(client, email="lina@example.com")
    add_meal_post(db_session, lina_id, add_recipe(db_session, lina_id).meal_id)

    assert recipe_photo_url(only_item(client, omar_headers)) is None


def test_post_photos_never_stand_in_for_the_recipe_photo(client, db_session, omar_headers):
    lina_id, _ = register_and_login(client, email="lina@example.com")
    recipe = add_recipe(db_session, lina_id)
    add_meal_post(db_session, lina_id, recipe.meal_id, images=[(POST_PHOTO, "image/png")])

    item = only_item(client, omar_headers)

    assert recipe_photo_url(item) is None
    assert len(item["image_urls"]) == 1


def test_recipe_photo_is_not_one_of_the_post_photos(client, db_session, maya, omar_headers):
    maya_id, _, recipe = maya
    add_meal_post(db_session, maya_id, recipe.meal_id)

    assert only_item(client, omar_headers)["image_urls"] == []


def test_reader_can_load_the_photo_of_a_private_recipe(client, db_session, maya, omar_headers):
    maya_id, _, recipe = maya
    add_meal_post(db_session, maya_id, recipe.meal_id)
    url = recipe_photo_url(only_item(client, omar_headers))

    # The recipe's own photo route refuses a reader of a private recipe...
    own_route = client.get(f"/api/recipes/{recipe.meal_id}/photo", headers=omar_headers)
    assert own_route.status_code in (403, 404)
    # ...but the post shares it.
    response = client.get(url, headers=omar_headers)

    assert response.status_code == 200
    assert response.content == RECIPE_PHOTO
    assert response.headers["content-type"] == "image/jpeg"
    assert response.headers["x-content-type-options"] == "nosniff"
    assert "private" in response.headers["cache-control"]


def test_new_photo_gets_a_new_url(client, db_session, maya, omar_headers):
    maya_id, _, recipe = maya
    add_meal_post(db_session, maya_id, recipe.meal_id)
    before = recipe_photo_url(only_item(client, omar_headers))

    image = db_session.get(RecipeImage, recipe.meal_id)
    image.image_data = RECIPE_PHOTO + b"new"
    image.updated_at = datetime.now(timezone.utc) + timedelta(minutes=5)
    db_session.commit()

    after = recipe_photo_url(only_item(client, omar_headers))
    assert after != before
    assert client.get(after, headers=omar_headers).content == RECIPE_PHOTO + b"new"


def test_photo_url_is_on_every_post_response(client, db_session, maya, omar_headers):
    maya_id, maya_headers, recipe = maya
    omar_id = client.get("/api/v1/auth/me", headers=omar_headers).json()["id"]
    add_friendship(db_session, omar_id, maya_id)
    app.dependency_overrides[get_image_moderator] = lambda: None
    published = client.post(
        POSTS_URL, data={"recipe_id": str(recipe.meal_id)}, headers=maya_headers
    ).json()

    assert recipe_photo_url(published)
    assert recipe_photo_url(only_item(client, maya_headers, f"{POSTS_URL}/mine"))
    assert recipe_photo_url(only_item(client, omar_headers, f"{POSTS_URL}/friends"))
    edited = client.patch(
        f"{POSTS_URL}/{published['id']}", data={"description": "Edited"}, headers=maya_headers
    ).json()
    assert recipe_photo_url(edited) == recipe_photo_url(published)


def test_post_without_a_recipe_photo_returns_404(client, db_session, omar_headers):
    lina_id, _ = register_and_login(client, email="lina@example.com")
    post = add_meal_post(db_session, lina_id, add_recipe(db_session, lina_id).meal_id)

    response = client.get(f"{POSTS_URL}/{post.id}/recipe-photo", headers=omar_headers)

    assert response.status_code == 404


def test_unknown_post_returns_404(client, omar_headers):
    assert client.get(f"{POSTS_URL}/999999/recipe-photo", headers=omar_headers).status_code == 404


def test_recipe_photo_requires_authentication(client, db_session, maya):
    maya_id, _, recipe = maya
    post = add_meal_post(db_session, maya_id, recipe.meal_id)

    assert client.get(f"{POSTS_URL}/{post.id}/recipe-photo").status_code == 401
