"""API tests for uploading, reading, replacing, and deleting recipe card cover photos."""

import uuid

import pytest

from app.core.config import settings
from app.main import app
from app.models.recipe import RecipeImage
from app.services.image_moderator import ImageModerationError, get_image_moderator
from tests.helpers import add_recipe, count_rows, register_and_login

PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64
JPEG = b"\xff\xd8\xff\xe0" + b"\x00" * 64
WEBP = b"RIFF\x00\x00\x00\x00WEBPVP8 " + b"\x00" * 64


class FakeModerator:
    """Stands in for Gemini; records every photo it was asked about."""

    def __init__(self, unsafe=(), error=None):
        self.unsafe = set(unsafe)
        self.error = error
        self.checked = []

    def is_safe(self, image_bytes, mime_type):
        self.checked.append((image_bytes, mime_type))
        if self.error:
            raise self.error
        return image_bytes not in self.unsafe


def use_moderator(moderator):
    app.dependency_overrides[get_image_moderator] = lambda: moderator
    return moderator


@pytest.fixture(autouse=True)
def moderator(client):
    return use_moderator(FakeModerator())


@pytest.fixture
def owner(client):
    return register_and_login(
        client, email="owner@example.com", name="Ada", surname="Chef"
    )


@pytest.fixture
def other_user(client):
    return register_and_login(
        client, email="other@example.com", name="Sam", surname="Cook"
    )


def upload_photo(client, headers, recipe_id, filename, data, content_type):
    return client.put(
        f"/api/recipes/{recipe_id}/photo",
        files={"file": (filename, data, content_type)},
        headers=headers,
    )


def test_owner_can_upload_read_replace_and_delete_recipe_photo(
    client, db_session, owner, moderator
):
    user_id, headers = owner
    recipe = add_recipe(db_session, user_id, title="Mercimek Corbasi")

    # Upload initial JPEG photo
    res = upload_photo(client, headers, recipe.meal_id, "soup.jpg", JPEG, "image/jpeg")
    assert res.status_code == 200
    body = res.json()
    assert body["image_url"] is not None
    assert body["image_url"].startswith(f"/api/recipes/{recipe.meal_id}/photo?v=")
    assert len(moderator.checked) == 1
    assert count_rows(db_session, RecipeImage) == 1

    # Fetch photo bytes
    img_res = client.get(body["image_url"], headers=headers)
    assert img_res.status_code == 200
    assert img_res.content == JPEG
    assert img_res.headers["content-type"] == "image/jpeg"
    assert img_res.headers["x-content-type-options"] == "nosniff"

    # List endpoint exposes image_url
    list_res = client.get("/api/recipes?only_mine=true", headers=headers)
    assert list_res.status_code == 200
    assert list_res.json()[0]["image_url"] == body["image_url"]

    # Replace with PNG photo
    replace_res = upload_photo(
        client, headers, recipe.meal_id, "soup.png", PNG, "image/png"
    )
    assert replace_res.status_code == 200
    replaced_url = replace_res.json()["image_url"]
    assert count_rows(db_session, RecipeImage) == 1

    img_res2 = client.get(replaced_url, headers=headers)
    assert img_res2.status_code == 200
    assert img_res2.content == PNG
    assert img_res2.headers["content-type"] == "image/png"

    # Delete photo
    del_res = client.delete(f"/api/recipes/{recipe.meal_id}/photo", headers=headers)
    assert del_res.status_code == 200
    assert del_res.json()["image_url"] is None
    assert count_rows(db_session, RecipeImage) == 0

    # Subsequent GET returns 404
    missing_res = client.get(f"/api/recipes/{recipe.meal_id}/photo", headers=headers)
    assert missing_res.status_code == 404


def test_webp_photo_is_accepted(client, db_session, owner):
    user_id, headers = owner
    recipe = add_recipe(db_session, user_id)

    res = upload_photo(client, headers, recipe.meal_id, "dish.webp", WEBP, "image/webp")
    assert res.status_code == 200
    img_res = client.get(res.json()["image_url"], headers=headers)
    assert img_res.status_code == 200
    assert img_res.headers["content-type"] == "image/webp"


def test_non_owner_cannot_upload_delete_or_view_private_recipe_photo(
    client, db_session, owner, other_user
):
    owner_id, owner_headers = owner
    _, other_headers = other_user
    private_recipe = add_recipe(db_session, owner_id, is_public=False)

    # Non-owner cannot upload
    res = upload_photo(
        client, other_headers, private_recipe.meal_id, "x.jpg", JPEG, "image/jpeg"
    )
    assert res.status_code == 403

    # Owner uploads photo
    up = upload_photo(
        client, owner_headers, private_recipe.meal_id, "x.jpg", JPEG, "image/jpeg"
    )
    assert up.status_code == 200

    # Non-owner cannot view private recipe photo
    get_res = client.get(
        f"/api/recipes/{private_recipe.meal_id}/photo", headers=other_headers
    )
    assert get_res.status_code == 403

    # Non-owner cannot delete
    del_res = client.delete(
        f"/api/recipes/{private_recipe.meal_id}/photo", headers=other_headers
    )
    assert del_res.status_code == 403


