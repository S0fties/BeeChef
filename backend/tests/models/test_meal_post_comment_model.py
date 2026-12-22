"""Tests for the MealPostComment model: who and what a comment depends on."""

import pytest
from sqlalchemy import delete
from sqlalchemy.exc import IntegrityError

from app.models import MealPost, MealPostComment, User
from tests.helpers import add_meal_post, add_recipe, add_user, count_rows


@pytest.fixture
def reader(db_session):
    return add_user(db_session, "omar@example.com", "omar")


@pytest.fixture
def post(db_session):
    author = add_user(db_session, "maya@example.com", "maya")
    return add_meal_post(db_session, author.id, add_recipe(db_session, author.id).meal_id)


@pytest.fixture
def comment(db_session, post, reader):
    comment = MealPostComment(post_id=post.id, user_id=reader.id, body="Looks great")
    db_session.add(comment)
    db_session.commit()
    return comment


def test_comment_is_saved_with_its_time(comment):
    assert comment.id is not None
    assert comment.created_at is not None


def test_a_user_can_comment_more_than_once(db_session, post, reader, comment):
    db_session.add(MealPostComment(post_id=post.id, user_id=reader.id, body="Made it!"))
    db_session.commit()

    assert count_rows(db_session, MealPostComment) == 2


def test_post_must_exist(db_session, reader):
    db_session.add(MealPostComment(post_id=999_999, user_id=reader.id, body="Hello"))
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()


def test_deleting_the_post_deletes_its_comments(db_session, post, comment):
    # Plain SQL, so the database cascade is tested rather than the ORM.
    db_session.execute(delete(MealPost).where(MealPost.id == post.id))
    db_session.commit()

    assert count_rows(db_session, MealPostComment) == 0


def test_deleting_the_user_deletes_their_comments(db_session, reader, comment):
    db_session.execute(delete(User).where(User.id == reader.id))
    db_session.commit()

    assert count_rows(db_session, MealPostComment) == 0
