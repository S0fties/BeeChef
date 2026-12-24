"""API tests for publishing a meal with its recipe card (FR-37, UC-11)."""

import uuid

import pytest
from sqlalchemy.exc import SQLAlchemyError

from app.core.config import settings
from app.main import app
from app.models.meal_post import MealImage, MealPost
from app.services.image_moderator import ImageModerationError, get_image_moderator
from tests.helpers import add_recipe, count_rows, register_and_login

POSTS_URL = "/api/v1/posts"

PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64
JPEG = b"\xff\xd8\xff\xe0" + b"\x00" * 64
WEBP = b"RIFF\x00\x00\x00\x00WEBPVP8 " + b"\x00" * 64


def publish(client, headers, recipe_id, images=(), **fields):
    data = {"recipe_id": str(recipe_id), **fields}
    files = [("images", image) for image in images] or None
    return client.post(POSTS_URL, data=data, files=files, headers=headers)


def assert_nothing_published(db_session):
    assert count_rows(db_session, MealPost) == 0
    assert count_rows(db_session, MealImage) == 0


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
    """Every test gets a moderator that approves all photos unless it says otherwise."""
    return use_moderator(FakeModerator())


@pytest.fixture
def maya(client):
    """A signed-in user with no household: membership is not needed to post."""
    user_id, headers = register_and_login(
        client, email="maya@example.com", name="Maya", surname="Chen"
    )
    return user_id, headers


@pytest.fixture
def recipe(db_session, maya):
    return add_recipe(db_session, maya[0])


# ---------- main success flow ----------

def test_user_publishes_a_recipe_with_photos(client, db_session, maya, recipe):
    user_id, headers = maya

    response = publish(
        client,
        headers,
        recipe.meal_id,
        description="Olive oil and fresh basil.",
        images=[("one.png", PNG, "image/png"), ("two.jpg", JPEG, "image/jpeg")],
    )

    assert response.status_code == 201
    body = response.json()
    assert body["description"] == "Olive oil and fresh basil."
    assert body["created_at"]
    assert body["author"] == {
        "id": user_id,
        "user_name": "maya",
        "name": "Maya",
        "surname": "Chen",
        "has_photo": False,
    }
    post = db_session.get(MealPost, body["id"])
    assert body["image_urls"] == [
        f"{POSTS_URL}/{post.id}/images/{image.id}" for image in post.images
    ]
    assert [image.image_data for image in post.images] == [PNG, JPEG]
    assert post.author_user_id == user_id
    assert post.recipe_id == recipe.meal_id


def test_post_carries_the_shareable_part_of_the_recipe(client, maya, recipe):
    response = publish(client, maya[1], recipe.meal_id)

    assert response.json()["recipe"] == {
        "meal_id": str(recipe.meal_id),
        "title": "Tomato pasta",
        "total_prep_minutes": 25,
        "servings": 2,
        "tags": ["quick"],
        # Stock details (item_id, missing) belong to the author's kitchen.
        "ingredients": [{"name": "tomato", "quantity": 3.0, "unit": "piece"}],
        "required_appliances": ["stove"],
        "blocks": recipe.blocks,
        # This recipe has no cover photo.
        "photo_url": None,
    }


def test_photos_and_description_are_optional(client, db_session, maya, recipe):
    response = publish(client, maya[1], recipe.meal_id)

    assert response.status_code == 201
    assert response.json()["image_urls"] == []
    assert response.json()["description"] is None
    assert count_rows(db_session, MealPost) == 1


def test_description_is_trimmed_and_blank_one_is_dropped(client, maya, recipe):
    trimmed = publish(client, maya[1], recipe.meal_id, description="  Menemen  ")
    blank = publish(client, maya[1], recipe.meal_id, description="   ")

    assert trimmed.json()["description"] == "Menemen"
    assert blank.json()["description"] is None


def test_public_recipe_of_another_user_can_be_shared(client, db_session, maya):
    other_id, _ = register_and_login(client, email="omar@example.com")
    public_recipe = add_recipe(db_session, other_id, is_public=True)

    response = publish(client, maya[1], public_recipe.meal_id)

    assert response.status_code == 201


