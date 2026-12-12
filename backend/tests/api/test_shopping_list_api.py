"""API tests for household shopping lists (/api/v1/shopping-list)."""

from app.models.inventory_entry import InventoryEntry
from app.models.item import Item, ItemType
from app.models.household_member import HouseholdMember, HouseholdRole
from app.models.recipe import Recipe, RecipeStatus
from app.models.shopping_list import ShoppingList, ShoppingListEntry
from tests.helpers import add_household, register_and_login

SHOPPING_URL = "/api/v1/shopping-list"


def seed_catalog_items(db_session):
    db_session.add_all(
        [
            Item(
                id=23001,
                name="Tomatoes",
                item_type=ItemType.INGREDIENT,
                category="VEGETABLE",
                subcategory="FRUITING_VEGETABLES",
                default_unit="g",
            ),
            Item(
                id=51001,
                name="Salt",
                item_type=ItemType.INGREDIENT,
                category="SPICE_SAUCE",
                subcategory="DRY_SPICE",
                default_unit="g",
            ),
            Item(
                id=23002,
                name="Onions",
                item_type=ItemType.INGREDIENT,
                category="VEGETABLE",
                subcategory="ROOT_VEGETABLES",
                default_unit="g",
            ),
            Item(
                id=11001,
                name="Lemon",
                item_type=ItemType.INGREDIENT,
                category="FRUIT",
                subcategory="CITRUS",
                default_unit="piece",
            ),
            Item(
                id=11002,
                name="Lime",
                item_type=ItemType.INGREDIENT,
                category="FRUIT",
                subcategory="CITRUS",
                default_unit="piece",
            ),
            Item(
                id=11003,
                name="Peach",
                item_type=ItemType.INGREDIENT,
                category="FRUIT",
                subcategory="STONE_FRUIT",
                default_unit="piece",
            ),
            Item(
                id=12001,
                name="Apple",
                item_type=ItemType.INGREDIENT,
                category="FRUIT",
                subcategory="TREE_FRUIT",
                default_unit="piece",
            ),
            Item(
                id=13001,
                name="Banana",
                item_type=ItemType.INGREDIENT,
                category="FRUIT",
                subcategory="TROPICAL",
                default_unit="piece",
            ),
            Item(
                id=11006,
                name="Lemon Juice",
                item_type=ItemType.INGREDIENT,
                category="FRUIT",
                subcategory="CITRUS",
                default_unit="ml",
            ),
            Item(
                id=11007,
                name="Cinnamon",
                item_type=ItemType.INGREDIENT,
                category="SPICE_SAUCE",
                subcategory="DRY_SPICE",
                default_unit="tsp",
            ),
            Item(
                id=11008,
                name="Milk",
                item_type=ItemType.INGREDIENT,
                category="DAIRY_BREAKFAST",
                subcategory="MILK_YOGURT",
                default_unit="ml",
            ),
            Item(
                id=52001,
                name="Rice Pack",
                item_type=ItemType.INGREDIENT,
                category="GRAIN_LEGUME",
                subcategory="GRAIN",
                default_unit="pack",
            ),
            Item(
                id=81001,
                name="Air Fryer",
                item_type=ItemType.APPLIANCE,
                category="COOKING_APPLIANCE",
                subcategory="ELECTRIC_COOKER",
            ),
        ]
    )
    db_session.commit()


