"""API tests for publishing meals to the Global Feed (FR-37, UC-11)."""

import pytest
from sqlalchemy.exc import SQLAlchemyError

from app.core.config import settings
from app.models.household_member import HouseholdRole
from app.models.meal_post import MealImage, MealPost
from tests.helpers import add_household, add_member, count_rows, register_and_login

POSTS_URL = "/api/v1/posts"

PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64
JPEG = b"\xff\xd8\xff\xe0" + b"\x00" * 64
WEBP = b"RIFF\x00\x00\x00\x00WEBPVP8 " + b"\x00" * 64


def publish(client, headers, household_id, title="Tomato pasta", image=None, **fields):
    data = {"household_id": household_id, "title": title, **fields}
    files = {"image": image} if image is not None else None
    return client.post(POSTS_URL, data=data, files=files, headers=headers)


def assert_nothing_published(db_session):
    assert count_rows(db_session, MealPost) == 0
    assert count_rows(db_session, MealImage) == 0


@pytest.fixture
def member(client, db_session):
    """A signed-in user who owns a household."""
    user_id, headers = register_and_login(
        client, email="maya@example.com", name="Maya", surname="Chen"
    )
    household = add_household(db_session, user_id)
    return user_id, headers, household.id


# ---------- main success flow ----------

def test_member_publishes_a_meal_with_a_photo(client, db_session, member):
    user_id, headers, household_id = member

    response = publish(
        client,
        headers,
        household_id,
        description="Olive oil and fresh basil.",
        image=("pasta.png", PNG, "image/png"),
    )

    assert response.status_code == 201
    body = response.json()
    assert body["title"] == "Tomato pasta"
    assert body["description"] == "Olive oil and fresh basil."
    assert body["author"] == {
        "id": user_id,
        "user_name": "maya",
        "name": "Maya",
        "surname": "Chen",
    }
    assert body["image_url"] == f"{POSTS_URL}/{body['id']}/image"
    assert body["created_at"]
    assert "household_id" not in body

    post = db_session.get(MealPost, body["id"])
    assert post.author_user_id == user_id
    assert post.household_id == household_id
    assert post.image.image_data == PNG
    assert post.image.mime_type == "image/png"


def test_photo_is_optional(client, db_session, member):
    _, headers, household_id = member

    response = publish(client, headers, household_id)

    assert response.status_code == 201
    assert response.json()["image_url"] is None
    assert response.json()["description"] is None
    assert count_rows(db_session, MealPost) == 1
    assert count_rows(db_session, MealImage) == 0


def test_text_fields_are_trimmed_and_blank_description_is_dropped(client, member):
    _, headers, household_id = member

    response = publish(client, headers, household_id, title="  Menemen  ", description="   ")

    assert response.status_code == 201
    assert response.json()["title"] == "Menemen"
    assert response.json()["description"] is None


def test_regular_member_can_publish(client, db_session, member):
    _, _, household_id = member
    user_id, headers = register_and_login(client, email="omar@example.com")
    add_member(db_session, user_id, household_id, role=HouseholdRole.MEMBER)

    response = publish(client, headers, household_id)

    assert response.status_code == 201
    assert db_session.get(MealPost, response.json()["id"]).author_user_id == user_id


# ---------- membership and authentication ----------

def test_user_outside_the_household_cannot_publish(client, db_session, member):
    _, _, household_id = member
    outsider_id, outsider_headers = register_and_login(client, email="omar@example.com")
    add_household(db_session, outsider_id, name="Omar's Flat")

    response = publish(client, outsider_headers, household_id)

    assert response.status_code == 404
    assert response.json()["detail"] == "Household not found"
    assert_nothing_published(db_session)


def test_unknown_household_is_not_found(client, db_session, member):
    _, headers, _ = member

    response = publish(client, headers, 999_999)

    assert response.status_code == 404
    assert_nothing_published(db_session)


def test_publishing_requires_authentication(client, db_session, member):
    _, _, household_id = member

    response = publish(client, {}, household_id)

    assert response.status_code == 401
    assert_nothing_published(db_session)


# ---------- input validation ----------

@pytest.mark.parametrize(
    "fields",
    [
        {"title": "   "},
        {"title": "x" * 101},
        {"description": "x" * 501},
        {"household_id": "not-a-number"},
    ],
    ids=["blank-title", "long-title", "long-description", "invalid-household"],
)
def test_invalid_fields_are_rejected(client, db_session, member, fields):
    _, headers, household_id = member
    data = {"household_id": household_id, "title": "Tomato pasta", **fields}

    response = client.post(POSTS_URL, data=data, headers=headers)

    assert response.status_code == 400
    assert_nothing_published(db_session)


@pytest.mark.parametrize("missing", ["title", "household_id"])
def test_required_fields_must_be_sent(client, db_session, member, missing):
    _, headers, household_id = member
    data = {"household_id": household_id, "title": "Tomato pasta"}
    del data[missing]

    response = client.post(POSTS_URL, data=data, headers=headers)

    assert response.status_code == 400
    assert_nothing_published(db_session)


def test_limits_are_accepted_at_their_maximum(client, member):
    _, headers, household_id = member

    response = publish(client, headers, household_id, title="x" * 100, description="y" * 500)

    assert response.status_code == 201


# ---------- photo validation ----------

def test_unsupported_photo_type_is_rejected(client, db_session, member):
    _, headers, household_id = member

    response = publish(
        client, headers, household_id, image=("meal.gif", b"GIF89a" + b"\x00" * 16, "image/gif")
    )

    assert response.status_code == 400
    assert_nothing_published(db_session)


def test_file_that_only_claims_to_be_an_image_is_rejected(client, db_session, member):
    _, headers, household_id = member

    response = publish(
        client, headers, household_id, image=("meal.png", b"<script>alert(1)</script>", "image/png")
    )

    assert response.status_code == 400
    assert_nothing_published(db_session)


def test_empty_photo_is_rejected(client, db_session, member):
    _, headers, household_id = member

    response = publish(client, headers, household_id, image=("meal.png", b"", "image/png"))

    assert response.status_code == 400
    assert_nothing_published(db_session)


def test_photo_over_the_size_limit_is_rejected(client, db_session, member, monkeypatch):
    _, headers, household_id = member
    monkeypatch.setattr(settings, "MAX_FILE_SIZE_MB", 1)
    too_big = PNG + b"\x00" * (1024 * 1024)

    response = publish(client, headers, household_id, image=("meal.png", too_big, "image/png"))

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
    client, db_session, member, data, declared_type, stored_type
):
    _, headers, household_id = member

    response = publish(client, headers, household_id, image=("meal", data, declared_type))

    assert response.status_code == 201
    post = db_session.get(MealPost, response.json()["id"])
    assert post.image.mime_type == stored_type


# ---------- E1: publishing fails ----------

def test_failed_save_reports_an_error_and_publishes_nothing(
    client, db_session, member, monkeypatch
):
    _, headers, household_id = member

    def broken_commit():
        raise SQLAlchemyError("database is down")

    monkeypatch.setattr(db_session, "commit", broken_commit)

    response = publish(client, headers, household_id, image=("pasta.png", PNG, "image/png"))

    assert response.status_code == 500
    assert response.json()["detail"] == "Could not publish the meal. Please try again."
    monkeypatch.undo()
    assert_nothing_published(db_session)
