"""API tests for modular AI recipe generation, tag search (&& and @>), forking, and favorites."""

from uuid import uuid4

import pytest

from app.main import app
# ASSUMED model paths / constructors: adapt to your project.
from app.models import Household, HouseholdMember
from app.models.item import Item
from app.models.preferences import (
    PrefLevel,
    UserAllergyItem,
    UserAllergyLabel,
    UserItemPreference,
)
from app.models.recipe import FavoriteMeal, Recipe
from app.schemas.recipe_ai import (
    ActionType,
    RecipeBlock,
    RecipeStep,
    RecipeTag,
    StepParameter,
    StructuredRecipe,
)
from app.services.recipe_generator import RecipeGenerationError, get_recipe_generator
from tests.helpers import register_and_login


class FakeRecipeGenerator:
    """Deterministic fake generator for testing POST /api/recipes/generate."""

    def __init__(self, result=None, error=None):
        self.result = result
        self.error = error
        self.calls = []

    def generate(self, prompt: str, preferences=None):
        self.calls.append({"prompt": prompt, "preferences": preferences})
        if self.error is not None:
            raise self.error
        return self.result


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


def _make_item(db_session, name: str, category: str = "other", subcategory: str = "other_than_other") -> int:
    item = Item(name=name, category=category, subcategory=subcategory)
    db_session.add(item)
    db_session.commit()
    db_session.refresh(item)
    return item.id


# ---------- POST /api/recipes/generate ----------

def test_generate_recipe_validates_persists_jsonb_and_returns_201(
    client, db_session, install_generator
):
    user_id, headers = register_and_login(client, email="gen@example.com")
    fake = install_generator(FakeRecipeGenerator(result=_make_structured_recipe()))

    res = client.post(
        "/api/recipes/generate",
        headers=headers,
        json={
            "prompt": "Make a quick high-protein vegan tofu bowl",
            "is_public": True,
        },
    )

    assert res.status_code == 201
    data = res.json()
    assert data["user_id"] == user_id
    assert data["title"] == "Crispy Tofu Rice Bowl"
    assert data["total_prep_minutes"] == 20
    assert data["tags"] == ["vegan", "quick", "high_protein"]
    assert data["is_public"] is True
    assert len(data["blocks"]) == 2
    assert data["blocks"][0]["steps"][0]["action"] == "dice"
    assert data["blocks"][1]["is_assembly"] is True
    assert data["blocks"][1]["steps"][0]["parameters"]["target_block_ids"] == ["tofu_block"]

    assert len(fake.calls) == 1
    # Nobody selected: the generator runs without preferences.
    assert fake.calls[0]["preferences"] is None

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
            # The owner is not selected, so this must never reach the generator.
            UserItemPreference(user_id=owner_id, item_id=mushrooms, pref=PrefLevel.RESTRICTED),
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
    assert "mushrooms" not in str(prefs)


def test_generate_recipe_with_empty_member_ids_sends_no_preferences(
    client, db_session, install_generator
):
    owner_id, headers = register_and_login(client, email="empty@example.com")
    household_id = _make_household(db_session, owner_id)
    fake = install_generator(FakeRecipeGenerator(result=_make_structured_recipe()))

    res = client.post(
        "/api/recipes/generate",
        headers=headers,
        json={"prompt": "Anything", "household_id": household_id, "member_ids": []},
    )

    assert res.status_code == 201
    assert fake.calls[0]["preferences"] is None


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
        json={"prompt": "Dinner", "tags": ["vegan"], "preferences": {"spice": "mild"}},
    )

    assert res.status_code == 201
    assert fake.calls[0]["preferences"] is None


def test_generate_recipe_rejects_unauthenticated(client):
    res = client.post("/api/recipes/generate", json={"prompt": "Make pasta"})
    assert res.status_code == 401


def test_generate_recipe_returns_501_for_unimplemented_stub(client):
    _, headers = register_and_login(client, email="stub@example.com")
    res = client.post(
        "/api/recipes/generate",
        headers=headers,
        json={"prompt": "Make pasta"},
    )
    assert res.status_code == 501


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