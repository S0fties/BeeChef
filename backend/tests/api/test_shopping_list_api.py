"""API tests for household shopping lists (/api/v1/shopping-list)."""

import pytest

from app.models.inventory_entry import InventoryEntry
from app.models.item import Item, ItemType
from app.models.household_member import HouseholdMember, HouseholdRole
from app.models.recipe import Recipe, RecipeStatus
from app.models.shopping_list import (
    ShoppingList,
    ShoppingListEntry,
    ShoppingTrip,
    ShoppingTripItem,
)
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
    assert entry["is_manual"] is True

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
    for entry in generated_entries:
        assert entry["quantity"] is None
        assert entry["unit"] is None
        assert entry["is_manual"] is False

    # Manually add Onions (not low stock) and tick Tomatoes as bought.
    added = client.post(
        f"{SHOPPING_URL}/entries",
        params=params,
        json={"item_id": 23002},
        headers=headers,
    )
    assert added.status_code == 201
    added_entries = added.json()["entries"]
    assert len(added_entries) == 9
    onions_entry = next(e for e in added_entries if e["item_id"] == 23002)
    assert onions_entry["is_manual"] is True
    assert onions_entry["quantity"] is None
    assert onions_entry["unit"] is None

    tomatoes_entry = next(e for e in added_entries if e["item_id"] == 23001)
    ticked = client.patch(
        f"{SHOPPING_URL}/entries/{tomatoes_entry['id']}",
        params=params,
        json={"is_bought": True},
        headers=headers,
    )
    assert ticked.status_code == 200

    # Restock Milk in inventory so it is no longer low stock.
    milk_inv = (
        db_session.query(InventoryEntry)
        .filter_by(household_id=household.id, item_id=11008)
        .one()
    )
    milk_inv.quantity = 1500
    db_session.commit()

    # Regenerate must KEEP manual Onions & bought Tomatoes, and remove restocked Milk.
    regenerated = client.post(
        f"{SHOPPING_URL}/generate", params=params, headers=headers
    )
    assert regenerated.status_code == 200
    regen_entries = regenerated.json()["entries"]
    assert [entry["item"]["name"] for entry in regen_entries] == [
        "Banana",
        "Cinnamon",
        "Lemon",
        "Lemon Juice",
        "Onions",
        "Peach",
        "Rice Pack",
        "Tomatoes",
    ]
    regen_by_id = {entry["item_id"]: entry for entry in regen_entries}
    assert regen_by_id[23002]["is_manual"] is True
    assert regen_by_id[23001]["is_bought"] is True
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


def test_generate_preserves_manual_items_when_no_low_stock_found(client, db_session):
    seed_catalog_items(db_session)
    user_id, headers = register_and_login(client, email="manual-keep@example.com")
    household = add_household(db_session, user_id)
    params = {"household_id": household.id}

    added = client.post(
        f"{SHOPPING_URL}/entries",
        params=params,
        json={"item_id": 23001},
        headers=headers,
    )
    assert added.status_code == 201

    regenerated = client.post(
        f"{SHOPPING_URL}/generate", params=params, headers=headers
    )
    assert regenerated.status_code == 200
    assert [e["item_id"] for e in regenerated.json()["entries"]] == [23001]
    assert regenerated.json()["entries"][0]["is_manual"] is True