# ---------- recipe access ----------

def test_private_recipe_of_another_user_cannot_be_shared(client, db_session, maya):
    other_id, _ = register_and_login(client, email="omar@example.com")
    private_recipe = add_recipe(db_session, other_id, is_public=False)

    response = publish(client, maya[1], private_recipe.meal_id)

    # 404, not 403: the caller must not learn that a private recipe exists.
    assert response.status_code == 404
    assert response.json()["detail"] == "Recipe not found"
    assert_nothing_published(db_session)


def test_unknown_recipe_is_not_found(client, db_session, maya):
    response = publish(client, maya[1], uuid.uuid4())

    assert response.status_code == 404
    assert_nothing_published(db_session)


@pytest.mark.parametrize("recipe_id", [None, "not-a-uuid"], ids=["missing", "malformed"])
def test_recipe_id_must_be_a_valid_uuid(client, db_session, maya, recipe_id):
    data = {} if recipe_id is None else {"recipe_id": recipe_id}

    response = client.post(POSTS_URL, data=data, headers=maya[1])

    assert response.status_code == 400
    assert_nothing_published(db_session)


def test_publishing_requires_authentication(client, db_session, recipe):
    response = publish(client, {}, recipe.meal_id)

    assert response.status_code == 401
    assert_nothing_published(db_session)


def test_description_has_a_length_limit(client, db_session, maya, recipe):
    assert publish(client, maya[1], recipe.meal_id, description="x" * 500).status_code == 201
    assert publish(client, maya[1], recipe.meal_id, description="x" * 501).status_code == 400


@pytest.mark.parametrize("length", [0, 1, 499])
def test_description_within_the_limit_is_accepted(client, maya, recipe, length):
    response = publish(client, maya[1], recipe.meal_id, description="x" * length)

    assert response.status_code == 201
    assert response.json()["description"] == ("x" * length or None)


# ---------- photo validation ----------

@pytest.mark.parametrize(
    ("count", "expected_status"), [(0, 201), (1, 201), (3, 201), (4, 201), (5, 400)]
)
def test_post_accepts_up_to_four_photos(client, maya, recipe, count, expected_status):
    photo = ("meal.png", PNG, "image/png")

    response = publish(client, maya[1], recipe.meal_id, images=[photo] * count)

    assert response.status_code == expected_status


def test_photo_count_is_limited(client, db_session, maya, recipe, monkeypatch):
    monkeypatch.setattr(settings, "MAX_POST_IMAGES", 2)
    photo = ("meal.png", PNG, "image/png")

    assert publish(client, maya[1], recipe.meal_id, images=[photo] * 2).status_code == 201
    too_many = publish(client, maya[1], recipe.meal_id, images=[photo] * 3)

    assert too_many.status_code == 400
    assert too_many.json()["detail"] == "You can add up to 2 photos."
    assert count_rows(db_session, MealPost) == 1


@pytest.mark.parametrize(
    "bad_photo",
    [
        ("meal.gif", b"GIF89a" + b"\x00" * 16, "image/gif"),
        ("meal.png", b"<script>alert(1)</script>", "image/png"),
        ("meal.png", b"", "image/png"),
    ],
    ids=["unsupported-type", "fake-image", "empty-file"],
)
def test_one_bad_photo_rejects_the_whole_post(client, db_session, maya, recipe, bad_photo):
    good_photo = ("good.png", PNG, "image/png")

    response = publish(client, maya[1], recipe.meal_id, images=[good_photo, bad_photo])

    assert response.status_code == 400
    assert_nothing_published(db_session)


@pytest.mark.parametrize(
    ("extra_bytes", "expected_status"), [(-1, 201), (0, 201), (1, 413)]
)
def test_photo_size_limit_is_exact(
    client, maya, recipe, monkeypatch, extra_bytes, expected_status
):
    monkeypatch.setattr(settings, "MAX_FILE_SIZE_MB", 1)
    photo = PNG.ljust(1024 * 1024 + extra_bytes, b"\x00")

    response = publish(
        client, maya[1], recipe.meal_id, images=[("meal.png", photo, "image/png")]
    )

    assert response.status_code == expected_status


