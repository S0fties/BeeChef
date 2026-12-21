"""Unit tests for the rules the recipe service applies to AI suggestions (FR-19, FR-25).

The AI's answer is screened before it is shown: diet and time filters are checked,
appliances the household lacks are reported, and an ingredient id that is not in
the household's stock can never be deducted. These helpers work on in-memory
schemas and need no database.
"""

import pytest

from app.schemas.recipe import RecipeGenerateRequest
from app.schemas.recipe_ai import RecipeIngredient, StructuredRecipe
from app.services.recipe_service import (
    _filter_violation,
    _missing_appliances,
    _normalize_tags,
    _sanitize_ingredients,
    _title_key,
    _with_member_diets,
)


def recipe(tags=(), minutes=20, appliances=(), actions=("mix",)):
    return StructuredRecipe.model_validate(
        {
            "title": "Test Meal",
            "total_prep_minutes": minutes,
            "tags": list(tags),
            "required_appliances": list(appliances),
            "blocks": [
                {
                    "block_id": "main",
                    "title": "Main",
                    "steps": [
                        {"step_order": index + 1, "action": action, "instruction_text": "Do it."}
                        for index, action in enumerate(actions)
                    ],
                }
            ],
        }
    )


def request(**fields):
    return RecipeGenerateRequest(**fields)


# ---------- diet and time filters ----------

def test_no_filters_means_no_violation():
    assert _filter_violation(recipe(), request()) is None


def test_recipe_without_the_requested_diet_tag_is_rejected():
    reason = _filter_violation(recipe(tags=["quick"]), request(diets=["vegan"]))

    assert reason == "is not vegan"


@pytest.mark.parametrize(
    ("diet", "tag"),
    [
        ("vegetarian", "vegan"),  # a vegan dish is also vegetarian
        ("pescatarian", "vegetarian"),
        ("dairy_free", "vegan"),
        ("low_carb", "keto"),
        ("ketogenic", "keto"),
    ],
)
def test_a_stricter_diet_tag_satisfies_a_looser_diet(diet, tag):
    assert _filter_violation(recipe(tags=[tag]), request(diets=[diet])) is None


def test_vegetarian_does_not_satisfy_vegan():
    assert _filter_violation(recipe(tags=["vegetarian"]), request(diets=["vegan"])) is not None


def test_every_requested_diet_must_be_met():
    reason = _filter_violation(
        recipe(tags=["vegan"]), request(diets=["vegan", "gluten_free"])
    )

    assert reason == "is not gluten-free"


def test_diets_the_backend_cannot_check_are_left_to_the_ai():
    """Diets without a recipe tag (e.g. paleo) cannot be verified, so they never reject."""
    assert _filter_violation(recipe(tags=[]), request(diets=["paleo"])) is None


def test_recipe_over_the_time_limit_is_rejected():
    reason = _filter_violation(recipe(minutes=45), request(max_prep_minutes=30))

    assert reason == "takes 45 min (limit 30)"


def test_recipe_exactly_at_the_time_limit_is_accepted():
    assert _filter_violation(recipe(minutes=30), request(max_prep_minutes=30)) is None


# ---------- member diets ----------

def test_member_diets_are_added_to_the_request_filters():
    updated = _with_member_diets(
        request(diets=["gluten_free"]),
        {"members": [{"diets": ["vegan"]}, {"diets": ["gluten_free"]}]},
    )

    assert updated.diets == ["gluten_free", "vegan"]


def test_unknown_member_diets_are_ignored():
    original = request()

    assert _with_member_diets(original, {"members": [{"diets": ["not_a_diet"]}]}) is original


def test_no_member_preferences_keep_the_request_unchanged():
    original = request(diets=["vegan"])

    assert _with_member_diets(original, None) is original


# ---------- appliances ----------

def test_listed_appliance_the_household_lacks_is_missing():
    assert _missing_appliances(recipe(appliances=["Oven"]), ["Microwave"]) == ["Oven"]


def test_appliance_names_are_matched_case_insensitively():
    assert _missing_appliances(recipe(appliances=["oven"]), ["Oven"]) == []


def test_basic_tools_are_never_missing():
    assert _missing_appliances(recipe(appliances=["Frying pan", "Knife"]), []) == []


def test_a_baking_step_needs_an_oven_or_air_fryer():
    assert _missing_appliances(recipe(actions=["bake"]), []) == ["Oven or Air Fryer"]


def test_a_baking_step_is_fine_with_an_air_fryer():
    assert _missing_appliances(recipe(actions=["bake"]), ["Air fryer"]) == []


def test_an_appliance_is_reported_only_once():
    missing = _missing_appliances(recipe(appliances=["Oven"], actions=["bake", "roast"]), [])

    assert missing == ["Oven"]


# ---------- ingredients ----------

INVENTORY = [{"item_id": 7, "name": "Red lentils"}]


def test_ingredient_in_stock_keeps_its_id_and_catalog_name():
    [clean] = _sanitize_ingredients(
        [RecipeIngredient(item_id=7, name="lentils", quantity=200, unit="g")], INVENTORY
    )

    assert clean.item_id == 7
    assert clean.name == "Red lentils"
    assert clean.missing is False


def test_ingredient_id_not_in_stock_can_never_be_deducted():
    [clean] = _sanitize_ingredients(
        [RecipeIngredient(item_id=99, name="Saffron", quantity=1, unit="g")], INVENTORY
    )

    assert clean.item_id is None
    assert clean.missing is True


def test_untracked_staple_without_an_id_is_kept_as_is():
    [clean] = _sanitize_ingredients([RecipeIngredient(name="Water")], INVENTORY)

    assert clean.item_id is None
    assert clean.missing is False


# ---------- tags and titles ----------

def test_tags_are_split_trimmed_lowercased_and_deduplicated():
    assert _normalize_tags(["Vegan, quick", " QUICK ", "", "soup,,"]) == ["vegan", "quick", "soup"]


def test_no_tags_give_an_empty_list():
    assert _normalize_tags(None) == []


def test_title_key_ignores_case_and_spacing():
    assert _title_key("  Lentil   Soup ") == _title_key("lentil soup")
