"""API tests for household inventory (/api/v1/inventory) CRUD endpoints."""

import pytest

from app.models.household_member import HouseholdMember, HouseholdRole
from app.models.item import Item, ItemType
from tests.helpers import add_household, register_and_login

INVENTORY_URL = "/api/v1/inventory"


def seed_catalog_items(db_session):
    items = [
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
            id=81001,
            name="Air Fryer",
            item_type=ItemType.APPLIANCE,
            category="COOKING_APPLIANCE",
            subcategory="ELECTRIC_COOKER",
            default_unit=None,
        ),
    ]
    db_session.add_all(items)
    db_session.commit()


def test_inventory_crud_lifecycle_and_default_unit(client, db_session):
    seed_catalog_items(db_session)
    user_id, headers = register_and_login(client, email="chef@example.com")
    add_household(db_session, user_id, name="BeeChef House")

    # 1. Create quantity-tracked ingredient (omitting unit -> inherits Item.default_unit "g")
    create_res = client.post(
        INVENTORY_URL,
        json={"item_id": 23001, "quantity": 500, "location": "fridge"},
        headers=headers,
    )
    assert create_res.status_code == 201
    entry = create_res.json()
    assert entry["item_id"] == 23001
    assert entry["quantity"] == 500.0
    assert entry["unit"] == "g"
    assert entry["location"] == "fridge"
    assert entry["is_available"] is True
    assert entry["item"]["name"] == "Tomatoes"

    # 2. Duplicate (household_id, item_id) returns 409 Conflict
    dup_res = client.post(
        INVENTORY_URL,
        json={"item_id": 23001, "quantity": 250},
        headers=headers,
    )
    assert dup_res.status_code == 409
    assert dup_res.json()["detail"] == "Item already exists in household inventory"

    # 3. Create appliance entry -> forces quantity & unit to None
    app_res = client.post(
        INVENTORY_URL,
        json={"item_id": 81001, "quantity": 1, "unit": "piece", "location": "counter"},
        headers=headers,
    )
    assert app_res.status_code == 201
    app_entry = app_res.json()
    assert app_entry["quantity"] is None
    assert app_entry["unit"] is None
    assert app_entry["is_available"] is True

    # 4. List inventory with filters
    list_all = client.get(INVENTORY_URL, headers=headers)
    assert list_all.status_code == 200
    assert len(list_all.json()) == 2

    list_ing = client.get(
        INVENTORY_URL, params={"item_type": "ingredient"}, headers=headers
    )
    assert len(list_ing.json()) == 1
    assert list_ing.json()[0]["item"]["name"] == "Tomatoes"

    list_loc = client.get(
        INVENTORY_URL, params={"location": "counter"}, headers=headers
    )
    assert len(list_loc.json()) == 1
    assert list_loc.json()[0]["item"]["name"] == "Air Fryer"

    # 5. Update inventory entry
    patch_res = client.patch(
        f"{INVENTORY_URL}/{entry['id']}",
        json={"quantity": 0.1, "unit": "kg", "location": "pantry"},
        headers=headers,
    )
    assert patch_res.status_code == 200
    updated = patch_res.json()
    assert updated["quantity"] == 0.1
    assert updated["unit"] == "kg"
    assert updated["is_available"] is True
    assert updated["location"] == "pantry"
    assert updated["removed"] is False

    # 6. Quantity 0 (or less) uses the ingredient up: the entry is removed
    used_up = client.patch(
        f"{INVENTORY_URL}/{entry['id']}", json={"quantity": 0}, headers=headers
    )
    assert used_up.status_code == 200
    assert used_up.json()["removed"] is True
    assert used_up.json()["quantity"] == 0.0
    assert client.get(f"{INVENTORY_URL}/{entry['id']}", headers=headers).status_code == 404

    # An ingredient cannot be added with nothing in stock
    zero_create = client.post(
        INVENTORY_URL, json={"item_id": entry["item_id"], "quantity": 0}, headers=headers
    )
    assert zero_create.status_code == 400

    # 7. Delete inventory entry
    del_res = client.delete(f"{INVENTORY_URL}/{app_entry['id']}", headers=headers)
    assert del_res.status_code == 204

    get_deleted = client.get(f"{INVENTORY_URL}/{app_entry['id']}", headers=headers)
    assert get_deleted.status_code == 404


@pytest.mark.parametrize(
    ("quantity", "expected_status"), [(-0.1, 400), (0, 400), (0.1, 201)]
)
def test_added_ingredient_needs_a_quantity_above_zero(
    client, db_session, quantity, expected_status
):
    seed_catalog_items(db_session)
    user_id, headers = register_and_login(client, email="chef@example.com")
    add_household(db_session, user_id)

    response = client.post(
        INVENTORY_URL, json={"item_id": 23001, "quantity": quantity}, headers=headers
    )

    assert response.status_code == expected_status
    entries = client.get(INVENTORY_URL, headers=headers).json()
    assert len(entries) == (1 if expected_status == 201 else 0)


