"""Tests for the MealPost and MealImage models."""

import uuid

import pytest
from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError

from app.models import MealImage, MealPost, Recipe, User
from tests.helpers import add_recipe

PNG_BYTES = b"\x89PNG\r\n\x1a\n" + b"\x00" * 16


@pytest.fixture
def author(db_session):
    user = User(
        email="maya@example.com",
        hashed_password="hash",
        name="Bee",
        surname="Chef",
        user_name="maya",
    )
    db_session.add(user)
    db_session.flush()
    return user


@pytest.fixture
def recipe(db_session, author):
    return add_recipe(db_session, author.id)


@pytest.fixture
def post(db_session, author, recipe):
    post = MealPost(
        author_user_id=author.id,
        recipe_id=recipe.meal_id,
        description="Olive oil and fresh basil.",
    )
    db_session.add(post)
    db_session.commit()
    return post


def png(position):
    return MealImage(position=position, image_data=PNG_BYTES, mime_type="image/png")


def count(db_session, model) -> int:
    return db_session.scalar(select(func.count()).select_from(model))


def assert_commit_fails(db_session):
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()


def test_post_can_be_saved_and_read_back(db_session, post, author, recipe):
    db_session.expire_all()
    saved = db_session.get(MealPost, post.id)

    assert saved.author_user_id == author.id
    assert saved.recipe_id == recipe.meal_id
    assert saved.description == "Olive oil and fresh basil."
    assert saved.created_at is not None
    assert saved.images == []


def test_description_is_optional(db_session, author, recipe):
    post = MealPost(author_user_id=author.id, recipe_id=recipe.meal_id)
    db_session.add(post)
    db_session.commit()

    assert db_session.get(MealPost, post.id).description is None


def test_post_needs_a_recipe(db_session, author):
    db_session.add(MealPost(author_user_id=author.id))
    assert_commit_fails(db_session)


def test_recipe_must_exist(db_session, author):
    db_session.add(MealPost(author_user_id=author.id, recipe_id=uuid.uuid4()))
    assert_commit_fails(db_session)


def test_author_must_be_an_existing_user(db_session, recipe):
    db_session.add(MealPost(author_user_id=999_999, recipe_id=recipe.meal_id))
    assert_commit_fails(db_session)


def test_images_are_kept_in_their_position_order(db_session, author, recipe):
    post = MealPost(
        author_user_id=author.id,
        recipe_id=recipe.meal_id,
        images=[png(1), png(0), png(2)],
    )
    db_session.add(post)
    db_session.commit()
    db_session.expire_all()

    saved = db_session.get(MealPost, post.id)
    assert [image.position for image in saved.images] == [0, 1, 2]


def test_two_images_cannot_share_a_position(db_session, post):
    db_session.add_all(
        [
            MealImage(post_id=post.id, position=0, image_data=PNG_BYTES, mime_type="image/png"),
            MealImage(post_id=post.id, position=0, image_data=PNG_BYTES, mime_type="image/png"),
        ]
    )
    assert_commit_fails(db_session)


def test_image_type_must_be_jpeg_png_or_webp(db_session, post):
    db_session.add(
        MealImage(post_id=post.id, position=0, image_data=b"GIF89a", mime_type="image/gif")
    )
    assert_commit_fails(db_session)


def test_deleting_a_post_deletes_its_images(db_session, post):
    db_session.add_all(
        [
            MealImage(post_id=post.id, position=0, image_data=PNG_BYTES, mime_type="image/png"),
            MealImage(post_id=post.id, position=1, image_data=PNG_BYTES, mime_type="image/png"),
        ]
    )
    db_session.commit()

    # Plain SQL, so the database cascade is tested rather than the ORM.
    db_session.execute(delete(MealPost).where(MealPost.id == post.id))
    db_session.commit()

    assert count(db_session, MealImage) == 0


def test_deleting_the_recipe_deletes_its_posts(db_session, post, recipe):
    db_session.execute(delete(Recipe).where(Recipe.meal_id == recipe.meal_id))
    db_session.commit()

    assert count(db_session, MealPost) == 0


def test_deleting_the_author_deletes_their_posts(db_session, post, author):
    db_session.execute(delete(User).where(User.id == author.id))
    db_session.commit()

    assert count(db_session, MealPost) == 0
