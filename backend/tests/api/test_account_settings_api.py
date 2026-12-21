"""API tests for the account settings endpoints (password and user name changes).

Profile → Settings lets a signed-in user change their password and user name
(UI-02). Both endpoints require a valid token, validate their input with 400 and
must never leave the account half-changed.
"""

from tests.helpers import PASSWORD, register_and_login

CHANGE_PASSWORD_URL = "/api/v1/auth/change-password"
CHANGE_USERNAME_URL = "/api/v1/auth/change-username"
NEW_PASSWORD = "brand-new-secret-42"


def login_status(client, email, password):
    return client.post(
        "/api/v1/auth/login", json={"email": email, "password": password}
    ).status_code


# ---------- change password ----------

def test_change_password_replaces_the_login_password(client):
    _, headers = register_and_login(client, email="pwuser@example.com")

    response = client.post(
        CHANGE_PASSWORD_URL,
        json={"current_password": PASSWORD, "new_password": NEW_PASSWORD},
        headers=headers,
    )

    assert response.status_code == 204
    assert login_status(client, "pwuser@example.com", PASSWORD) == 401
    assert login_status(client, "pwuser@example.com", NEW_PASSWORD) == 200


def test_change_password_rejects_a_wrong_current_password(client):
    _, headers = register_and_login(client, email="pwuser@example.com")

    response = client.post(
        CHANGE_PASSWORD_URL,
        json={"current_password": "not-my-password", "new_password": NEW_PASSWORD},
        headers=headers,
    )

    assert response.status_code == 400
    assert response.json()["detail"] == "Current password is incorrect"
    assert login_status(client, "pwuser@example.com", PASSWORD) == 200
    assert login_status(client, "pwuser@example.com", NEW_PASSWORD) == 401


def test_change_password_rejects_the_same_password(client):
    _, headers = register_and_login(client, email="pwuser@example.com")

    response = client.post(
        CHANGE_PASSWORD_URL,
        json={"current_password": PASSWORD, "new_password": PASSWORD},
        headers=headers,
    )

    assert response.status_code == 400


def test_change_password_requires_a_new_password(client):
    _, headers = register_and_login(client, email="pwuser@example.com")

    response = client.post(
        CHANGE_PASSWORD_URL,
        json={"current_password": PASSWORD},
        headers=headers,
    )

    assert response.status_code == 400
    assert login_status(client, "pwuser@example.com", PASSWORD) == 200


def test_change_password_rejects_a_password_over_the_bcrypt_limit(client):
    """Registration refuses passwords over 72 bytes; changing it must refuse them too."""
    _, headers = register_and_login(client, email="pwuser@example.com")

    response = client.post(
        CHANGE_PASSWORD_URL,
        json={"current_password": PASSWORD, "new_password": "x" * 73},
        headers=headers,
    )

    assert response.status_code == 400
    assert login_status(client, "pwuser@example.com", PASSWORD) == 200






def test_change_password_requires_sign_in(client):
    response = client.post(
        CHANGE_PASSWORD_URL,
        json={"current_password": PASSWORD, "new_password": NEW_PASSWORD},
    )

    assert response.status_code == 401


# ---------- change user name ----------

def test_change_username_updates_the_account(client):
    _, headers = register_and_login(client, email="maya@example.com", user_name="maya")

    response = client.post(
        CHANGE_USERNAME_URL, json={"new_user_name": "maya_cooks"}, headers=headers
    )

    assert response.status_code == 200
    assert response.json()["user_name"] == "maya_cooks"
    assert client.get("/api/v1/auth/me", headers=headers).json()["user_name"] == "maya_cooks"


def test_change_username_trims_surrounding_spaces(client):
    _, headers = register_and_login(client, email="maya@example.com", user_name="maya")

    response = client.post(
        CHANGE_USERNAME_URL, json={"new_user_name": "  maya_cooks  "}, headers=headers
    )

    assert response.status_code == 200
    assert response.json()["user_name"] == "maya_cooks"


def test_change_username_to_the_current_name_is_a_no_op(client):
    _, headers = register_and_login(client, email="maya@example.com", user_name="maya")

    response = client.post(
        CHANGE_USERNAME_URL, json={"new_user_name": "maya"}, headers=headers
    )

    assert response.status_code == 200
    assert response.json()["user_name"] == "maya"


def test_change_username_rejects_a_name_taken_by_another_user(client):
    register_and_login(client, email="omar@example.com", user_name="omar")
    _, headers = register_and_login(client, email="maya@example.com", user_name="maya")

    response = client.post(
        CHANGE_USERNAME_URL, json={"new_user_name": "omar"}, headers=headers
    )

    assert response.status_code == 400
    assert response.json()["detail"] == "Username already taken"
    assert client.get("/api/v1/auth/me", headers=headers).json()["user_name"] == "maya"


def test_change_username_treats_names_case_insensitively(client):
    register_and_login(client, email="omar@example.com", user_name="omar")
    _, headers = register_and_login(client, email="maya@example.com", user_name="maya")

    response = client.post(
        CHANGE_USERNAME_URL, json={"new_user_name": "OMAR"}, headers=headers
    )

    assert response.status_code == 400
    assert client.get("/api/v1/auth/me", headers=headers).json()["user_name"] == "maya"


def test_change_username_rejects_a_too_short_name(client):
    _, headers = register_and_login(client, email="maya@example.com", user_name="maya")

    response = client.post(
        CHANGE_USERNAME_URL, json={"new_user_name": "ab"}, headers=headers
    )

    assert response.status_code == 400


def test_change_username_rejects_a_blank_name_after_trimming(client):
    _, headers = register_and_login(client, email="maya@example.com", user_name="maya")

    response = client.post(
        CHANGE_USERNAME_URL, json={"new_user_name": "      "}, headers=headers
    )

    assert response.status_code == 400
    assert client.get("/api/v1/auth/me", headers=headers).json()["user_name"] == "maya"


def test_change_username_rejects_a_name_longer_than_registration_allows(client):
    """Registration caps user names at 30 characters, the size of the database column."""
    _, headers = register_and_login(client, email="maya@example.com", user_name="maya")

    response = client.post(
        CHANGE_USERNAME_URL, json={"new_user_name": "m" * 31}, headers=headers
    )

    assert response.status_code == 400


def test_change_username_accepts_exactly_thirty_characters(client):
    _, headers = register_and_login(client, email="maya@example.com", user_name="maya")

    response = client.post(
        CHANGE_USERNAME_URL, json={"new_user_name": "m" * 30}, headers=headers
    )

    assert response.status_code == 200
    assert response.json()["user_name"] == "m" * 30


def test_change_username_requires_sign_in(client):
    response = client.post(CHANGE_USERNAME_URL, json={"new_user_name": "maya_cooks"})

    assert response.status_code == 401