@pytest.mark.parametrize(("quantity", "removed"), [(-0.1, True), (0, True), (0.1, False)])
def test_editing_a_quantity_to_zero_or_less_removes_the_ingredient(
    client, db_session, quantity, removed
):
    seed_catalog_items(db_session)
    user_id, headers = register_and_login(client, email="chef@example.com")
    add_household(db_session, user_id)
    entry = client.post(
        INVENTORY_URL, json={"item_id": 23001, "quantity": 5}, headers=headers
    ).json()

    response = client.patch(
        f"{INVENTORY_URL}/{entry['id']}", json={"quantity": quantity}, headers=headers
    )

    assert response.status_code == 200
    assert response.json()["removed"] is removed
    entries = client.get(INVENTORY_URL, headers=headers).json()
    assert [item["quantity"] for item in entries] == ([] if removed else [quantity])


def test_appliance_availability_and_location_can_be_changed(client, db_session):
    seed_catalog_items(db_session)
    user_id, headers = register_and_login(client, email="chef@example.com")
    add_household(db_session, user_id)
    entry = client.post(
        INVENTORY_URL, json={"item_id": 81001, "location": "counter"}, headers=headers
    ).json()

    response = client.patch(
        f"{INVENTORY_URL}/{entry['id']}",
        json={"is_available": False, "location": "pantry"},
        headers=headers,
    )

    assert response.status_code == 200
    saved = client.get(f"{INVENTORY_URL}/{entry['id']}", headers=headers).json()
    assert saved["is_available"] is False
    assert saved["location"] == "pantry"

def test_user_without_household_gets_empty_list_and_404_on_write(client, db_session):
    seed_catalog_items(db_session)
    _, headers = register_and_login(client, email="nohouse@example.com")

    # Listing inventory when user has no household returns [] without creating one
    list_res = client.get(INVENTORY_URL, headers=headers)
    assert list_res.status_code == 200
    assert list_res.json() == []

    # Writing inventory when user has no household returns 404 Not Found
    post_res = client.post(
        INVENTORY_URL,
        json={"item_id": 23001, "quantity": 100},
        headers=headers,
    )
    assert post_res.status_code == 404
    assert post_res.json()["detail"] == "Household not found"


def test_household_isolation_and_membership_authorization(client, db_session):
    seed_catalog_items(db_session)
    user1_id, headers1 = register_and_login(client, email="user1@example.com")
    user2_id, headers2 = register_and_login(client, email="user2@example.com")
    member_id, member_headers = register_and_login(client, email="member@example.com")

    house1 = add_household(db_session, user1_id, name="House 1")
    add_household(db_session, user2_id, name="House 2")

    # Regular member of House 1 with MEMBER role
    db_session.add(
        HouseholdMember(
            user_id=member_id,
            household_id=house1.id,
            role=HouseholdRole.MEMBER,
        )
    )
    db_session.commit()

    # User 1 adds Tomatoes to House 1
    res1 = client.post(
        INVENTORY_URL,
        json={"item_id": 23001, "quantity": 300},
        headers=headers1,
    )
    assert res1.status_code == 201
    entry1_id = res1.json()["id"]

    # Member in House 1 can view and update House 1's inventory
    member_list = client.get(INVENTORY_URL, headers=member_headers)
    assert member_list.status_code == 200
    assert len(member_list.json()) == 1

    member_patch = client.patch(
        f"{INVENTORY_URL}/{entry1_id}",
        json={"quantity": 450},
        headers=member_headers,
    )
    assert member_patch.status_code == 200
    assert member_patch.json()["quantity"] == 450.0

    # User 2 lists their own inventory -> empty
    res2_list = client.get(INVENTORY_URL, headers=headers2)
    assert res2_list.status_code == 200
    assert res2_list.json() == []

    # User 2 querying non-member House 1 explicitly -> 404 Not Found (hides existence)
    res2_not_found = client.get(
        INVENTORY_URL, params={"household_id": house1.id}, headers=headers2
    )
    assert res2_not_found.status_code == 404
    assert res2_not_found.json()["detail"] == "Household not found"

    # User 2 cannot mutate User 1's entry -> 404 Not Found
    res2_patch = client.patch(
        f"{INVENTORY_URL}/{entry1_id}", json={"quantity": 999}, headers=headers2
    )
    assert res2_patch.status_code == 404


