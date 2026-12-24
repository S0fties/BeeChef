"""API tests for recipe generation (FR-19, FR-25 - FR-27), lists, forking and favorites.

The review side (approve / reject / edit / inventory deduction, FR-28 - FR-33) is in
test_recipe_review_api.py.
"""

from uuid import uuid4

import pytest

from app.main import app
from app.core.config import settings
from app.models import Household, HouseholdMember
from app.models.diet import DietType, UserDiet
from app.models.item import Item, ItemType
from app.models.preferences import (
    PrefLevel,
    UserAllergyItem,
    UserAllergyLabel,
    UserItemPreference,
)
from app.models.inventory_entry import InventoryEntry
from app.models.recipe import FavoriteMeal, Recipe, RecipeStatus
from app.schemas.recipe_ai import (
    ActionType,
    RecipeBlock,
    RecipeIngredient,
    RecipeStep,
    RecipeTag,
    StepParameter,
    StructuredRecipe,
)
from app.services.recipe_generator import (
    NoRecipeSuggestionError,
    RecipeGenerationError,
    get_recipe_generator,
)
from tests.helpers import register_and_login


class FakeRecipeGenerator:
    """Deterministic fake generator for testing POST /api/recipes/generate.

    ``result`` is returned on every call; ``results`` gives one answer per call
    (an exception in it is raised instead).
    """

    def __init__(self, result=None, error=None, results=None):
        self.result = result
        self.error = error
        self.results = list(results) if results is not None else None
        self.calls = []

    def generate(self, prompt: str, preferences=None):
        self.calls.append({"prompt": prompt, "preferences": preferences})
        if self.error is not None:
            raise self.error
        if self.results is not None:
            answer = self.results.pop(0)
            if isinstance(answer, Exception):
                raise answer
            return answer
        return self.result


def _three_recipes():
    return [
        _make_structured_recipe(title="Crispy Tofu Rice Bowl"),
        _make_structured_recipe(title="Tofu Noodle Soup"),
        _make_structured_recipe(title="Tofu Lettuce Wraps"),
    ]


def _make_structured_recipe(
    title="Crispy Tofu Rice Bowl",
    tags=None,
) -> StructuredRecipe:
    return StructuredRecipe(
        title=title,
        total_prep_minutes=20,
        tags=tags or [RecipeTag.VEGAN, RecipeTag.QUICK, RecipeTag.HIGH_PROTEIN],
        blocks=[
            RecipeBlock(
                block_id="tofu_block",
                title="Crispy Tofu",
                is_assembly=False,
                steps=[
                    RecipeStep(
                        step_order=1,
                        action=ActionType.DICE,
                        target_ingredients=["firm tofu"],
                        parameters=StepParameter(thickness_cm=1.5),
                        instruction_text="Dice tofu into 1.5 cm cubes.",
                    ),
                    RecipeStep(
                        step_order=2,
                        action=ActionType.PAN_FRY,
                        target_ingredients=["firm tofu", "sesame oil"],
                        parameters=StepParameter(duration_sec=360, heat_level="medium"),
                        instruction_text="Pan-fry until golden on all sides.",
                    ),
                ],
            ),
            RecipeBlock(
                block_id="bowl_assembly",
                title="Assemble Bowl",
                is_assembly=True,
                steps=[
                    RecipeStep(
                        step_order=1,
                        action=ActionType.ASSEMBLE,
                        target_ingredients=["steamed rice", "scallions"],
                        parameters=StepParameter(target_block_ids=["tofu_block"]),
                        instruction_text="Serve crispy tofu over steamed rice with scallions.",
                    )
                ],
            ),
        ],
    )


@pytest.fixture
def install_generator():
    def _install(generator):
        app.dependency_overrides[get_recipe_generator] = lambda: generator
        return generator

    return _install


def _seed_recipe(
    db_session,
    user_id: int,
    title: str,
    tags: list[str],
    is_public: bool = True,
) -> Recipe:
    structured = _make_structured_recipe(title=title, tags=[RecipeTag(t) for t in tags])
    recipe = Recipe(
        user_id=user_id,
        title=structured.title,
        total_prep_minutes=structured.total_prep_minutes,
        tags=tags,
        blocks=[b.model_dump(mode="json") for b in structured.blocks],
        is_public=is_public,
    )
    db_session.add(recipe)
    db_session.commit()
    db_session.refresh(recipe)
    return recipe


def _make_household(db_session, *user_ids: int) -> int:
    """Create a household with the given users as members (adapt to your model)."""
    household = Household(name="Test House")
    db_session.add(household)
    db_session.flush()
    for uid in user_ids:
        db_session.add(HouseholdMember(household_id=household.id, user_id=uid))
    db_session.commit()
    return household.id


def _make_item(
    db_session,
    name: str,
    category: str = "other",
    subcategory: str = "other_than_other",
    item_type: ItemType = ItemType.INGREDIENT,
) -> int:
    item = Item(name=name, category=category, subcategory=subcategory, item_type=item_type)
    db_session.add(item)
    db_session.commit()
    db_session.refresh(item)
    return item.id


# ---------- POST /api/recipes/generate ----------