def test_shopping_list_crud_and_last_entry_deletes_list(client, db_session):
    seed_catalog_items(db_session)
    user_id, headers = register_and_login(client, email="shopper@example.com")
    household = add_household(db_session, user_id)
    params = {"household_id": household.id}

    assert client.get(SHOPPING_URL, params=params, headers=headers).json() is None

    add_response = client.post(
        f"{SHOPPING_URL}/entries",
        params=params,
        json={"item_id": 23001, "quantity": 2, "unit": "kg"},
        headers=headers,
    )
    assert add_response.status_code == 201
    saved_list = add_response.json()
    assert saved_list["household_id"] == household.id
    assert len(saved_list["entries"]) == 1
    entry = saved_list["entries"][0]
    assert entry["item"]["name"] == "Tomatoes"
    assert entry["quantity"] == 2
    assert entry["unit"] == "kg"
    assert entry["is_bought"] is False

    duplicate = client.post(
        f"{SHOPPING_URL}/entries",
        params=params,
        json={"item_id": 23001},
        headers=headers,
    )
    assert duplicate.status_code == 409

    updated = client.patch(
        f"{SHOPPING_URL}/entries/{entry['id']}",
        params=params,
        json={"is_bought": True, "quantity": 1.5},
        headers=headers,
    )
    assert updated.status_code == 200
    assert updated.json()["entries"][0]["is_bought"] is True
    assert updated.json()["entries"][0]["quantity"] == 1.5

    removed = client.delete(
        f"{SHOPPING_URL}/entries/{entry['id']}", params=params, headers=headers
    )
    assert removed.status_code == 204
    assert client.get(SHOPPING_URL, params=params, headers=headers).json() is None
    assert db_session.query(ShoppingList).count() == 0
    assert db_session.query(ShoppingListEntry).count() == 0


def test_generation_replaces_list_with_depleted_stock_and_history_essentials(
    client, db_session
):
    seed_catalog_items(db_session)
    user_id, headers = register_and_login(client, email="generator@example.com")
    household = add_household(db_session, user_id)
    params = {"household_id": household.id}

    db_session.add_all(
        [
            InventoryEntry(
                household_id=household.id,
                item_id=23001,
                is_available=True,
                quantity=299,
                unit="g",
            ),
            InventoryEntry(
                household_id=household.id,
                item_id=51001,
                is_available=False,
                quantity=0,
                unit="g",
            ),
            InventoryEntry(
                household_id=household.id,
                item_id=23002,
                is_available=True,
                quantity=300,
                unit="g",
            ),
            InventoryEntry(
                household_id=household.id,
                item_id=11001,
                is_available=True,
                quantity=1,
                unit="piece",
            ),
            InventoryEntry(
                household_id=household.id,
                item_id=11002,
                is_available=True,
                quantity=1.1,
                unit="piece",
            ),
            InventoryEntry(
                household_id=household.id,
                item_id=12001,
                is_available=False,
                quantity=0,
                unit="piece",
            ),
            InventoryEntry(
                household_id=household.id,
                item_id=13001,
                is_available=True,
                quantity=1,
                unit="piece",
            ),
            InventoryEntry(
                household_id=household.id,
                item_id=11006,
                is_available=False,
                quantity=0,
                unit="ml",
            ),
            InventoryEntry(
                household_id=household.id,
                item_id=11007,
                is_available=False,
                quantity=0,
                unit="tsp",
            ),
            InventoryEntry(
                household_id=household.id,
                item_id=11008,
                is_available=True,
                quantity=200,
                unit="ml",
            ),
            InventoryEntry(
                household_id=household.id,
                item_id=52001,
                is_available=True,
                quantity=1,
                unit="pack",
            ),
        ]
    )
    db_session.commit()
    history_item_ids = (23001, 23002, 11001, 11002, 11006, 11007)
    db_session.add(
        Recipe(
            user_id=user_id,
            household_id=household.id,
            title="Household history recipe",
            status=RecipeStatus.APPROVED,
            ingredients=[
                {
                    "item_id": item_id,
                    "name": f"Ingredient {item_id}",
                    "quantity": 1,
                    "unit": "g",
                }
                for item_id in history_item_ids
            ],
            blocks=[],
        )
    )
    other_member_id, _ = register_and_login(
        client, email="another-household-member@example.com"
    )
    db_session.add(
        HouseholdMember(
            user_id=other_member_id,
            household_id=household.id,
            role=HouseholdRole.MEMBER,
        )
    )
    db_session.add(
        Recipe(
            user_id=other_member_id,
            household_id=household.id,
            title="Another member's cooked recipe",
            status=RecipeStatus.APPROVED,
            ingredients=[
                {
                    "item_id": 11003,
                    "name": "Peach",
                    "quantity": 1,
                    "unit": "piece",
                }
            ],
            blocks=[],
        )
    )
    db_session.commit()

    generated = client.post(
        f"{SHOPPING_URL}/generate", params=params, headers=headers
    )
    assert generated.status_code == 200
    generated_entries = generated.json()["entries"]
    assert [entry["item"]["name"] for entry in generated_entries] == [
        "Banana",
        "Cinnamon",
        "Lemon",
        "Lemon Juice",
        "Milk",
        "Peach",
        "Rice Pack",
        "Tomatoes",
    ]
    generated_by_name = {
        entry["item"]["name"]: entry for entry in generated_entries
    }
    assert generated_by_name["Tomatoes"]["quantity"] == 1
    assert generated_by_name["Tomatoes"]["unit"] == "kg"
    for item_name in ("Banana", "Lemon", "Peach"):
        assert generated_by_name[item_name]["quantity"] == 3
        assert generated_by_name[item_name]["unit"] == "piece"
    assert generated_by_name["Lemon Juice"]["quantity"] == 1
    assert generated_by_name["Lemon Juice"]["unit"] == "l"
    assert generated_by_name["Cinnamon"]["quantity"] == 1
    assert generated_by_name["Cinnamon"]["unit"] == "pack"
    assert generated_by_name["Milk"]["quantity"] == 1
    assert generated_by_name["Milk"]["unit"] == "l"
    assert generated_by_name["Rice Pack"]["quantity"] == 1
    assert generated_by_name["Rice Pack"]["unit"] == "pack"

    added = client.post(
        f"{SHOPPING_URL}/entries",
        params=params,
        json={"item_id": 23002},
        headers=headers,
    )
    assert added.status_code == 201
    assert len(added.json()["entries"]) == 9

    regenerated = client.post(
        f"{SHOPPING_URL}/generate", params=params, headers=headers
    )
    assert regenerated.status_code == 200
    assert [entry["item"]["name"] for entry in regenerated.json()["entries"]] == [
        "Banana",
        "Cinnamon",
        "Lemon",
        "Lemon Juice",
        "Milk",
        "Peach",
        "Rice Pack",
        "Tomatoes",
    ]
    assert db_session.query(ShoppingList).count() == 1
    assert db_session.query(ShoppingListEntry).count() == 8