def test_photo_over_the_size_limit_is_rejected(client, db_session, maya, recipe, monkeypatch):
    monkeypatch.setattr(settings, "MAX_FILE_SIZE_MB", 1)
    too_big = PNG + b"\x00" * (1024 * 1024)

    response = publish(
        client, maya[1], recipe.meal_id, images=[("meal.png", too_big, "image/png")]
    )

    assert response.status_code == 413
    assert_nothing_published(db_session)


@pytest.mark.parametrize(
    ("data", "declared_type", "stored_type"),
    [
        (JPEG, "image/jpeg", "image/jpeg"),
        (WEBP, "image/webp", "image/webp"),
        (JPEG, "image/png", "image/jpeg"),
    ],
    ids=["jpeg", "webp", "type-taken-from-content"],
)
def test_stored_photo_type_comes_from_the_file_content(
    client, db_session, maya, recipe, data, declared_type, stored_type
):
    response = publish(
        client, maya[1], recipe.meal_id, images=[("meal", data, declared_type)]
    )

    assert response.status_code == 201
    post = db_session.get(MealPost, response.json()["id"])
    assert post.images[0].mime_type == stored_type


# ---------- E1: publishing fails ----------

def test_failed_save_reports_an_error_and_publishes_nothing(
    client, db_session, maya, recipe, monkeypatch
):
    def broken_commit():
        raise SQLAlchemyError("database is down")

    monkeypatch.setattr(db_session, "commit", broken_commit)

    response = publish(
        client, maya[1], recipe.meal_id, images=[("pasta.png", PNG, "image/png")]
    )

    assert response.status_code == 500
    assert response.json()["detail"] == "Could not publish the meal. Please try again."
    monkeypatch.undo()
    assert_nothing_published(db_session)


# ---------- API docs ----------

def test_photos_are_documented_as_a_plain_file_list(client):
    """Swagger draws a file picker for each item only when it is marked binary.

    FastAPI describes files with the OpenAPI 3.1 contentMediaType keyword,
    which Swagger UI does not understand inside arrays.
    """
    spec = client.get("/openapi.json").json()
    body_ref = spec["paths"][POSTS_URL]["post"]["requestBody"]["content"][
        "multipart/form-data"
    ]["schema"]["$ref"]
    body = spec["components"]["schemas"][body_ref.split("/")[-1]]

    images = body["properties"]["images"]
    assert images["type"] == "array"
    assert images["items"] == {"type": "string", "format": "binary"}
    assert "anyOf" not in images
    assert body["required"] == ["recipe_id"]


# ---------- photo moderation ----------

# A valid PNG with different bytes, which the fake moderator treats as unsafe.
UNSAFE = PNG + b"unsafe"


def test_every_photo_is_checked_before_publishing(client, maya, recipe, moderator):
    response = publish(
        client,
        maya[1],
        recipe.meal_id,
        images=[("one.png", PNG, "image/png"), ("two.jpg", JPEG, "image/png")],
    )

    assert response.status_code == 201
    # The moderator sees the real type sniffed from the bytes, not the header.
    assert sorted(moderator.checked) == sorted([(PNG, "image/png"), (JPEG, "image/jpeg")])


def test_unsuitable_photo_blocks_the_whole_post(client, db_session, maya, recipe):
    use_moderator(FakeModerator(unsafe={UNSAFE}))

    response = publish(
        client,
        maya[1],
        recipe.meal_id,
        images=[("good.png", PNG, "image/png"), ("bad.png", UNSAFE, "image/png")],
    )

    assert response.status_code == 422
    assert response.json()["detail"] == (
        "One of the photos isn't suitable for BeeChef. Please choose another one."
    )
    assert_nothing_published(db_session)


def test_photos_are_not_published_when_they_cannot_be_checked(client, db_session, maya, recipe):
    use_moderator(FakeModerator(error=ImageModerationError("service down")))

    response = publish(client, maya[1], recipe.meal_id, images=[("one.png", PNG, "image/png")])

    # Fail closed: an unchecked photo is never published.
    assert response.status_code == 503
    assert response.json()["detail"] == (
        "Photos can't be checked right now. Try again later or share without photos."
    )
    assert_nothing_published(db_session)