def test_generate_recipe_validates_persists_jsonb_and_returns_201(
    client, db_session, install_generator
):
    user_id, headers = register_and_login(client, email="gen@example.com")
    fake = install_generator(FakeRecipeGenerator(result=_three_recipes()))

    res = client.post("/api/recipes/generate", headers=headers, json={"is_public": True})

    assert res.status_code == 201
    suggestions = res.json()
    assert [r["title"] for r in suggestions] == [
        "Crispy Tofu Rice Bowl", "Tofu Noodle Soup", "Tofu Lettuce Wraps",
    ]
    # The 3 meals of one request form one batch and wait for a decision.
    assert len({r["suggestion_group_id"] for r in suggestions}) == 1
    assert {r["status"] for r in suggestions} == {"suggested"}
    data = suggestions[0]
    assert data["user_id"] == user_id
    assert data["servings"] == 2
    assert data["title"] == "Crispy Tofu Rice Bowl"
    assert data["total_prep_minutes"] == 20
    assert data["tags"] == ["vegan", "quick", "high_protein"]
    assert data["is_public"] is True
    assert len(data["blocks"]) == 2
    assert data["blocks"][0]["steps"][0]["action"] == "dice"
    assert data["blocks"][1]["is_assembly"] is True
    assert data["blocks"][1]["steps"][0]["parameters"]["target_block_ids"] == ["tofu_block"]

    assert len(fake.calls) == 1  # 3 good meals: no second request
    # Nobody selected: the generator gets the kitchen and options, but no members.
    context = fake.calls[0]["preferences"]
    assert "members" not in context
    assert context["count"] == 3

    saved = db_session.get(Recipe, data["meal_id"])
    assert saved is not None
    assert saved.blocks[0]["block_id"] == "tofu_block"
    assert saved.tags == ["vegan", "quick", "high_protein"]


def test_generate_recipe_loads_selected_members_preferences(
    client, db_session, install_generator
):
    owner_id, headers = register_and_login(client, email="owner@example.com")
    friend_id, _ = register_and_login(client, email="friend@example.com")
    household_id = _make_household(db_session, owner_id, friend_id)

    shrimp = _make_item(db_session, "shrimp")
    cilantro = _make_item(db_session, "cilantro")
    basil = _make_item(db_session, "basil")
    mushrooms = _make_item(db_session, "mushrooms")
    db_session.add_all(
        [
            UserAllergyItem(user_id=friend_id, item_id=shrimp),
            UserAllergyLabel(user_id=friend_id, label="tree nuts"),
            UserItemPreference(user_id=friend_id, item_id=cilantro, pref=PrefLevel.RESTRICTED),
            UserItemPreference(user_id=friend_id, item_id=basil, pref=PrefLevel.PREFERRED),
            UserDiet(user_id=friend_id, diet_type=int(DietType.VEGAN)),
            UserDiet(user_id=friend_id, diet_type=int(DietType.MEDITERRANEAN)),
            # The owner is not selected, so this must never reach the generator.
            UserItemPreference(user_id=owner_id, item_id=mushrooms, pref=PrefLevel.RESTRICTED),
            UserDiet(user_id=owner_id, diet_type=int(DietType.PALEO)),
        ]
    )
    db_session.commit()

    fake = install_generator(FakeRecipeGenerator(result=_make_structured_recipe()))
    res = client.post(
        "/api/recipes/generate",
        headers=headers,
        json={
            "prompt": "Dinner for two",
            "household_id": household_id,
            "member_ids": [friend_id],
        },
    )

    assert res.status_code == 201
    prefs = fake.calls[0]["preferences"]
    assert len(prefs["members"]) == 1
    member = prefs["members"][0]
    assert member["name"]
    assert member["allergies"] == ["shrimp", "tree nuts"]
    assert member["restricted_ingredients"] == ["cilantro"]
    assert member["preferred_ingredients"] == ["basil"]
    assert member["diets"] == ["mediterranean", "vegan"]
    # Saved diets count as diet filters too. The fake recipe is tagged vegan and
    # Mediterranean has no tag (only the AI follows it), so the recipe is kept.
    assert prefs["diets"] == ["mediterranean", "vegan"]
    assert "mushrooms" not in str(prefs) and "paleo" not in str(prefs)


def test_generate_drops_meals_that_break_a_selected_members_saved_diet(
    client, db_session, install_generator
):
    owner_id, headers = register_and_login(client, email="dietowner@example.com")
    friend_id, _ = register_and_login(client, email="glutenfree@example.com")
    household_id = _make_household(db_session, owner_id, friend_id)
    db_session.add(UserDiet(user_id=friend_id, diet_type=int(DietType.GLUTEN_FREE)))
    db_session.commit()
    # The fake recipe is tagged vegan, not gluten-free.
    install_generator(FakeRecipeGenerator(result=[_make_structured_recipe()]))

    for_friend = client.post(
        "/api/recipes/generate",
        headers=headers,
        json={"household_id": household_id, "member_ids": [friend_id]},
    )
    assert for_friend.status_code == 422
    assert "is not gluten-free" in for_friend.json()["detail"]

    # Without the friend selected, the same meal is fine.
    for_owner = client.post(
        "/api/recipes/generate",
        headers=headers,
        json={"household_id": household_id, "member_ids": [owner_id]},
    )
    assert for_owner.status_code == 201, for_owner.text


def test_generate_recipe_with_empty_member_ids_sends_no_preferences(
    client, db_session, install_generator
):
    owner_id, headers = register_and_login(client, email="empty@example.com")
    household_id = _make_household(db_session, owner_id)
    fake = install_generator(FakeRecipeGenerator(result=_make_structured_recipe()))

    res = client.post(
        "/api/recipes/generate",
        headers=headers,
        json={"household_id": household_id, "member_ids": []},
    )

    assert res.status_code == 201
    assert "members" not in fake.calls[0]["preferences"]


