"""Tests for the MealPost and MealImage models."""

import pytest
from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError

from app.models import Household, MealImage, MealPost, User

PNG_BYTES = b"\x89PNG\r\n\x1a\n" + b"\x00" * 16


def make_user(db_session, email, user_name) -> User:
    user = User(
        email=email,
        hashed_password="hash",
        name="Bee",
        surname="Chef",
        user_name=user_name,
    )
    db_session.add(user)
    db_session.flush()
    return user


@pytest.fixture
def author(db_session):
    return make_user(db_session, "maya@example.com", "maya")


@pytest.fixture
def household(db_session):
    household = Household(name="Softies House")
    db_session.add(household)
    db_session.flush()
    return household


@pytest.fixture
def post(db_session, author, household):
    post = MealPost(
        author_user_id=author.id,
        household_id=household.id,
        title="Tomato pasta",
        description="Olive oil and fresh basil.",
    )
    db_session.add(post)
    db_session.commit()
    return post


def count(db_session, model) -> int:
    return db_session.scalar(select(func.count()).select_from(model))


def assert_commit_fails(db_session):
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()


def test_post_can_be_saved_and_read_back(db_session, post, author, household):
    db_session.expire_all()
    saved = db_session.get(MealPost, post.id)

    assert saved.author_user_id == author.id
    assert saved.household_id == household.id
    assert saved.title == "Tomato pasta"
    assert saved.description == "Olive oil and fresh basil."
    assert saved.created_at is not None
    assert saved.image is None


def test_description_is_optional(db_session, author, household):
    post = MealPost(
        author_user_id=author.id, household_id=household.id, title="Menemen"
    )
    db_session.add(post)
    db_session.commit()

    assert db_session.get(MealPost, post.id).description is None


def test_blank_title_is_rejected_by_the_database(db_session, author, household):
    db_session.add(
        MealPost(author_user_id=author.id, household_id=household.id, title="   ")
    )
    assert_commit_fails(db_session)


def test_author_must_be_an_existing_user(db_session, household):
    db_session.add(
        MealPost(author_user_id=999_999, household_id=household.id, title="Soup")
    )
    assert_commit_fails(db_session)


def test_household_must_exist(db_session, author):
    db_session.add(
        MealPost(author_user_id=author.id, household_id=999_999, title="Soup")
    )
    assert_commit_fails(db_session)


def test_image_is_saved_with_its_post(db_session, author, household):
    post = MealPost(
        author_user_id=author.id,
        household_id=household.id,
        title="Garden salad",
        image=MealImage(image_data=PNG_BYTES, mime_type="image/png"),
    )
    db_session.add(post)
    db_session.commit()
    db_session.expire_all()

    saved = db_session.get(MealPost, post.id)
    assert saved.image.image_data == PNG_BYTES
    assert saved.image.mime_type == "image/png"


def test_post_can_have_only_one_image(db_session, post):
    db_session.add(
        MealImage(post_id=post.id, image_data=PNG_BYTES, mime_type="image/png")
    )
    db_session.commit()

    db_session.add(
        MealImage(post_id=post.id, image_data=PNG_BYTES, mime_type="image/png")
    )
    assert_commit_fails(db_session)


def test_image_type_must_be_jpeg_png_or_webp(db_session, post):
    db_session.add(
        MealImage(post_id=post.id, image_data=b"GIF89a", mime_type="image/gif")
    )
    assert_commit_fails(db_session)


def test_deleting_a_post_deletes_its_image(db_session, post):
    db_session.add(
        MealImage(post_id=post.id, image_data=PNG_BYTES, mime_type="image/png")
    )
    db_session.commit()

    # Delete with plain SQL so the database cascade is tested, not the ORM.
    db_session.execute(delete(MealPost).where(MealPost.id == post.id))
    db_session.commit()

    assert count(db_session, MealImage) == 0


def test_deleting_the_household_deletes_its_posts(db_session, post, household):
    db_session.execute(delete(Household).where(Household.id == household.id))
    db_session.commit()

    assert count(db_session, MealPost) == 0


def test_deleting_the_author_deletes_their_posts(db_session, post, author):
    db_session.execute(delete(User).where(User.id == author.id))
    db_session.commit()

    assert count(db_session, MealPost) == 0
