"""Tests for the MealPostReaction model: one like or dislike per user and post."""

import pytest
from sqlalchemy import delete, func, select, text
from sqlalchemy.exc import IntegrityError

from app.models import MealPost, MealPostReaction, ReactionType, User
from tests.helpers import add_meal_post, add_recipe, add_user


@pytest.fixture
def author(db_session):
    return add_user(db_session, "maya@example.com", "maya")


@pytest.fixture
def reader(db_session):
    return add_user(db_session, "omar@example.com", "omar")


@pytest.fixture
def post(db_session, author):
    return add_meal_post(db_session, author.id, add_recipe(db_session, author.id).meal_id)


def react(db_session, post, user, reaction):
    db_session.add(MealPostReaction(post_id=post.id, user_id=user.id, reaction=reaction))
    db_session.commit()


def count_reactions(db_session) -> int:
    return db_session.scalar(select(func.count()).select_from(MealPostReaction))


def test_reaction_is_saved_with_its_time(db_session, post, reader):
    react(db_session, post, reader, ReactionType.LIKE)

    saved = db_session.get(MealPostReaction, (post.id, reader.id))
    assert saved.reaction == ReactionType.LIKE
    assert saved.created_at is not None


def test_reaction_is_stored_as_a_lowercase_value(db_session, post, reader):
    react(db_session, post, reader, ReactionType.DISLIKE)

    stored = db_session.execute(
        text("SELECT reaction::text FROM meal_post_reactions WHERE post_id = :id"),
        {"id": post.id},
    ).scalar_one()
    assert stored == "dislike"


def test_a_user_has_one_reaction_per_post(db_session, post, reader):
    react(db_session, post, reader, ReactionType.LIKE)

    db_session.add(
        MealPostReaction(post_id=post.id, user_id=reader.id, reaction=ReactionType.DISLIKE)
    )
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()


def test_different_users_can_react_to_the_same_post(db_session, post, author, reader):
    react(db_session, post, author, ReactionType.LIKE)
    react(db_session, post, reader, ReactionType.DISLIKE)

    assert count_reactions(db_session) == 2


def test_post_must_exist(db_session, reader):
    db_session.add(
        MealPostReaction(post_id=999_999, user_id=reader.id, reaction=ReactionType.LIKE)
    )
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()


def test_deleting_the_post_deletes_its_reactions(db_session, post, reader):
    react(db_session, post, reader, ReactionType.LIKE)

    # Plain SQL, so the database cascade is tested rather than the ORM.
    db_session.execute(delete(MealPost).where(MealPost.id == post.id))
    db_session.commit()

    assert count_reactions(db_session) == 0


def test_deleting_the_user_deletes_their_reactions(db_session, post, reader):
    react(db_session, post, reader, ReactionType.LIKE)

    db_session.execute(delete(User).where(User.id == reader.id))
    db_session.commit()

    assert count_reactions(db_session) == 0