def test_generate_recipe_rejects_member_outside_household(
    client, db_session, install_generator
):
    owner_id, headers = register_and_login(client, email="host@example.com")
    outsider_id, _ = register_and_login(client, email="outsider@example.com")
    household_id = _make_household(db_session, owner_id)
    fake = install_generator(FakeRecipeGenerator(result=_make_structured_recipe()))

    res = client.post(
        "/api/recipes/generate",
        headers=headers,
        json={"prompt": "Dinner", "household_id": household_id, "member_ids": [outsider_id]},
    )

    assert res.status_code == 403
    assert fake.calls == []


def test_generate_recipe_rejects_unknown_member_id(client, db_session, install_generator):
    owner_id, headers = register_and_login(client, email="unknown@example.com")
    household_id = _make_household(db_session, owner_id)
    fake = install_generator(FakeRecipeGenerator(result=_make_structured_recipe()))

    res = client.post(
        "/api/recipes/generate",
        headers=headers,
        json={"prompt": "Dinner", "household_id": household_id, "member_ids": [999999]},
    )

    assert res.status_code == 403
    assert fake.calls == []


def test_generate_recipe_rejects_caller_who_is_not_in_household(
    client, db_session, install_generator
):
    member_id, _ = register_and_login(client, email="insider@example.com")
    _, intruder_headers = register_and_login(client, email="snoop@example.com")
    household_id = _make_household(db_session, member_id)
    fake = install_generator(FakeRecipeGenerator(result=_make_structured_recipe()))

    res = client.post(
        "/api/recipes/generate",
        headers=intruder_headers,
        json={"prompt": "Dinner", "household_id": household_id, "member_ids": [member_id]},
    )

    assert res.status_code == 403
    assert fake.calls == []


def test_generate_recipe_requires_household_when_members_selected(
    client, install_generator
):
    user_id, headers = register_and_login(client, email="nohouse@example.com")
    fake = install_generator(FakeRecipeGenerator(result=_make_structured_recipe()))

    res = client.post(
        "/api/recipes/generate",
        headers=headers,
        json={"prompt": "Dinner", "member_ids": [user_id]},
    )

    assert res.status_code == 400
    assert fake.calls == []


def test_generate_recipe_ignores_removed_tags_and_preferences_fields(
    client, install_generator
):
    """Old clients that still send tags/preferences must not influence generation."""
    _, headers = register_and_login(client, email="legacy@example.com")
    fake = install_generator(FakeRecipeGenerator(result=_make_structured_recipe()))

    res = client.post(
        "/api/recipes/generate",
        headers=headers,
        json={"tags": ["vegan"], "preferences": {"spice": "mild"}},
    )

    assert res.status_code == 201
    context = fake.calls[0]["preferences"]
    assert "members" not in context and "tags" not in context and "spice" not in str(context)
    assert context["diets"] == []


def test_generate_recipe_rejects_unauthenticated(client):
    res = client.post("/api/recipes/generate", json={"prompt": "Make pasta"})
    assert res.status_code == 401


def test_generate_recipe_returns_503_when_no_ai_provider_is_configured(client, monkeypatch):
    _, headers = register_and_login(client, email="stub@example.com")
    monkeypatch.setattr(settings, "GROQ_API_KEY", None)
    monkeypatch.setattr(settings, "GEMINI_API_KEY", None)

    res = client.post("/api/recipes/generate", headers=headers, json={})

    assert res.status_code == 503


def test_generate_recipe_returns_502_on_invalid_ai_output(client, install_generator):
    _, headers = register_and_login(client, email="badai@example.com")
    invalid_payload = {
        "title": "Bad Output",
        "total_prep_minutes": 10,
        "tags": ["invalid_tag"],
        "blocks": [],
    }
    install_generator(FakeRecipeGenerator(result=invalid_payload))

    res = client.post(
        "/api/recipes/generate",
        headers=headers,
        json={"prompt": "Something"},
    )
    assert res.status_code == 502


def test_generate_recipe_returns_502_on_provider_error(client, install_generator):
    _, headers = register_and_login(client, email="err@example.com")
    install_generator(FakeRecipeGenerator(error=RecipeGenerationError("Upstream error")))

    res = client.post(
        "/api/recipes/generate",
        headers=headers,
        json={"prompt": "Something"},
    )
    assert res.status_code == 502


# ---------- GET /api/recipes (&& overlap vs @> containment) ----------

def test_list_recipes_tag_search_overlap_and_containment(client, db_session):
    owner_id, owner_headers = register_and_login(client, email="search@example.com")
    r_vegan_quick = _seed_recipe(
        db_session, owner_id, "Vegan Quick Salad", ["vegan", "quick", "salad"]
    )
    r_vegan_only = _seed_recipe(
        db_session, owner_id, "Slow Vegan Stew", ["vegan", "dinner"]
    )
    r_quick_keto = _seed_recipe(
        db_session, owner_id, "Quick Keto Eggs", ["quick", "keto", "breakfast"]
    )
    _seed_recipe(
        db_session, owner_id, "Private Pasta", ["vegan", "quick", "pasta"], is_public=False
    )

    # match_all=False (PostgreSQL && overlap): any of [vegan, quick]
    overlap_res = client.get(
        "/api/recipes",
        params=[("tags", "vegan"), ("tags", "quick"), ("match_all", "false")],
    )
    assert overlap_res.status_code == 200
    overlap_titles = {r["title"] for r in overlap_res.json()}
    assert overlap_titles == {
        r_vegan_quick.title,
        r_vegan_only.title,
        r_quick_keto.title,
    }

    # match_all=True (PostgreSQL @> containment): must have BOTH vegan AND quick
    contain_res = client.get(
        "/api/recipes",
        params=[("tags", "vegan"), ("tags", "quick"), ("match_all", "true")],
    )
    assert contain_res.status_code == 200
    assert [r["title"] for r in contain_res.json()] == [r_vegan_quick.title]

    # Authenticated owner also sees their own private recipe when querying
    owner_contain_res = client.get(
        "/api/recipes",
        headers=owner_headers,
        params=[("tags", "vegan,quick"), ("match_all", "true")],
    )
    assert owner_contain_res.status_code == 200
    assert {r["title"] for r in owner_contain_res.json()} == {
        "Vegan Quick Salad",
        "Private Pasta",
    }