def test_public_recipe_photo_is_readable_by_other_users(
    client, db_session, owner, other_user
):
    owner_id, owner_headers = owner
    _, other_headers = other_user
    public_recipe = add_recipe(db_session, owner_id, is_public=True)

    up = upload_photo(
        client, owner_headers, public_recipe.meal_id, "pub.png", PNG, "image/png"
    )
    assert up.status_code == 200

    get_res = client.get(up.json()["image_url"], headers=other_headers)
    assert get_res.status_code == 200
    assert get_res.content == PNG


def test_upload_rejects_invalid_empty_or_oversized_files(client, db_session, owner):
    user_id, headers = owner
    recipe = add_recipe(db_session, user_id)

    # Unsupported content type
    bad_mime = upload_photo(
        client, headers, recipe.meal_id, "doc.txt", b"hello", "text/plain"
    )
    assert bad_mime.status_code == 400

    # Spoofed magic bytes
    spoofed = upload_photo(
        client, headers, recipe.meal_id, "fake.jpg", b"not-a-jpeg", "image/jpeg"
    )
    assert spoofed.status_code == 400

    # Empty file
    empty = upload_photo(
        client, headers, recipe.meal_id, "empty.jpg", b"", "image/jpeg"
    )
    assert empty.status_code == 400

    # Oversized file
    too_big = b"\xff\xd8\xff\xe0" + b"\x00" * (settings.MAX_FILE_SIZE_MB * 1024 * 1024)
    oversized = upload_photo(
        client, headers, recipe.meal_id, "big.jpg", too_big, "image/jpeg"
    )
    assert oversized.status_code == 413
    assert count_rows(db_session, RecipeImage) == 0


@pytest.mark.parametrize(
    ("extra_bytes", "expected_status"), [(-1, 200), (0, 200), (1, 413)]
)
def test_photo_size_limit_is_exact(
    client, db_session, owner, monkeypatch, extra_bytes, expected_status
):
    user_id, headers = owner
    recipe = add_recipe(db_session, user_id)
    monkeypatch.setattr(settings, "MAX_FILE_SIZE_MB", 1)
    photo = PNG.ljust(1024 * 1024 + extra_bytes, b"\x00")

    response = upload_photo(
        client, headers, recipe.meal_id, "soup.png", photo, "image/png"
    )

    assert response.status_code == expected_status


def test_moderation_rejects_unsafe_or_unavailable_service(client, db_session, owner):
    user_id, headers = owner
    recipe = add_recipe(db_session, user_id)

    # Unsafe image -> 422
    use_moderator(FakeModerator(unsafe={JPEG}))
    unsafe_res = upload_photo(
        client, headers, recipe.meal_id, "bad.jpg", JPEG, "image/jpeg"
    )
    assert unsafe_res.status_code == 422
    assert count_rows(db_session, RecipeImage) == 0

    # Moderation error -> 503 fail-closed
    use_moderator(FakeModerator(error=ImageModerationError("down")))
    err_res = upload_photo(
        client, headers, recipe.meal_id, "ok.png", PNG, "image/png"
    )
    assert err_res.status_code == 503
    assert count_rows(db_session, RecipeImage) == 0

    # Moderation unconfigured (None) -> 503 fail-closed
    use_moderator(None)
    none_res = upload_photo(
        client, headers, recipe.meal_id, "ok.png", PNG, "image/png"
    )
    assert none_res.status_code == 503
    assert count_rows(db_session, RecipeImage) == 0


def test_cook_again_copies_the_cover_photo(client, db_session, owner):
    user_id, headers = owner
    recipe = add_recipe(db_session, user_id)
    plain = client.post(f"/api/recipes/{recipe.meal_id}/fork", headers=headers).json()
    assert plain["image_url"] is None

    upload_photo(client, headers, recipe.meal_id, "dish.jpg", JPEG, "image/jpeg")
    copy = client.post(f"/api/recipes/{recipe.meal_id}/fork", headers=headers).json()
    assert copy["image_url"].startswith(f"/api/recipes/{copy['meal_id']}/photo?v=")

    # The copy has its own photo: removing the original's leaves it in place.
    client.delete(f"/api/recipes/{recipe.meal_id}/photo", headers=headers)
    assert client.get(copy["image_url"], headers=headers).content == JPEG


def test_missing_recipe_returns_404(client, owner):
    _, headers = owner
    missing_id = uuid.uuid4()
    res = upload_photo(client, headers, missing_id, "x.jpg", JPEG, "image/jpeg")
    assert res.status_code == 404
