"""An AI call can take 30 seconds; the request must not keep a database connection then.

A connection goes back to the pool when the session's transaction ends, so the
fake AI services below note whether a transaction was still open when called.
"""

import pytest

from app.main import app
from app.models.item import Item, ItemType
from app.models.recipe import Recipe
from app.services.image_moderator import get_image_moderator
from app.services.receipt_scanner import ExtractedLine, get_receipt_scanner
from app.services.receipt_storage import ReceiptStorage, get_receipt_storage
from app.services.recipe_generator import NoRecipeSuggestionError, get_recipe_generator
from tests.helpers import add_household, add_recipe, register_and_login

PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64


class FakeAI:
    """Plays the moderator, the receipt scanner and the recipe generator."""

    def __init__(self, db_session):
        self.db_session = db_session
        self.connection_held = []

    def _note(self):
        self.connection_held.append(self.db_session.in_transaction())

    def is_safe(self, image_bytes, mime_type):
        self._note()
        return True

    def extract(self, image_bytes, media_type, catalog_listing):
        self._note()
        return [
            ExtractedLine(raw_text="MILK", name="Milk", is_food=True,
                          catalog_item_id=41001, quantity=1, unit="l")
        ]

    def generate(self, prompt, preferences=None):
        self._note()
        raise NoRecipeSuggestionError("nothing fits")


@pytest.fixture
def ai(client, db_session, tmp_path):
    fake = FakeAI(db_session)
    storage = ReceiptStorage(tmp_path / "receipts", ttl_minutes=60)
    app.dependency_overrides[get_image_moderator] = lambda: fake
    app.dependency_overrides[get_receipt_scanner] = lambda: fake
    app.dependency_overrides[get_recipe_generator] = lambda: fake
    app.dependency_overrides[get_receipt_storage] = lambda: storage
    return fake


@pytest.fixture
def maya(client):
    return register_and_login(client, email="maya@example.com")


def test_publishing_and_editing_post_photos(client, db_session, maya, ai):
    user_id, headers = maya
    recipe = add_recipe(db_session, user_id)
    photo = [("images", ("a.png", PNG, "image/png"))]

    created = client.post(
        "/api/v1/posts", data={"recipe_id": str(recipe.meal_id)}, files=photo, headers=headers
    )
    edited = client.patch(
        f"/api/v1/posts/{created.json()['id']}", files=photo, headers=headers
    )

    assert (created.status_code, edited.status_code) == (201, 200)
    assert ai.connection_held == [False, False]
    assert len(edited.json()["image_urls"]) == 2


def test_uploading_a_recipe_photo(client, db_session, maya, ai):
    user_id, headers = maya
    recipe = add_recipe(db_session, user_id)

    response = client.put(
        f"/api/recipes/{recipe.meal_id}/photo",
        files={"file": ("a.png", PNG, "image/png")},
        headers=headers,
    )

    assert response.status_code == 200
    assert response.json()["image_url"]
    assert ai.connection_held == [False]


def test_generating_recipes(client, db_session, maya, ai):
    response = client.post("/api/recipes/generate", json={}, headers=maya[1])

    assert response.status_code == 422
    assert ai.connection_held == [False]
    assert db_session.query(Recipe).count() == 0


def test_scanning_a_receipt(client, db_session, maya, ai):
    user_id, headers = maya
    add_household(db_session, user_id)
    db_session.add(Item(id=41001, name="Milk", item_type=ItemType.INGREDIENT,
                        category="DAIRY_BREAKFAST", subcategory="MILK_YOGURT",
                        default_unit="ml"))
    db_session.commit()
    receipt = client.post(
        "/api/v1/receipts", files={"file": ("r.png", PNG, "image/png")}, headers=headers
    ).json()

    response = client.post(f"/api/v1/receipts/{receipt['receipt_id']}/scan", headers=headers)

    assert response.status_code == 200
    assert response.json()["candidates"][0]["matched_item_id"] == 41001
    assert ai.connection_held == [False]
    # The catalog was read before the scan and is not loaded again item by item.
    assert not db_session.in_transaction()
