"""Tests for Recipe and FavoriteMeal PostgreSQL persistence and GIN index."""

from sqlalchemy import inspect, text

from app.models.recipe import FavoriteMeal, Recipe, RecipeImage
from app.models.user import User


def _create_user(db_session, email="chef@example.com", user_name="chef1") -> User:
    user = User(
        email=email,
        hashed_password="hash",
        name="Bee",
        surname="Chef",
        user_name=user_name,
    )
    db_session.add(user)
    db_session.commit()
    return user


def _sample_blocks():
    return [
        {
            "block_id": "prep_veg",
            "title": "Roast Vegetables",
            "is_assembly": False,
            "steps": [
                {
                    "step_order": 1,
                    "action": "chop",
                    "target_ingredients": ["zucchini", "bell pepper"],
                    "parameters": {
                        "thickness_cm": 1.5,
                        "duration_sec": 120,
                        "heat_level": None,
                        "target_block_ids": None,
                    },
                    "instruction_text": "Chop vegetables into 1.5 cm chunks.",
                }
            ],
        },
        {
            "block_id": "final_bowl",
            "title": "Assemble Bowl",
            "is_assembly": True,
            "steps": [
                {
                    "step_order": 1,
                    "action": "assemble",
                    "target_ingredients": ["tahini"],
                    "parameters": {
                        "thickness_cm": None,
                        "duration_sec": 60,
                        "heat_level": None,
                        "target_block_ids": ["prep_veg"],
                    },
                    "instruction_text": "Combine roasted vegetables with tahini.",
                }
            ],
        },
    ]


def test_recipe_jsonb_and_array_persistence(db_session):
    user = _create_user(db_session)
    recipe = Recipe(
        user_id=user.id,
        title="Roasted Veg Tahini Bowl",
        total_prep_minutes=30,
        tags=["vegan", "gluten_free", "quick"],
        blocks=_sample_blocks(),
        is_public=True,
    )
    db_session.add(recipe)
    db_session.commit()
    db_session.expire_all()

    saved = db_session.get(Recipe, recipe.meal_id)
    assert saved is not None
    assert saved.title == "Roasted Veg Tahini Bowl"
    assert saved.total_prep_minutes == 30
    assert saved.tags == ["vegan", "gluten_free", "quick"]
    assert saved.blocks == _sample_blocks()
    assert saved.blocks[1]["is_assembly"] is True
    assert saved.blocks[1]["steps"][0]["parameters"]["target_block_ids"] == ["prep_veg"]
    assert saved.created_at is not None


def test_recipes_table_has_gin_index_on_tags(engine):
    inspector = inspect(engine)
    indexes = inspector.get_indexes("recipes")
    gin_idx = next((idx for idx in indexes if idx["name"] == "ix_recipes_tags_gin"), None)
    assert gin_idx is not None
    assert gin_idx["column_names"] == ["tags"]

    with engine.connect() as conn:
        indexdef = conn.execute(
            text(
                "SELECT indexdef FROM pg_indexes "
                "WHERE tablename = 'recipes' AND indexname = 'ix_recipes_tags_gin'"
            )
        ).scalar_one()
    assert "USING gin" in indexdef


def test_favorite_meal_persistence_and_cascade(db_session):
    user = _create_user(db_session)
    recipe = Recipe(
        user_id=user.id,
        title="Quick Oats",
        total_prep_minutes=5,
        tags=["breakfast", "quick"],
        blocks=_sample_blocks(),
        is_public=True,
    )
    db_session.add(recipe)
    db_session.commit()

    fav = FavoriteMeal(user_id=user.id, meal_id=recipe.meal_id)
    db_session.add(fav)
    db_session.commit()

    saved_fav = db_session.get(FavoriteMeal, (user.id, recipe.meal_id))
    assert saved_fav is not None
    assert saved_fav.created_at is not None

    db_session.delete(recipe)
    db_session.commit()
    assert db_session.get(FavoriteMeal, (user.id, recipe.meal_id)) is None


def test_recipe_image_can_be_created_read_and_cascades(db_session):
    user = _create_user(db_session, email="photo@example.com", user_name="photochef")
    recipe = Recipe(
        user_id=user.id,
        title="Menemen",
        total_prep_minutes=15,
        tags=["breakfast"],
        blocks=_sample_blocks(),
        is_public=False,
    )
    db_session.add(recipe)
    db_session.commit()

    payload = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32
    image = RecipeImage(
        recipe_id=recipe.meal_id,
        image_data=payload,
        mime_type="image/png",
    )
    db_session.add(image)
    db_session.commit()
    db_session.refresh(image)
    assert image.updated_at is not None

    saved = db_session.get(RecipeImage, recipe.meal_id)
    assert saved is not None
    assert saved.image_data == payload
    assert saved.mime_type == "image/png"

    db_session.delete(recipe)
    db_session.commit()
    assert db_session.get(RecipeImage, recipe.meal_id) is None