def test_shopping_list_rejects_nonmembers_and_noningredients(client, db_session):
    seed_catalog_items(db_session)
    owner_id, owner_headers = register_and_login(
        client, email="owner-shopper@example.com"
    )
    other_id, other_headers = register_and_login(
        client, email="other-shopper@example.com"
    )
    household = add_household(db_session, owner_id)
    params = {"household_id": household.id}

    forbidden_house = client.get(SHOPPING_URL, params=params, headers=other_headers)
    assert forbidden_house.status_code == 404

    appliance = client.post(
        f"{SHOPPING_URL}/entries",
        params=params,
        json={"item_id": 81001},
        headers=owner_headers,
    )
    assert appliance.status_code == 404


def test_clear_shopping_list_deletes_entries(client, db_session):
    seed_catalog_items(db_session)
    user_id, headers = register_and_login(client, email="clear-shopper@example.com")
    household = add_household(db_session, user_id)
    params = {"household_id": household.id}
    for item_id in (23001, 51001):
        response = client.post(
            f"{SHOPPING_URL}/entries",
            params=params,
            json={"item_id": item_id},
            headers=headers,
        )
        assert response.status_code == 201

    cleared = client.delete(SHOPPING_URL, params=params, headers=headers)
    assert cleared.status_code == 204
    assert client.get(SHOPPING_URL, params=params, headers=headers).json() is None
    assert db_session.query(ShoppingListEntry).count() == 0
