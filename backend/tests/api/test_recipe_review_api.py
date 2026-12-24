"""API tests for reviewing a generated recipe (FR-28 - FR-33).

View the details, edit amounts before deciding (UC review A1), approve (inventory is
deducted exactly once, all or nothing) or reject (inventory untouched).
"""

from uuid import uuid4

from sqlalchemy.exc import SQLAlchemyError

from app.models.inventory_entry import InventoryEntry
from app.models.recipe import Recipe, RecipeConsumption, RecipeStatus
from app.services import recipe_service
from tests.api.test_recipes_api import _make_household, _make_item, _make_structured_recipe
from tests.helpers import register_and_login

BLOCKS = [b.model_dump(mode="json") for b in _make_structured_recipe().blocks]


def _kitchen(db_session, user_id, *other_member_ids):
    """Household with eggs (6 piece), flour (1 kg) and salt tracked by availability only."""
    household_id = _make_household(db_session, user_id, *other_member_ids)
    eggs = _make_item(db_session, f"Eggs {household_id}")
    flour = _make_item(db_session, f"Flour {household_id}")
    salt = _make_item(db_session, f"Salt {household_id}")
    db_session.add_all(
        [
            InventoryEntry(household_id=household_id, item_id=eggs, quantity=6, unit="piece"),
            InventoryEntry(household_id=household_id, item_id=flour, quantity=1, unit="kg"),
            InventoryEntry(household_id=household_id, item_id=salt),  # no amount tracked
        ]
    )
    db_session.commit()
    return household_id, {"eggs": eggs, "flour": flour, "salt": salt}


def _ingredient(item_id, name, quantity, unit, missing=False):
    return {"item_id": item_id, "name": name, "quantity": quantity, "unit": unit, "missing": missing}


def _suggestion(db_session, user_id, household_id, ingredients, title="Pancakes", group_id=None):
    recipe = Recipe(
        user_id=user_id,
        household_id=household_id,
        suggestion_group_id=group_id,
        title=title,
        total_prep_minutes=20,
        servings=2,
        tags=["breakfast"],
        ingredients=ingredients,
        required_appliances=["Oven"],
        blocks=BLOCKS,
        status=RecipeStatus.SUGGESTED,
    )
    db_session.add(recipe)
    db_session.commit()
    db_session.refresh(recipe)
    return recipe


def _pancakes(db_session, user_id, household_id, items, **kwargs):
    return _suggestion(
        db_session,
        user_id,
        household_id,
        [
            _ingredient(items["eggs"], "Eggs", 2, "piece"),
            _ingredient(items["flour"], "Flour", 200, "g"),
        ],
        **kwargs,
    )


def _stock(db_session, household_id):
    """{item_id: quantity} of the household's inventory, read fresh from the database."""
    db_session.expire_all()
    return {
        entry.item_id: entry.quantity
        for entry in db_session.query(InventoryEntry).filter_by(household_id=household_id)
    }


def _approve(client, recipe, headers):
    return client.post(f"/api/recipes/{recipe.meal_id}/approve", headers=headers)


def _reject(client, recipe, headers):
    return client.post(f"/api/recipes/{recipe.meal_id}/reject", headers=headers)


# ---------- FR-28: details for review ----------

def test_generated_recipe_details_are_shown_for_review(client, db_session):
    user_id, headers = register_and_login(client, email="details@example.com")
    household_id, items = _kitchen(db_session, user_id)
    recipe = _pancakes(db_session, user_id, household_id, items)

    res = client.get(f"/api/recipes/{recipe.meal_id}", headers=headers)

    assert res.status_code == 200
    data = res.json()
    assert data["title"] == "Pancakes"
    assert data["status"] == "suggested"
    assert data["servings"] == 2
    assert [i["name"] for i in data["ingredients"]] == ["Eggs", "Flour"]
    assert data["required_appliances"] == ["Oven"]
    assert data["blocks"][0]["steps"][0]["instruction_text"]


# ---------- FR-29 / FR-31: approve records the decision and deducts ----------