# ---------- POST /api/recipes/{recipe_id}/fork & PATCH ----------

def test_fork_public_recipe_clones_blocks_and_tags_into_editable_copy(client, db_session):
    author_id, _ = register_and_login(client, email="author@example.com")
    forker_id, forker_headers = register_and_login(client, email="forker@example.com")
    source = _seed_recipe(
        db_session,
        author_id,
        "Public Lentil Soup",
        ["vegan", "soup", "budget_friendly"],
        is_public=True,
    )

    fork_res = client.post(
        f"/api/recipes/{source.meal_id}/fork",
        headers=forker_headers,
    )
    assert fork_res.status_code == 201
    forked = fork_res.json()
    assert forked["meal_id"] != str(source.meal_id)
    assert forked["user_id"] == forker_id
    assert forked["title"] == source.title
    assert forked["tags"] == source.tags
    assert forked["blocks"] == source.blocks
    assert forked["is_public"] is False

    # Editing the forked recipe leaves the original untouched
    patch_res = client.patch(
        f"/api/recipes/{forked['meal_id']}",
        headers=forker_headers,
        json={"title": "My Spicy Lentil Soup", "tags": ["vegan", "soup", "spicy"]},
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["title"] == "My Spicy Lentil Soup"
    assert patch_res.json()["tags"] == ["vegan", "soup", "spicy"]

    db_session.expire_all()
    original = db_session.get(Recipe, source.meal_id)
    assert original.title == "Public Lentil Soup"
    assert original.tags == ["vegan", "soup", "budget_friendly"]


def test_fork_private_recipe_of_another_user_returns_403(client, db_session):
    author_id, _ = register_and_login(client, email="privauthor@example.com")
    _, other_headers = register_and_login(client, email="intruder@example.com")
    private_recipe = _seed_recipe(
        db_session, author_id, "Secret Recipe", ["dinner"], is_public=False
    )

    res = client.post(
        f"/api/recipes/{private_recipe.meal_id}/fork",
        headers=other_headers,
    )
    assert res.status_code == 403


def test_another_users_recipe_cannot_be_edited(client, db_session):
    author_id, author_headers = register_and_login(client, email="edit_author@example.com")
    _, other_headers = register_and_login(client, email="edit_other@example.com")
    recipe = _seed_recipe(db_session, author_id, "Public Lentil Soup", ["vegan"])

    res = client.patch(
        f"/api/recipes/{recipe.meal_id}", json={"title": "Taken over"}, headers=other_headers
    )

    assert res.status_code == 403
    saved = client.get(f"/api/recipes/{recipe.meal_id}", headers=author_headers).json()
    assert saved["title"] == "Public Lentil Soup"

def test_fork_missing_recipe_returns_404(client):
    _, headers = register_and_login(client, email="missing@example.com")
    res = client.post(f"/api/recipes/{uuid4()}/fork", headers=headers)
    assert res.status_code == 404


# ---------- Extra: Favorite meals endpoints ----------

def test_favorite_meals_crud_and_isolation(client, db_session):
    author_id, _ = register_and_login(client, email="fav_author@example.com")
    user_id, user_headers = register_and_login(client, email="fav_user@example.com")
    _, other_headers = register_and_login(client, email="fav_other@example.com")

    meal = _seed_recipe(
        db_session, author_id, "Mediterranean Mezze", ["mediterranean", "vegetarian"]
    )

    # Add favorite (idempotent)
    add_res = client.post(f"/api/recipes/{meal.meal_id}/favorite", headers=user_headers)
    assert add_res.status_code == 201
    assert add_res.json() == {
        "meal_id": str(meal.meal_id),
        "user_id": user_id,
        "is_favorite": True,
    }
    assert client.post(f"/api/recipes/{meal.meal_id}/favorite", headers=user_headers).status_code == 201
    assert db_session.get(FavoriteMeal, (user_id, meal.meal_id)) is not None

    # List favorites for user vs other user
    favs_res = client.get("/api/recipes/favorites", headers=user_headers)
    assert favs_res.status_code == 200
    assert [r["meal_id"] for r in favs_res.json()] == [str(meal.meal_id)]
    assert favs_res.json()[0]["is_favorite"] is True

    other_favs = client.get("/api/recipes/favorites", headers=other_headers)
    assert other_favs.status_code == 200
    assert other_favs.json() == []

    # List recipes reflects is_favorite per user
    list_user = client.get("/api/recipes", headers=user_headers).json()
    assert list_user[0]["is_favorite"] is True
    list_other = client.get("/api/recipes", headers=other_headers).json()
    assert list_other[0]["is_favorite"] is False

    # Delete favorite (idempotent)
    del_res = client.delete(f"/api/recipes/{meal.meal_id}/favorite", headers=user_headers)
    assert del_res.status_code == 204
    assert client.delete(f"/api/recipes/{meal.meal_id}/favorite", headers=user_headers).status_code == 204
    assert client.get("/api/recipes/favorites", headers=user_headers).json() == []

# ---------- Generation filters (UI-05) ----------

def test_generate_drops_suggestions_that_break_diet_or_time_filters(client, install_generator):
    _, headers = register_and_login(client, email="filters@example.com")
    # The fake recipe is vegan and takes 20 minutes.
    fake = install_generator(FakeRecipeGenerator(result=[_make_structured_recipe()]))

    too_slow = client.post(
        "/api/recipes/generate", headers=headers, json={"max_prep_minutes": 15}
    )
    assert too_slow.status_code == 422
    assert "limit 15" in too_slow.json()["detail"]

    not_gluten_free = client.post(
        "/api/recipes/generate", headers=headers, json={"diets": ["gluten_free"]}
    )
    assert not_gluten_free.status_code == 422

    # A vegan dish also fits "vegetarian" and "dairy-free".
    ok = client.post(
        "/api/recipes/generate",
        headers=headers,
        json={
            "diets": ["vegetarian", "dairy_free"],
            "meal_types": ["soup"],
            "max_prep_minutes": 30,
            "servings": 4,
        },
    )
    assert ok.status_code == 201, ok.text
    assert ok.json()[0]["servings"] == 4

    options = fake.calls[-1]["preferences"]
    assert options["diets"] == ["vegetarian", "dairy_free"]
    assert options["meal_types"] == ["soup"]
    assert options["servings"] == 4
    assert options["max_prep_minutes"] == 30


def test_generate_accepts_the_extra_meal_filters(client, install_generator):
    _, headers = register_and_login(client, email="mealfilters@example.com")
    fake = install_generator(FakeRecipeGenerator(result=[_make_structured_recipe()]))
    extra = ["breakfast", "light", "salad", "snack", "olive_oil", "pasta_rice", "side_dish"]

    res = client.post("/api/recipes/generate", headers=headers, json={"meal_types": extra})
    assert res.status_code == 201, res.text
    assert fake.calls[-1]["preferences"]["meal_types"] == extra

    unknown = client.post(
        "/api/recipes/generate", headers=headers, json={"meal_types": ["brunch"]}
    )
    assert unknown.status_code == 400  # request validation errors are 400 in this app


def test_generate_checks_tagged_diets_and_leaves_the_others_to_the_ai(
    client, install_generator
):
    _, headers = register_and_login(client, email="alldiets@example.com")
    # The fake recipe is tagged vegan, quick and high_protein.
    install_generator(FakeRecipeGenerator(result=[_make_structured_recipe()]))

    # Checked first: a kept recipe would be skipped next time as "suggested recently".
    not_keto = client.post(
        "/api/recipes/generate", headers=headers, json={"diets": ["ketogenic"]}
    )
    assert not_keto.status_code == 422
    assert "is not ketogenic" in not_keto.json()["detail"]

    # Vegan fits pescatarian; paleo and low_fodmap have no tag, so they are not checked.
    ok = client.post(
        "/api/recipes/generate",
        headers=headers,
        json={"diets": ["pescatarian", "high_protein", "paleo", "low_fodmap"]},
    )
    assert ok.status_code == 201, ok.text


def test_generate_keeps_recipes_needing_missing_appliances_only_when_allowed(
    client, install_generator
):
    _, headers = register_and_login(client, email="appliances@example.com")
    needs_oven = _make_structured_recipe(title="Oven Tofu").model_copy(
        update={"required_appliances": ["Oven"]}
    )
    install_generator(FakeRecipeGenerator(result=[needs_oven]))

    refused = client.post("/api/recipes/generate", headers=headers, json={})
    assert refused.status_code == 422
    assert "needs Oven" in refused.json()["detail"]

    allowed = client.post(
        "/api/recipes/generate", headers=headers, json={"allow_missing_appliances": True}
    )
    assert allowed.status_code == 201, allowed.text
    assert allowed.json()[0]["missing_appliances"] == ["Oven"]


# ---------- In progress / history lists ----------

def test_list_recipes_filters_by_review_status(client, db_session):
    owner_id, headers = register_and_login(client, email="status@example.com")
    waiting = _seed_recipe(db_session, owner_id, "Waiting Soup", ["soup"], is_public=False)
    cooked = _seed_recipe(db_session, owner_id, "Cooked Stew", ["dinner"], is_public=False)
    rejected = _seed_recipe(db_session, owner_id, "Rejected Salad", ["salad"], is_public=False)
    cooked.status = RecipeStatus.APPROVED
    rejected.status = RecipeStatus.REJECTED
    db_session.commit()

    in_progress = client.get(
        "/api/recipes",
        headers=headers,
        params=[("only_mine", "true"), ("status", "suggested")],
    )
    assert in_progress.status_code == 200
    assert [r["title"] for r in in_progress.json()] == [waiting.title]

    history = client.get(
        "/api/recipes",
        headers=headers,
        params=[("only_mine", "true"), ("status", "approved")],
    )
    assert history.status_code == 200
    assert [r["title"] for r in history.json()] == [cooked.title]


def test_personal_recipe_create_list_edit_and_delete(client, db_session):
    user_id, headers = register_and_login(client, email="personal@example.com")
    household_id = _make_household(db_session, user_id)
    payload = {
        "household_id": household_id,
        "is_household_shared": True,
        "title": "Homemade Lentil Soup",
        "total_prep_minutes": 35,
        "servings": 4,
        "tags": ["vegan", "soup"],
        "ingredients": [
            {"name": "Red lentils", "quantity": 1, "unit": "cup"},
        ],
        "required_appliances": ["Pot"],
        "blocks": [
            {
                "block_id": "instructions",
                "title": "Instructions",
                "is_assembly": False,
                "steps": [
                    {
                        "step_order": 1,
                        "action": "boil",
                        "target_ingredients": ["Red lentils"],
                        "parameters": {},
                        "instruction_text": "Simmer until tender.",
                    }
                ],
            }
        ],
    }

    created = client.post("/api/recipes/personal", headers=headers, json=payload)

    assert created.status_code == 201, created.text
    recipe = created.json()
    assert recipe["is_personal"] is True
    assert recipe["is_household_shared"] is True
    assert recipe["household_id"] == household_id
    assert recipe["status"] == "suggested"
    assert recipe["is_favorite"] is False

    listed = client.get(
        "/api/recipes/personal",
        headers=headers,
        params={"household_id": household_id},
    )
    assert listed.status_code == 200
    assert [item["meal_id"] for item in listed.json()] == [recipe["meal_id"]]

    in_progress = client.get(
        "/api/recipes",
        headers=headers,
        params=[
            ("only_mine", "true"),
            ("status", "suggested"),
            ("exclude_personal", "true"),
        ],
    )
    history = client.get(
        "/api/recipes",
        headers=headers,
        params=[("only_mine", "true"), ("status", "approved")],
    )
    assert in_progress.json() == []
    assert history.json() == []

    updated = client.patch(
        f"/api/recipes/{recipe['meal_id']}",
        headers=headers,
        json={
            "title": "Updated Lentil Soup",
            "servings": 6,
            "required_appliances": ["Dutch oven"],
        },
    )
    assert updated.status_code == 200, updated.text
    assert updated.json()["title"] == "Updated Lentil Soup"
    assert updated.json()["servings"] == 6
    assert updated.json()["required_appliances"] == ["Dutch oven"]

    made_private = client.patch(
        f"/api/recipes/{recipe['meal_id']}",
        headers=headers,
        json={"is_household_shared": False, "household_id": None},
    )
    assert made_private.status_code == 200, made_private.text
    assert made_private.json()["household_id"] is None
    assert made_private.json()["is_household_shared"] is False

    deleted = client.delete(f"/api/recipes/{recipe['meal_id']}", headers=headers)
    assert deleted.status_code == 204
    assert client.get(
        "/api/recipes/personal",
        headers=headers,
        params={"household_id": household_id},
    ).json() == []


def test_personal_recipe_rejects_appliances_as_ingredients(client, db_session):
    _, headers = register_and_login(client, email="personal-catalog-type@example.com")
    appliance = Item(
        name="Recipe Test Appliance",
        item_type=ItemType.APPLIANCE,
        category="COOKING_APPLIANCE",
        subcategory="TEST",
    )
    db_session.add(appliance)
    db_session.flush()

    response = client.post(
        "/api/recipes/personal",
        headers=headers,
        json={
            "title": "Invalid catalog ingredient",
            "total_prep_minutes": 10,
            "servings": 2,
            "ingredients": [
                {
                    "item_id": appliance.id,
                    "name": appliance.name,
                    "quantity": None,
                    "unit": None,
                }
            ],
            "blocks": [
                {
                    "block_id": "instructions",
                    "title": "Instructions",
                    "steps": [
                        {
                            "step_order": 1,
                            "action": "serve",
                            "instruction_text": "Serve.",
                        }
                    ],
                }
            ],
        },
    )

    assert response.status_code == 400
    assert "are not ingredients" in response.json()["detail"]


def test_personal_recipes_require_household_membership(client, db_session):
    owner_id, owner_headers = register_and_login(client, email="personal-owner@example.com")
    _, outsider_headers = register_and_login(client, email="personal-outsider@example.com")
    household_id = _make_household(db_session, owner_id)

    listed = client.get(
        "/api/recipes/personal",
        headers=outsider_headers,
        params={"household_id": household_id},
    )
    created = client.post(
        "/api/recipes/personal",
        headers=outsider_headers,
        json={
            "household_id": household_id,
            "is_household_shared": True,
            "title": "Not allowed",
            "total_prep_minutes": 10,
            "servings": 2,
            "blocks": [
                {
                    "block_id": "instructions",
                    "title": "Instructions",
                    "steps": [
                        {
                            "step_order": 1,
                            "action": "serve",
                            "instruction_text": "Serve.",
                        }
                    ],
                }
            ],
        },
    )

    assert listed.status_code == 404
    assert created.status_code == 404
    assert client.get(
        "/api/recipes/personal",
        headers=owner_headers,
        params={"household_id": household_id},
    ).json() == []


def test_personal_recipe_visibility_and_publisher_only_delete(client, db_session):
    publisher_id, publisher_headers = register_and_login(
        client, email="recipe-publisher@example.com"
    )
    member_id, member_headers = register_and_login(client, email="recipe-member@example.com")
    household_id = _make_household(db_session, publisher_id, member_id)
    blocks = [
        {
            "block_id": "instructions",
            "title": "Instructions",
            "steps": [
                {
                    "step_order": 1,
                    "action": "serve",
                    "instruction_text": "Serve.",
                }
            ],
        }
    ]

    profile_recipe = client.post(
        "/api/recipes/personal",
        headers=publisher_headers,
        json={
            "title": "Private profile recipe",
            "total_prep_minutes": 10,
            "servings": 2,
            "blocks": blocks,
        },
    )
    shared_recipe = client.post(
        "/api/recipes/personal",
        headers=publisher_headers,
        json={
            "household_id": household_id,
            "is_household_shared": True,
            "title": "Shared household recipe",
            "total_prep_minutes": 15,
            "servings": 3,
            "blocks": blocks,
        },
    )

    assert profile_recipe.status_code == 201, profile_recipe.text
    assert profile_recipe.json()["household_id"] is None
    assert profile_recipe.json()["is_household_shared"] is False
    assert shared_recipe.status_code == 201, shared_recipe.text

    member_recipes = client.get(
        "/api/recipes/personal",
        headers=member_headers,
        params={"household_id": household_id},
    )
    assert [recipe["title"] for recipe in member_recipes.json()] == [
        "Shared household recipe"
    ]

    favorited = client.post(
        f"/api/recipes/{shared_recipe.json()['meal_id']}/favorite",
        headers=member_headers,
    )
    assert favorited.status_code == 201
    favorites = client.get("/api/recipes/favorites", headers=member_headers)
    assert [recipe["title"] for recipe in favorites.json()] == ["Shared household recipe"]

    denied = client.delete(
        f"/api/recipes/{shared_recipe.json()['meal_id']}",
        headers=member_headers,
    )
    assert denied.status_code == 403
    removed = client.delete(
        f"/api/recipes/{shared_recipe.json()['meal_id']}",
        headers=publisher_headers,
    )
    assert removed.status_code == 204

    profile_recipes = client.get("/api/recipes/personal", headers=publisher_headers)
    assert [recipe["title"] for recipe in profile_recipes.json()] == [
        "Private profile recipe"
    ]


# ---------- Approval: used-up ingredients leave the inventory ----------

def test_approve_removes_inventory_entries_that_reach_zero(client, db_session):
    user_id, headers = register_and_login(client, email="eggs@example.com")
    household_id = _make_household(db_session, user_id)
    eggs_id = _make_item(db_session, "Eggs")
    flour_id = _make_item(db_session, "Flour")
    db_session.add_all(
        [
            InventoryEntry(household_id=household_id, item_id=eggs_id, quantity=2, unit="piece"),
            InventoryEntry(household_id=household_id, item_id=flour_id, quantity=500, unit="g"),
        ]
    )
    recipe = _seed_recipe(db_session, user_id, "Pancakes", ["breakfast"], is_public=False)
    recipe.household_id = household_id
    recipe.ingredients = [
        {"item_id": eggs_id, "name": "Eggs", "quantity": 2, "unit": "piece", "missing": False},
        {"item_id": flour_id, "name": "Flour", "quantity": 200, "unit": "g", "missing": False},
    ]
    db_session.commit()

    res = client.post(f"/api/recipes/{recipe.meal_id}/approve", headers=headers)
    assert res.status_code == 200, res.text
    lines = {line["name"]: line for line in res.json()["deductions"]}
    assert lines["Eggs"]["remaining"] == 0
    assert lines["Flour"]["remaining"] == 300

    db_session.expire_all()
    entries = {
        entry.item_id: entry
        for entry in db_session.query(InventoryEntry).filter_by(household_id=household_id)
    }
    assert eggs_id not in entries  # used up: removed, not left as "0 eggs"
    assert entries[flour_id].quantity == 300

    # Repeating the approval deducts nothing again (FR-32).
    again = client.post(f"/api/recipes/{recipe.meal_id}/approve", headers=headers)
    assert again.status_code == 200
    assert again.json()["already_processed"] is True
    db_session.expire_all()
    assert db_session.get(InventoryEntry, entries[flour_id].id).quantity == 300


# ---------- Generation context and outcomes (FR-19, FR-25 - FR-27, UC A1 / E1) ----------

def _stocked_household(db_session, user_id):
    """A household with two available ingredients, one used-up flag and two appliances."""
    household_id = _make_household(db_session, user_id)
    eggs = _make_item(db_session, "Gen Eggs")
    rice = _make_item(db_session, "Gen Rice")
    saffron = _make_item(db_session, "Gen Saffron")
    oven = _make_item(db_session, "Gen Oven", item_type=ItemType.APPLIANCE)
    blender = _make_item(db_session, "Gen Blender", item_type=ItemType.APPLIANCE)
    db_session.add_all(
        [
            InventoryEntry(household_id=household_id, item_id=eggs, quantity=6, unit="piece"),
            InventoryEntry(household_id=household_id, item_id=rice, quantity=1, unit="kg"),
            # Not available: must not be offered to the AI.
            InventoryEntry(household_id=household_id, item_id=saffron, is_available=False),
            InventoryEntry(household_id=household_id, item_id=oven),
            InventoryEntry(household_id=household_id, item_id=blender, is_available=False),
        ]
    )
    db_session.commit()
    return household_id, {"eggs": eggs, "rice": rice}


def _inventory_snapshot(db_session, household_id):
    db_session.expire_all()
    return sorted(
        (entry.item_id, entry.quantity, entry.is_available)
        for entry in db_session.query(InventoryEntry).filter_by(household_id=household_id)
    )


def test_generate_sends_household_inventory_and_appliances(client, db_session, install_generator):
    """FR-19 / FR-25: the request carries the household's current stock and appliances."""
    user_id, headers = register_and_login(client, email="context@example.com")
    household_id, items = _stocked_household(db_session, user_id)
    fake = install_generator(FakeRecipeGenerator(result=_three_recipes()))

    res = client.post(
        "/api/recipes/generate",
        headers=headers,
        json={"household_id": household_id, "allow_missing_ingredients": True},
    )

    assert res.status_code == 201, res.text
    context = fake.calls[0]["preferences"]
    assert context["inventory"] == [
        {"item_id": items["eggs"], "name": "Gen Eggs", "quantity": 6.0, "unit": "piece"},
        {"item_id": items["rice"], "name": "Gen Rice", "quantity": 1.0, "unit": "kg"},
    ]
    assert context["appliances"] == ["Gen Oven"]  # the unavailable blender is left out
    assert context["allow_missing_ingredients"] is True
    assert all(r["household_id"] == household_id for r in res.json())


def test_generate_failure_leaves_inventory_unchanged(client, db_session, install_generator):
    """FR-27 / UC E1: the service fails, the user is told, nothing is changed or saved."""
    user_id, headers = register_and_login(client, email="down@example.com")
    household_id, _ = _stocked_household(db_session, user_id)
    before = _inventory_snapshot(db_session, household_id)
    install_generator(FakeRecipeGenerator(error=RecipeGenerationError("The service is busy.")))

    res = client.post("/api/recipes/generate", headers=headers, json={"household_id": household_id})

    assert res.status_code == 502
    assert "inventory was not changed" in res.json()["detail"]
    assert _inventory_snapshot(db_session, household_id) == before
    assert db_session.query(Recipe).filter_by(user_id=user_id).count() == 0


def test_generate_without_suggestions_informs_the_user(client, db_session, install_generator):
    """UC A1: no suggestions -> clear message, inventory unchanged."""
    user_id, headers = register_and_login(client, email="nothing@example.com")
    household_id, _ = _stocked_household(db_session, user_id)
    before = _inventory_snapshot(db_session, household_id)
    install_generator(
        FakeRecipeGenerator(error=NoRecipeSuggestionError("Only eggs and rice are left."))
    )

    res = client.post("/api/recipes/generate", headers=headers, json={"household_id": household_id})

    assert res.status_code == 422
    assert "No recipe suggestions are available" in res.json()["detail"]
    assert _inventory_snapshot(db_session, household_id) == before


def test_generate_marks_ingredients_the_household_lacks_as_missing(
    client, db_session, install_generator
):
    """An item id that is not in this household's stock is never deducted: it is "missing"."""
    user_id, headers = register_and_login(client, email="lacks@example.com")
    household_id, items = _stocked_household(db_session, user_id)
    elsewhere = _make_item(db_session, "Gen Truffle")  # in the catalog, not in this house
    recipe = _make_structured_recipe(title="Truffle Eggs").model_copy(
        update={
            "ingredients": [
                RecipeIngredient(item_id=items["eggs"], name="eggs", quantity=2, unit="piece"),
                RecipeIngredient(item_id=elsewhere, name="Gen Truffle", quantity=10, unit="g"),
            ]
        }
    )
    install_generator(FakeRecipeGenerator(result=[recipe]))

    refused = client.post(
        "/api/recipes/generate", headers=headers, json={"household_id": household_id}
    )
    assert refused.status_code == 422  # buying was not allowed
    assert "ingredients you do not have" in refused.json()["detail"]

    allowed = client.post(
        "/api/recipes/generate",
        headers=headers,
        json={"household_id": household_id, "allow_missing_ingredients": True},
    )
    assert allowed.status_code == 201, allowed.text
    eggs, truffle = allowed.json()[0]["ingredients"]
    assert eggs == {
        "item_id": items["eggs"], "name": "Gen Eggs", "quantity": 2.0, "unit": "piece",
        "missing": False,
    }
    assert truffle["item_id"] is None and truffle["missing"] is True


def test_regenerate_replaces_undecided_suggestions_and_avoids_repeats(
    client, db_session, install_generator
):
    user_id, headers = register_and_login(client, email="again@example.com")
    household_id, _ = _stocked_household(db_session, user_id)
    fake = install_generator(
        FakeRecipeGenerator(
            results=[
                _three_recipes(),
                [
                    _make_structured_recipe(title="Egg Fried Rice"),
                    _make_structured_recipe(title="Rice Pudding"),
                    _make_structured_recipe(title="Shakshuka"),
                ],
            ]
        )
    )
    body = {"household_id": household_id}

    first = client.post("/api/recipes/generate", headers=headers, json=body)
    second = client.post("/api/recipes/generate", headers=headers, json=body)

    assert first.status_code == second.status_code == 201
    # The first batch was never decided on, so the second one replaced it.
    titles = {
        recipe.title for recipe in db_session.query(Recipe).filter_by(user_id=user_id)
    }
    assert titles == {"Egg Fried Rice", "Rice Pudding", "Shakshuka"}
    # ...and the AI was told not to suggest those meals again.
    assert {"Crispy Tofu Rice Bowl", "Tofu Noodle Soup", "Tofu Lettuce Wraps"} <= set(
        fake.calls[1]["preferences"]["avoid_titles"]
    )


def test_generate_asks_again_when_fewer_than_three_meals_are_usable(
    client, db_session, install_generator
):
    user_id, headers = register_and_login(client, email="topup@example.com")
    household_id, _ = _stocked_household(db_session, user_id)
    fake = install_generator(
        FakeRecipeGenerator(
            results=[
                [_make_structured_recipe(title="Only One")],
                [
                    _make_structured_recipe(title="Second Meal"),
                    _make_structured_recipe(title="Third Meal"),
                ],
            ]
        )
    )

    res = client.post("/api/recipes/generate", headers=headers, json={"household_id": household_id})

    assert res.status_code == 201
    assert [r["title"] for r in res.json()] == ["Only One", "Second Meal", "Third Meal"]
    top_up = fake.calls[1]["preferences"]
    assert top_up["count"] == 2
    assert "Only One" in top_up["avoid_titles"]


def test_generate_keeps_what_it_has_when_the_second_request_fails(
    client, db_session, install_generator
):
    user_id, headers = register_and_login(client, email="partial@example.com")
    household_id, _ = _stocked_household(db_session, user_id)
    install_generator(
        FakeRecipeGenerator(
            results=[[_make_structured_recipe(title="Lonely Meal")], RecipeGenerationError("busy")]
        )
    )

    res = client.post("/api/recipes/generate", headers=headers, json={"household_id": household_id})

    assert res.status_code == 201
    assert [r["title"] for r in res.json()] == ["Lonely Meal"]
