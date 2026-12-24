"""API tests for user profile photos (/api/v1/user-pp)."""

import pytest

from app.core.config import settings
from app.models.user_pp import UserPP
from tests.helpers import count_rows, register_and_login

USER_PP_URL = "/api/v1/user-pp"

PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64
JPEG = b"\xff\xd8\xff\xe0" + b"\x00" * 64
WEBP = b"RIFF\x00\x00\x00\x00WEBPVP8 " + b"\x00" * 64


@pytest.fixture
def maya(client):
    return register_and_login(
        client, email="maya@example.com", name="Maya", surname="Chen", user_name="maya"
    )


@pytest.fixture
def leo(client):
    return register_and_login(
        client, email="leo@example.com", name="Leo", surname="Park", user_name="leo"
    )


def test_add_photo_creates_new_entry_and_get_returns_it(client, db_session, maya):
    user_id, headers = maya

    res = client.post(
        USER_PP_URL,
        files={"photo": ("avatar.png", PNG, "image/png")},
        headers=headers,
    )
    assert res.status_code == 200
    body = res.json()
    assert body["user_id"] == user_id
    assert body["mime_type"] == "image/png"
    assert body["photo_url"] == f"{USER_PP_URL}/{user_id}"
    assert isinstance(body["pp_id"], int)

    assert count_rows(db_session, UserPP) == 1

    get_me = client.get(USER_PP_URL, headers=headers)
    assert get_me.status_code == 200
    assert get_me.content == PNG
    assert get_me.headers["content-type"] == "image/png"

    get_by_id = client.get(f"{USER_PP_URL}/{user_id}", headers=headers)
    assert get_by_id.status_code == 200
    assert get_by_id.content == PNG
    assert get_by_id.headers["content-type"] == "image/png"


def test_add_photo_overwrites_existing_entry(client, db_session, maya):
    user_id, headers = maya

    first = client.post(
        USER_PP_URL,
        files={"photo": ("avatar.png", PNG, "image/png")},
        headers=headers,
    )
    assert first.status_code == 200
    first_pp_id = first.json()["pp_id"]

    second = client.post(
        USER_PP_URL,
        files={"photo": ("avatar.jpg", JPEG, "image/jpeg")},
        headers=headers,
    )
    assert second.status_code == 200
    assert second.json()["pp_id"] == first_pp_id
    assert second.json()["mime_type"] == "image/jpeg"
    assert count_rows(db_session, UserPP) == 1

    get_me = client.get(USER_PP_URL, headers=headers)
    assert get_me.status_code == 200
    assert get_me.content == JPEG
    assert get_me.headers["content-type"] == "image/jpeg"


def test_another_user_can_fetch_user_photo_by_id(client, maya, leo):
    maya_id, maya_headers = maya
    _, leo_headers = leo

    upload = client.post(
        USER_PP_URL,
        files={"photo": ("avatar.webp", WEBP, "image/webp")},
        headers=maya_headers,
    )
    assert upload.status_code == 200

    res = client.get(f"{USER_PP_URL}/{maya_id}", headers=leo_headers)
    assert res.status_code == 200
    assert res.content == WEBP
    assert res.headers["content-type"] == "image/webp"


def test_get_photo_returns_404_when_missing(client, maya):
    user_id, headers = maya
    assert client.get(USER_PP_URL, headers=headers).status_code == 404
    assert client.get(f"{USER_PP_URL}/{user_id}", headers=headers).status_code == 404


def test_unauthenticated_requests_are_rejected(client):
    assert (
        client.post(
            USER_PP_URL, files={"photo": ("avatar.png", PNG, "image/png")}
        ).status_code
        == 401
    )
    assert client.get(USER_PP_URL).status_code == 401
    assert client.get(f"{USER_PP_URL}/1").status_code == 401


def test_rejects_unsupported_and_empty_photos(client, db_session, maya):
    user_id, headers = maya
    saved = client.post(
        USER_PP_URL, files={"photo": ("avatar.png", PNG, "image/png")}, headers=headers
    )
    assert saved.status_code == 200

    bad_type = client.post(
        USER_PP_URL,
        files={"photo": ("avatar.gif", b"GIF89a\x01\x00", "image/gif")},
        headers=headers,
    )
    assert bad_type.status_code == 400

    spoofed = client.post(
        USER_PP_URL,
        files={"photo": ("fake.png", b"not-a-real-png", "image/png")},
        headers=headers,
    )
    assert spoofed.status_code == 400

    empty = client.post(
        USER_PP_URL,
        files={"photo": ("empty.png", b"", "image/png")},
        headers=headers,
    )
    assert empty.status_code == 400
    # The previous photo stays.
    saved_photo = client.get(f"{USER_PP_URL}/{user_id}", headers=headers)
    assert saved_photo.status_code == 200
    assert saved_photo.content == PNG


def test_rejects_oversized_photo(client, monkeypatch, db_session, maya):
    _, headers = maya
    monkeypatch.setattr(settings, "MAX_FILE_SIZE_MB", 0)

    res = client.post(
        USER_PP_URL,
        files={"photo": ("avatar.png", PNG, "image/png")},
        headers=headers,
    )
    assert res.status_code == 413
    assert count_rows(db_session, UserPP) == 0


@pytest.mark.parametrize(
    ("extra_bytes", "expected_status"), [(-1, 200), (0, 200), (1, 413)]
)
def test_photo_size_limit_is_exact(client, monkeypatch, maya, extra_bytes, expected_status):
    monkeypatch.setattr(settings, "MAX_FILE_SIZE_MB", 1)
    photo = PNG.ljust(1024 * 1024 + extra_bytes, b"\x00")

    response = client.post(
        USER_PP_URL, files={"photo": ("avatar.png", photo, "image/png")}, headers=maya[1]
    )

    assert response.status_code == expected_status