def test_approve_records_the_decision_and_deducts_ingredients(client, db_session):
    user_id, headers = register_and_login(client, email="approve@example.com")
    household_id, items = _kitchen(db_session, user_id)
    recipe = _pancakes(db_session, user_id, household_id, items)

    res = _approve(client, recipe, headers)

    assert res.status_code == 200, res.text
    body = res.json()
    assert body["already_processed"] is False
    assert body["recipe"]["status"] == "approved"
    assert body["recipe"]["decided_at"] is not None
    lines = {line["name"]: line for line in body["deductions"]}
    assert lines["Eggs"]["deducted"] == 2 and lines["Eggs"]["remaining"] == 4
    # 200 g of flour comes out of a stock kept in kg.
    assert lines["Flour"]["deducted"] == 0.2 and lines["Flour"]["unit"] == "kg"

    stock = _stock(db_session, household_id)
    assert stock[items["eggs"]] == 4
    assert stock[items["flour"]] == 0.8

    db_session.expire_all()
    saved = db_session.get(Recipe, recipe.meal_id)
    assert saved.status == RecipeStatus.APPROVED
    assert saved.decided_by_user_id == user_id


def test_approve_skips_missing_untracked_and_availability_only_ingredients(client, db_session):
    user_id, headers = register_and_login(client, email="skips@example.com")
    household_id, items = _kitchen(db_session, user_id)
    recipe = _suggestion(
        db_session,
        user_id,
        household_id,
        [
            _ingredient(items["eggs"], "Eggs", 1, "piece"),
            _ingredient(items["salt"], "Salt", 1, "tsp"),  # tracked as available only
            _ingredient(None, "Water", 200, "ml"),  # pantry staple, not tracked
            _ingredient(None, "Basil", 10, "g", missing=True),  # had to be bought
        ],
    )

    res = _approve(client, recipe, headers)

    assert res.status_code == 200, res.text
    statuses = {line["name"]: line["status"] for line in res.json()["deductions"]}
    assert statuses == {
        "Eggs": "deducted",
        "Salt": "availability_only",
        "Water": "untracked",
        "Basil": "missing",
    }
    stock = _stock(db_session, household_id)
    assert stock[items["eggs"]] == 5
    assert stock[items["salt"]] is None  # still there, unchanged


def test_approve_takes_only_what_is_in_stock(client, db_session):
    user_id, headers = register_and_login(client, email="partialstock@example.com")
    household_id, items = _kitchen(db_session, user_id)
    recipe = _suggestion(
        db_session, user_id, household_id, [_ingredient(items["eggs"], "Eggs", 10, "piece")]
    )

    res = _approve(client, recipe, headers)

    assert res.status_code == 200
    line = res.json()["deductions"][0]
    assert line["status"] == "partial" and line["deducted"] == 6 and line["remaining"] == 0
    assert items["eggs"] not in _stock(db_session, household_id)  # used up: removed


def test_approving_one_suggestion_removes_the_rest_of_its_batch(client, db_session):
    user_id, headers = register_and_login(client, email="batch@example.com")
    household_id, items = _kitchen(db_session, user_id)
    group = uuid4()
    chosen = _pancakes(db_session, user_id, household_id, items, title="Chosen", group_id=group)
    other_a = _pancakes(db_session, user_id, household_id, items, title="Other A", group_id=group)
    other_b = _pancakes(db_session, user_id, household_id, items, title="Other B", group_id=group)

    res = _approve(client, chosen, headers)

    assert res.status_code == 200
    assert set(res.json()["not_chosen_ids"]) == {str(other_a.meal_id), str(other_b.meal_id)}
    db_session.expire_all()
    assert db_session.get(Recipe, other_a.meal_id) is None
    assert db_session.get(Recipe, other_b.meal_id) is None


# ---------- FR-32: deducted only once ----------

def test_repeated_approval_deducts_only_once(client, db_session):
    user_id, headers = register_and_login(client, email="once@example.com")
    household_id, items = _kitchen(db_session, user_id)
    recipe = _pancakes(db_session, user_id, household_id, items)

    first = _approve(client, recipe, headers)
    second = _approve(client, recipe, headers)

    assert first.status_code == second.status_code == 200
    assert second.json()["already_processed"] is True
    # The repeat reports what the first approval took.
    assert {line["name"] for line in second.json()["deductions"]} == {
        f"Eggs {household_id}", f"Flour {household_id}",
    }
    stock = _stock(db_session, household_id)
    assert stock[items["eggs"]] == 4
    assert stock[items["flour"]] == 0.8
    assert db_session.query(RecipeConsumption).filter_by(meal_id=recipe.meal_id).count() == 2