def test_complete_shopping_trip_inventory_sync_and_history(client, db_session):
    seed_catalog_items(db_session)
    user_id, headers = register_and_login(client, email="completer@example.com")
    other_id, other_headers = register_and_login(client, email="outsider-hist@example.com")
    household = add_household(db_session, user_id)
    params = {"household_id": household.id}

    # Existing low-stock Tomatoes (200 g) and Milk (250 ml) in inventory
    db_session.add_all(
        [
            InventoryEntry(
                household_id=household.id,
                item_id=23001,
                is_available=True,
                quantity=200,
                unit="g",
            ),
            InventoryEntry(
                household_id=household.id,
                item_id=11008,
                is_available=True,
                quantity=250,
                unit="ml",
            ),
        ]
    )
    db_session.commit()

    # Add 3 items to shopping list: Tomatoes, Milk, Lemon
    for item_id in (23001, 11008, 11001):
        res = client.post(
            f"{SHOPPING_URL}/entries",
            params=params,
            json={"item_id": item_id},
            headers=headers,
        )
        assert res.status_code == 201

    # Completing with 0 bought items fails with 400
    fail_empty = client.post(
        f"{SHOPPING_URL}/complete",
        params=params,
        json={"sync_to_inventory": False, "keep_unbought": True},
        headers=headers,
    )
    assert fail_empty.status_code == 400

    current_list = client.get(SHOPPING_URL, params=params, headers=headers).json()
    by_item = {e["item_id"]: e for e in current_list["entries"]}

    # Mark Tomatoes and Milk as bought; leave Lemon unbought
    for iid in (23001, 11008):
        res = client.patch(
            f"{SHOPPING_URL}/entries/{by_item[iid]['id']}",
            params=params,
            json={"is_bought": True},
            headers=headers,
        )
        assert res.status_code == 200

    # Unit mismatch (entering 'piece' for Tomatoes stored in 'g') rolls back atomically
    conflict = client.post(
        f"{SHOPPING_URL}/complete",
        params=params,
        json={
            "sync_to_inventory": True,
            "keep_unbought": True,
            "items": [
                {
                    "entry_id": by_item[23001]["id"],
                    "add_to_inventory": True,
                    "quantity": 2,
                    "unit": "piece",
                },
                {
                    "entry_id": by_item[11008]["id"],
                    "add_to_inventory": True,
                    "quantity": None,
                    "unit": None,
                },
            ],
        },
        headers=headers,
    )
    assert conflict.status_code == 409
    assert db_session.query(ShoppingTrip).count() == 0
    assert db_session.query(ShoppingListEntry).count() == 3

    # Complete successfully:
    # - Tomatoes: +1 kg -> 1200 g in inventory
    # - Milk: quantity=None -> converts low-stock 250 ml to binary "In stock" (quantity=None)
    # - Lemon stays on active list (keep_unbought=True)
    completed = client.post(
        f"{SHOPPING_URL}/complete",
        params=params,
        json={
            "sync_to_inventory": True,
            "keep_unbought": True,
            "items": [
                {
                    "entry_id": by_item[23001]["id"],
                    "add_to_inventory": True,
                    "quantity": 1,
                    "unit": "kg",
                    "location": "fridge",
                },
                {
                    "entry_id": by_item[11008]["id"],
                    "add_to_inventory": True,
                    "quantity": None,
                    "unit": None,
                },
            ],
        },
        headers=headers,
    )
    assert completed.status_code == 200
    body = completed.json()
    assert body["synced_inventory_count"] == 2
    assert body["trip"]["synced_to_inventory"] is True
    assert len(body["trip"]["items"]) == 2
    assert [e["item_id"] for e in body["remaining_list"]["entries"]] == [11001]

    # Verify inventory updates
    tomatoes_inv = (
        db_session.query(InventoryEntry)
        .filter_by(household_id=household.id, item_id=23001)
        .one()
    )
    assert tomatoes_inv.quantity == 1200.0
    assert tomatoes_inv.unit == "g"
    assert tomatoes_inv.location == "fridge"

    milk_inv = (
        db_session.query(InventoryEntry)
        .filter_by(household_id=household.id, item_id=11008)
        .one()
    )
    assert milk_inv.is_available is True
    assert milk_inv.quantity is None
    assert milk_inv.unit is None

    # Verify history listing and non-member privacy
    history = client.get(f"{SHOPPING_URL}/history", params=params, headers=headers)
    assert history.status_code == 200
    trips = history.json()
    assert len(trips) == 1
    trip_id = trips[0]["id"]
    assert {i["item_name"] for i in trips[0]["items"]} == {"Milk", "Tomatoes"}

    forbidden = client.get(
        f"{SHOPPING_URL}/history", params=params, headers=other_headers
    )
    assert forbidden.status_code == 404

    # Re-add past trip items to active list (Lemon already on list, Milk & Tomatoes added)
    readded = client.post(
        f"{SHOPPING_URL}/history/{trip_id}/readd", params=params, headers=headers
    )
    assert readded.status_code == 200
    assert sorted(e["item_id"] for e in readded.json()["entries"]) == [
        11001,
        11008,
        23001,
    ]

    # Delete trip from history
    deleted = client.delete(
        f"{SHOPPING_URL}/history/{trip_id}", params=params, headers=headers
    )
    assert deleted.status_code == 204
    assert (
        client.get(f"{SHOPPING_URL}/history", params=params, headers=headers).json()
        == []
    )
    assert db_session.query(ShoppingTripItem).count() == 0


