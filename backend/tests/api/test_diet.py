"""Automated tests for user diet service and endpoints (/api/v1/diet)."""

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.diet import DietType
from app.models.user import User
from app.schemas.diet import DietCreate
from app.services import diet_service
from tests.helpers import register_and_login


@pytest.fixture
def auth_headers(client: TestClient) -> dict:
    """Register, login, and return authorization Bearer header."""
    _, headers = register_and_login(
        client,
        email="diet_tester@example.com",
        password="strong-password-123",
        name="Diet",
        surname="Tester",
        user_name="DietTester1",
    )
    return headers


@pytest.fixture
def other_user_headers(client: TestClient) -> dict:
    """Register, login, and return authorization Bearer header for a second user."""
    _, headers = register_and_login(
        client,
        email="other_diet_tester@example.com",
        password="strong-password-123",
        name="Other",
        surname="Tester",
        user_name="DietTester2",
    )
    return headers


# ---------------- API TESTS ----------------


def test_add_and_get_diets_successfully(client: TestClient, auth_headers: dict):
    """Verify a user can add multiple diets and retrieve them."""
    empty_res = client.get("/api/v1/diet", headers=auth_headers)
    assert empty_res.status_code == 200
    assert empty_res.json() == []

    # Add Vegan (1) and Mediterranean (2)
    res_vegan = client.post(
        "/api/v1/diet",
        headers=auth_headers,
        json={"diet_type": int(DietType.VEGAN)},
    )
    assert res_vegan.status_code == 201
    vegan_data = res_vegan.json()
    assert "id" in vegan_data
    assert "user_id" in vegan_data
    assert vegan_data["diet_type"] == int(DietType.VEGAN)

    res_med = client.post(
        "/api/v1/diet",
        headers=auth_headers,
        json={"diet_type": int(DietType.MEDITERRANEAN)},
    )
    assert res_med.status_code == 201
    assert res_med.json()["diet_type"] == int(DietType.MEDITERRANEAN)

    get_res = client.get("/api/v1/diet", headers=auth_headers)
    assert get_res.status_code == 200
    diets = get_res.json()
    assert len(diets) == 2
    assert [d["diet_type"] for d in diets] == [
        int(DietType.VEGAN),
        int(DietType.MEDITERRANEAN),
    ]


def test_add_duplicate_diet_returns_409(client: TestClient, auth_headers: dict):
    """Adding the same diet_type twice for the same user must return 409 Conflict."""
    payload = {"diet_type": int(DietType.LOW_FAT)}

    first_res = client.post("/api/v1/diet", headers=auth_headers, json=payload)
    assert first_res.status_code == 201

    duplicate_res = client.post("/api/v1/diet", headers=auth_headers, json=payload)
    assert duplicate_res.status_code == 409
    assert "already added" in duplicate_res.json()["detail"]


@pytest.mark.parametrize("invalid_diet_type", [-1, 0, 255, 256, 999, "vegan"])
def test_add_diet_rejects_invalid_diet_type(
    client: TestClient,
    auth_headers: dict,
    invalid_diet_type,
):
    """Out-of-range uint8 values, undefined enum codes, or non-integers must fail validation."""
    response = client.post(
        "/api/v1/diet",
        headers=auth_headers,
        json={"diet_type": invalid_diet_type},
    )
    assert response.status_code == 400


def test_delete_diet_successfully(client: TestClient, auth_headers: dict):
    """Verify a user can delete their own diet record."""
    create_res = client.post(
        "/api/v1/diet",
        headers=auth_headers,
        json={"diet_type": int(DietType.HIGH_CARB)},
    )
    assert create_res.status_code == 201
    diet_id = create_res.json()["id"]

    delete_res = client.delete(f"/api/v1/diet/{diet_id}", headers=auth_headers)
    assert delete_res.status_code == 204

    get_res = client.get("/api/v1/diet", headers=auth_headers)
    assert get_res.status_code == 200
    assert get_res.json() == []


def test_delete_non_existent_or_other_users_diet_returns_404(
    client: TestClient,
    auth_headers: dict,
    other_user_headers: dict,
):
    """Deleting a non-existent diet or another user's diet must return 404 Not Found."""
    create_res = client.post(
        "/api/v1/diet",
        headers=auth_headers,
        json={"diet_type": int(DietType.VEGAN)},
    )
    diet_id = create_res.json()["id"]

    forbidden_delete = client.delete(
        f"/api/v1/diet/{diet_id}",
        headers=other_user_headers,
    )
    assert forbidden_delete.status_code == 404

    missing_delete = client.delete("/api/v1/diet/999999", headers=auth_headers)
    assert missing_delete.status_code == 404


def test_diet_endpoints_require_authentication(client: TestClient):
    """All /api/v1/diet endpoints without a token must return 401 Unauthorized."""
    assert client.get("/api/v1/diet").status_code == 401
    assert (
        client.post(
            "/api/v1/diet",
            json={"diet_type": int(DietType.VEGAN)},
        ).status_code
        == 401
    )
    assert client.delete("/api/v1/diet/1").status_code == 401


# ---------------- SERVICE TESTS ----------------


def test_diet_service_crud_lifecycle(db_session: Session):
    """Verify diet_service add_diet, get_diets_by_user, and delete_diet inside db_session."""
    user = User(
        email="service_diet_tester@example.com",
        hashed_password="hashed-password-placeholder",
        name="Service",
        surname="Tester",
        user_name="ServiceDietTester",
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)

    # Create
    created = diet_service.add_diet(
        db=db_session,
        user_id=user.id,
        payload=DietCreate(diet_type=DietType.KETOGENIC),
    )
    assert created.id is not None
    assert created.user_id == user.id
    assert created.diet_type == int(DietType.KETOGENIC)

    # Read
    diets = diet_service.get_diets_by_user(db=db_session, user_id=user.id)
    assert len(diets) == 1
    assert diets[0].id == created.id

    # Duplicate raises 409
    with pytest.raises(HTTPException) as exc_info:
        diet_service.add_diet(
            db=db_session,
            user_id=user.id,
            payload=DietCreate(diet_type=DietType.KETOGENIC),
        )
    assert exc_info.value.status_code == 409

    # Delete
    diet_service.delete_diet(db=db_session, user_id=user.id, diet_id=created.id)
    assert diet_service.get_diets_by_user(db=db_session, user_id=user.id) == []

    # Deleting again raises 404
    with pytest.raises(HTTPException) as not_found_exc:
        diet_service.delete_diet(db=db_session, user_id=user.id, diet_id=created.id)
    assert not_found_exc.value.status_code == 404