# ---------- FR-33 / UC review E1: a failed deduction changes nothing ----------

def test_deduction_with_incompatible_units_changes_nothing(client, db_session):
    user_id, headers = register_and_login(client, email="units@example.com")
    household_id, items = _kitchen(db_session, user_id)
    recipe = _suggestion(
        db_session,
        user_id,
        household_id,
        [
            _ingredient(items["flour"], "Flour", 100, "g"),  # fine on its own
            _ingredient(items["eggs"], "Eggs", 100, "g"),  # eggs are counted in pieces
        ],
    )
    before = _stock(db_session, household_id)

    res = _approve(client, recipe, headers)

    assert res.status_code == 409
    assert "Nothing was deducted" in res.json()["detail"]
    assert _stock(db_session, household_id) == before  # not even the flour
    db_session.expire_all()
    assert db_session.get(Recipe, recipe.meal_id).status == RecipeStatus.SUGGESTED


def test_deduction_with_a_missing_unit_changes_nothing(client, db_session):
    user_id, headers = register_and_login(client, email="nounit@example.com")
    household_id, items = _kitchen(db_session, user_id)
    recipe = _suggestion(
        db_session,
        user_id,
        household_id,
        [
            _ingredient(items["eggs"], "Eggs", 2, "piece"),  # fine on its own
            _ingredient(items["flour"], "Flour", 200, None),  # stocked in kg
        ],
    )
    before = _stock(db_session, household_id)

    res = _approve(client, recipe, headers)

    assert res.status_code == 409
    assert "Choose a unit for 'Flour'" in res.json()["detail"]
    assert _stock(db_session, household_id) == before
    assert db_session.get(Recipe, recipe.meal_id).status == RecipeStatus.SUGGESTED

def test_database_failure_during_approval_changes_nothing(client, db_session, monkeypatch):
    user_id, headers = register_and_login(client, email="dbfail@example.com")
    household_id, items = _kitchen(db_session, user_id)
    recipe = _pancakes(db_session, user_id, household_id, items)
    before = _stock(db_session, household_id)

    def broken(*args, **kwargs):
        raise SQLAlchemyError("connection lost")

    # Fails after the deductions were applied in the session, before the commit.
    monkeypatch.setattr(recipe_service, "_delete_other_suggestions", broken)

    res = _approve(client, recipe, headers)

    assert res.status_code == 500
    assert "Nothing was deducted" in res.json()["detail"]
    assert _stock(db_session, household_id) == before
    db_session.expire_all()
    assert db_session.get(Recipe, recipe.meal_id).status == RecipeStatus.SUGGESTED
    assert db_session.query(RecipeConsumption).filter_by(meal_id=recipe.meal_id).count() == 0


# ---------- FR-30 / UC review A2: reject ----------

def test_reject_records_the_decision_and_keeps_inventory(client, db_session):
    user_id, headers = register_and_login(client, email="reject@example.com")
    household_id, items = _kitchen(db_session, user_id)
    recipe = _pancakes(db_session, user_id, household_id, items)
    before = _stock(db_session, household_id)

    res = _reject(client, recipe, headers)

    assert res.status_code == 200
    assert res.json()["status"] == "rejected"
    assert res.json()["decided_at"] is not None
    assert _stock(db_session, household_id) == before
    # Rejecting again is harmless; approving afterwards is refused.
    assert _reject(client, recipe, headers).status_code == 200
    assert _approve(client, recipe, headers).status_code == 409
    assert _stock(db_session, household_id) == before


def test_an_approved_recipe_cannot_be_rejected(client, db_session):
    user_id, headers = register_and_login(client, email="late@example.com")
    household_id, items = _kitchen(db_session, user_id)
    recipe = _pancakes(db_session, user_id, household_id, items)
    _approve(client, recipe, headers)

    res = _reject(client, recipe, headers)

    assert res.status_code == 409


# ---------- UC review A1: edit before deciding ----------