@pytest.mark.parametrize(
    ("quantity", "expected_status"), [(-0.1, 400), (0, 400), (0.1, 200)]
)
def test_bought_item_needs_a_quantity_above_zero(
    client, db_session, quantity, expected_status
):
    seed_catalog_items(db_session)
    user_id, headers = register_and_login(client, email="shopper@example.com")
    household = add_household(db_session, user_id)
    params = {"household_id": household.id}
    added = client.post(
        f"{SHOPPING_URL}/entries", params=params, json={"item_id": 23001}, headers=headers
    )
    entry_id = added.json()["entries"][0]["id"]
    client.patch(
        f"{SHOPPING_URL}/entries/{entry_id}",
        params=params,
        json={"is_bought": True},
        headers=headers,
    )

    response = client.post(
        f"{SHOPPING_URL}/complete",
        params=params,
        json={
            "sync_to_inventory": True,
            "items": [{"entry_id": entry_id, "quantity": quantity, "unit": "g"}],
        },
        headers=headers,
    )

    assert response.status_code == expected_status
    stock = [entry.quantity for entry in db_session.query(InventoryEntry).all()]
    assert stock == ([quantity] if expected_status == 200 else [])
    assert db_session.query(ShoppingTrip).count() == len(stock)


def _list_with_one_bought_item(client, db_session, bought_item_id=23001):
    """A list with one bought item and an unbought lemon; returns (household, params, headers)."""
    seed_catalog_items(db_session)
    user_id, headers = register_and_login(client, email="shopper@example.com")
    household = add_household(db_session, user_id)
    params = {"household_id": household.id}
    for item_id in (bought_item_id, 11001):
        added = client.post(
            f"{SHOPPING_URL}/entries", params=params, json={"item_id": item_id}, headers=headers
        )
        assert added.status_code == 201, added.text
    entry_id = next(e["id"] for e in added.json()["entries"] if e["item_id"] == bought_item_id)
    ticked = client.patch(
        f"{SHOPPING_URL}/entries/{entry_id}",
        params=params,
        json={"is_bought": True},
        headers=headers,
    )
    assert ticked.status_code == 200
    return entry_id, params, headers


def test_trip_without_inventory_sync_leaves_the_inventory_unchanged(client, db_session):
    _, params, headers = _list_with_one_bought_item(client, db_session)

    completed = client.post(
        f"{SHOPPING_URL}/complete",
        params=params,
        json={"sync_to_inventory": False, "keep_unbought": True},
        headers=headers,
    )

    assert completed.status_code == 200
    assert completed.json()["synced_inventory_count"] == 0
    assert completed.json()["trip"]["synced_to_inventory"] is False
    assert db_session.query(InventoryEntry).count() == 0
    assert db_session.query(ShoppingTrip).count() == 1


def test_trip_without_keeping_unbought_items_deletes_the_list(client, db_session):
    _, params, headers = _list_with_one_bought_item(client, db_session)

    completed = client.post(
        f"{SHOPPING_URL}/complete",
        params=params,
        json={"sync_to_inventory": False, "keep_unbought": False},
        headers=headers,
    )

    assert completed.status_code == 200
    assert completed.json()["remaining_list"] is None
    assert client.get(SHOPPING_URL, params=params, headers=headers).json() is None
    assert db_session.query(ShoppingListEntry).count() == 0
    trips = client.get(f"{SHOPPING_URL}/history", params=params, headers=headers).json()
    assert [item["item_name"] for item in trips[0]["items"]] == ["Tomatoes"]


def test_bought_quantity_without_any_unit_changes_nothing(client, db_session):
    db_session.add(
        Item(
            id=99001,
            name="Homemade Stock",
            item_type=ItemType.INGREDIENT,
            category="SPICE_SAUCE",
            subcategory="DRY_SPICE",
            default_unit=None,
        )
    )
    db_session.commit()
    entry_id, params, headers = _list_with_one_bought_item(client, db_session, 99001)

    response = client.post(
        f"{SHOPPING_URL}/complete",
        params=params,
        json={
            "sync_to_inventory": True,
            "items": [{"entry_id": entry_id, "quantity": 2, "unit": None}],
        },
        headers=headers,
    )

    assert response.status_code == 400
    assert "Homemade Stock" in response.json()["detail"]
    assert db_session.query(ShoppingTrip).count() == 0
    assert db_session.query(InventoryEntry).count() == 0
    assert db_session.query(ShoppingListEntry).count() == 2


def test_newly_created_ingredient_can_be_added_to_the_list(client, db_session):
    user_id, headers = register_and_login(client, email="shopper@example.com")
    params = {"household_id": add_household(db_session, user_id).id}
    created = client.post(
        "/api/v1/items",
        json={
            "name": "Dragon Fruit",
            "item_type": "ingredient",
            "category": "FRUIT",
            "subcategory": "CITRUS",
            "default_unit": "piece",
        },
        headers=headers,
    )
    assert created.status_code == 201, created.text

    added = client.post(
        f"{SHOPPING_URL}/entries",
        params=params,
        json={"item_id": created.json()["id"]},
        headers=headers,
    )

    assert added.status_code == 201
    assert [entry["item"]["name"] for entry in added.json()["entries"]] == ["Dragon Fruit"]