def test_photos_need_a_configured_moderator(client, db_session, maya, recipe):
    use_moderator(None)

    with_photo = publish(client, maya[1], recipe.meal_id, images=[("one.png", PNG, "image/png")])
    without_photo = publish(client, maya[1], recipe.meal_id)

    assert with_photo.status_code == 503
    assert without_photo.status_code == 201
    assert count_rows(db_session, MealImage) == 0


def test_moderator_is_not_called_without_photos(client, maya, recipe, moderator):
    publish(client, maya[1], recipe.meal_id)

    assert moderator.checked == []


def test_invalid_files_are_rejected_before_moderation(client, maya, recipe, moderator):
    response = publish(
        client, maya[1], recipe.meal_id, images=[("fake.png", b"not an image", "image/png")]
    )

    assert response.status_code == 400
    assert moderator.checked == []


# ---------- editing a post ----------

def edit_post(client, headers, post_id, images=(), remove_image_ids=(), **fields):
    data = dict(fields)
    if remove_image_ids:
        data["remove_image_ids"] = [str(image_id) for image_id in remove_image_ids]
    files = [("images", image) for image in images] or None
    return client.patch(f"{POSTS_URL}/{post_id}", data=data or None, files=files, headers=headers)


def test_author_can_update_and_clear_caption(client, db_session, maya, recipe):
    _, headers = maya
    created = publish(client, headers, recipe.meal_id, description="Original caption").json()

    updated = edit_post(client, headers, created["id"], description="  Updated caption  ")
    assert updated.status_code == 200
    assert updated.json()["description"] == "Updated caption"

    # Empty string clears the caption back to null.
    cleared = edit_post(client, headers, created["id"], description="   ")
    assert cleared.status_code == 200
    assert cleared.json()["description"] is None

    db_session.expire_all()
    assert db_session.get(MealPost, created["id"]).description is None


def test_author_can_remove_and_add_photos_with_moderation(
    client, db_session, maya, recipe, moderator
):
    _, headers = maya
    created = publish(
        client,
        headers,
        recipe.meal_id,
        description="First take",
        images=[("one.png", PNG, "image/png"), ("two.jpg", JPEG, "image/jpeg")],
    ).json()
    post = db_session.get(MealPost, created["id"])
    first_id, second_id = [img.id for img in post.images]
    moderator.checked.clear()

    response = edit_post(
        client,
        headers,
        created["id"],
        remove_image_ids=[first_id],
        images=[("three.webp", WEBP, "image/webp")],
    )

    assert response.status_code == 200
    body = response.json()
    # Caption was omitted, so it stays unchanged.
    assert body["description"] == "First take"
    assert len(body["image_urls"]) == 2
    assert body["image_urls"][0] == f"{POSTS_URL}/{created['id']}/images/{second_id}"
    # Only the newly uploaded photo is moderated.
    assert moderator.checked == [(WEBP, "image/webp")]

    db_session.expire_all()
    refreshed = db_session.get(MealPost, created["id"])
    assert [img.position for img in refreshed.images] == [0, 1]
    assert [img.image_data for img in refreshed.images] == [JPEG, WEBP]
    assert client.get(f"{POSTS_URL}/{created['id']}/images/{first_id}", headers=headers).status_code == 404


def test_edit_enforces_max_photos_after_removals(client, db_session, maya, recipe):
    _, headers = maya
    created = publish(
        client,
        headers,
        recipe.meal_id,
        images=[("a.png", PNG, "image/png"), ("b.jpg", JPEG, "image/jpeg"), ("c.webp", WEBP, "image/webp")],
    ).json()
    post = db_session.get(MealPost, created["id"])
    first_id = post.images[0].id

    # 3 kept + 2 new = 5 > 4 -> rejected
    too_many = edit_post(
        client,
        headers,
        created["id"],
        images=[("d.png", PNG, "image/png"), ("e.jpg", JPEG, "image/jpeg")],
    )
    assert too_many.status_code == 400

    # 3 - 1 removed + 2 new = 4 -> allowed
    allowed = edit_post(
        client,
        headers,
        created["id"],
        remove_image_ids=[first_id],
        images=[("d.png", PNG, "image/png"), ("e.jpg", JPEG, "image/jpeg")],
    )
    assert allowed.status_code == 200
    assert len(allowed.json()["image_urls"]) == 4