def test_edited_amounts_are_what_gets_deducted(client, db_session):
    user_id, headers = register_and_login(client, email="edit@example.com")
    household_id, items = _kitchen(db_session, user_id)
    recipe = _pancakes(db_session, user_id, household_id, items)

    edit = client.patch(
        f"/api/recipes/{recipe.meal_id}",
        headers=headers,
        json={
            "ingredients": [
                _ingredient(items["eggs"], "Eggs", 3, "piece"),
                _ingredient(items["flour"], "Flour", 0.5, "kg"),
            ]
        },
    )
    assert edit.status_code == 200, edit.text
    assert [i["quantity"] for i in edit.json()["ingredients"]] == [3, 0.5]

    assert _approve(client, recipe, headers).status_code == 200
    stock = _stock(db_session, household_id)
    assert stock[items["eggs"]] == 3
    assert stock[items["flour"]] == 0.5


def test_editing_a_cooked_recipe_does_not_touch_inventory(client, db_session):
    user_id, headers = register_and_login(client, email="frozen@example.com")
    household_id, items = _kitchen(db_session, user_id)
    recipe = _pancakes(db_session, user_id, household_id, items)
    _approve(client, recipe, headers)
    stock_after_cooking = _stock(db_session, household_id)

    res = client.patch(
        f"/api/recipes/{recipe.meal_id}",
        headers=headers,
        json={"ingredients": [_ingredient(items["eggs"], "Eggs", 1, "piece")]},
    )

    assert res.status_code == 200
    assert res.json()["status"] == "approved"
    assert [i["quantity"] for i in res.json()["ingredients"]] == [1]
    assert _stock(db_session, household_id) == stock_after_cooking
    # Approving again still deducts nothing.
    assert _approve(client, recipe, headers).json()["already_processed"] is True
    assert _stock(db_session, household_id) == stock_after_cooking


def test_edit_rejects_unknown_catalog_items(client, db_session):
    user_id, headers = register_and_login(client, email="unknownitem@example.com")
    household_id, items = _kitchen(db_session, user_id)
    recipe = _pancakes(db_session, user_id, household_id, items)

    res = client.patch(
        f"/api/recipes/{recipe.meal_id}",
        headers=headers,
        json={"ingredients": [_ingredient(99999999, "Ghost", 1, "piece")]},
    )

    assert res.status_code == 400


# ---------- Who may decide ----------

def test_any_household_member_may_decide_but_outsiders_may_not(client, db_session):
    owner_id, owner_headers = register_and_login(client, email="cook@example.com")
    mate_id, mate_headers = register_and_login(client, email="mate@example.com")
    _, outsider_headers = register_and_login(client, email="stranger@example.com")
    household_id, items = _kitchen(db_session, owner_id, mate_id)
    recipe = _pancakes(db_session, owner_id, household_id, items)

    assert _approve(client, recipe, outsider_headers).status_code == 404
    assert _reject(client, recipe, outsider_headers).status_code == 404
    assert _stock(db_session, household_id)[items["eggs"]] == 6

    res = _approve(client, recipe, mate_headers)
    assert res.status_code == 200
    db_session.expire_all()
    assert db_session.get(Recipe, recipe.meal_id).decided_by_user_id == mate_id


def test_a_recipe_without_a_household_cannot_be_cooked(client, db_session):
    user_id, headers = register_and_login(client, email="homeless@example.com")
    recipe = _suggestion(db_session, user_id, None, [])

    assert _approve(client, recipe, headers).status_code == 409
    assert _reject(client, recipe, headers).status_code == 409


def test_deciding_requires_login(client, db_session):
    user_id, _ = register_and_login(client, email="anon@example.com")
    household_id, items = _kitchen(db_session, user_id)
    recipe = _pancakes(db_session, user_id, household_id, items)

    assert client.post(f"/api/recipes/{recipe.meal_id}/approve").status_code == 401
    assert client.post(f"/api/recipes/{recipe.meal_id}/reject").status_code == 401


def test_removing_a_cooked_recipe_from_history_keeps_the_inventory(client, db_session):
    user_id, headers = register_and_login(client, email="history@example.com")
    household_id, items = _kitchen(db_session, user_id)
    recipe = _pancakes(db_session, user_id, household_id, items)
    assert _approve(client, recipe, headers).status_code == 200
    after_cooking = _stock(db_session, household_id)
    history = [("only_mine", "true"), ("status", "approved")]
    assert len(client.get("/api/recipes", params=history, headers=headers).json()) == 1

    res = client.delete(f"/api/recipes/{recipe.meal_id}", headers=headers)

    assert res.status_code == 204
    assert client.get("/api/recipes", params=history, headers=headers).json() == []
    assert _stock(db_session, household_id) == after_cooking