def test_edit_rejects_photo_id_not_belonging_to_post(client, db_session, maya, recipe):
    _, headers = maya
    first = publish(client, headers, recipe.meal_id, images=[("a.png", PNG, "image/png")]).json()
    second = publish(client, headers, recipe.meal_id, images=[("b.jpg", JPEG, "image/jpeg")]).json()
    other_image_id = db_session.get(MealPost, second["id"]).images[0].id

    response = edit_post(client, headers, first["id"], remove_image_ids=[other_image_id])

    assert response.status_code == 400
    assert count_rows(db_session, MealImage) == 2


def test_edit_blocks_unsuitable_photo_without_mutating_post(client, db_session, maya, recipe):
    _, headers = maya
    created = publish(
        client,
        headers,
        recipe.meal_id,
        description="Safe caption",
        images=[("a.png", PNG, "image/png")],
    ).json()
    first_id = db_session.get(MealPost, created["id"]).images[0].id

    use_moderator(FakeModerator(unsafe={UNSAFE}))
    response = edit_post(
        client,
        headers,
        created["id"],
        description="Changed caption",
        remove_image_ids=[first_id],
        images=[("bad.png", UNSAFE, "image/png")],
    )

    assert response.status_code == 422
    db_session.expire_all()
    post = db_session.get(MealPost, created["id"])
    assert post.description == "Safe caption"
    assert [img.id for img in post.images] == [first_id]


def test_other_user_cannot_edit_post(client, maya, recipe):
    _, maya_headers = maya
    _, omar_headers = register_and_login(client, email="omar@example.com")
    created = publish(client, maya_headers, recipe.meal_id, description="Mine").json()

    response = edit_post(client, omar_headers, created["id"], description="Hacked")

    assert response.status_code == 403


def test_edit_unknown_post_returns_404(client, maya):
    _, headers = maya
    response = edit_post(client, headers, 999999, description="Nope")
    assert response.status_code == 404


def test_edit_requires_authentication(client, maya, recipe):
    _, headers = maya
    created = publish(client, headers, recipe.meal_id).json()

    response = edit_post(client, {}, created["id"], description="Anon")
    assert response.status_code == 401


# ---------- deleting a post ----------

def test_author_can_delete_post_and_cascades_images(client, db_session, maya, recipe):
    _, headers = maya
    created = publish(
        client,
        headers,
        recipe.meal_id,
        description="Test post",
        images=[("one.png", PNG, "image/png"), ("two.jpg", JPEG, "image/jpeg")],
    ).json()

    response = client.delete(f"{POSTS_URL}/{created['id']}", headers=headers)

    assert response.status_code == 204
    assert response.content == b""
    assert count_rows(db_session, MealPost) == 0
    assert count_rows(db_session, MealImage) == 0


def test_other_user_cannot_delete_post(client, db_session, maya, recipe):
    _, maya_headers = maya
    _, omar_headers = register_and_login(client, email="omar@example.com")
    created = publish(client, maya_headers, recipe.meal_id).json()

    response = client.delete(f"{POSTS_URL}/{created['id']}", headers=omar_headers)

    assert response.status_code == 403
    assert count_rows(db_session, MealPost) == 1


def test_delete_unknown_post_returns_404(client, maya):
    _, headers = maya
    response = client.delete(f"{POSTS_URL}/999999", headers=headers)
    assert response.status_code == 404


def test_delete_requires_authentication(client, maya, recipe):
    _, headers = maya
    created = publish(client, headers, recipe.meal_id).json()

    response = client.delete(f"{POSTS_URL}/{created['id']}")
    assert response.status_code == 401
