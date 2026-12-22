"""Tests for the PostNotification model: what a notification depends on."""

import pytest
from sqlalchemy import delete
from sqlalchemy.exc import IntegrityError

from app.models import MealPost, PostNotification, User
from tests.helpers import add_meal_post, add_recipe, add_user, count_rows


@pytest.fixture
def reader(db_session):
    return add_user(db_session, "omar@example.com", "omar")


@pytest.fixture
def post(db_session):
    author = add_user(db_session, "maya@example.com", "maya")
    return add_meal_post(db_session, author.id, add_recipe(db_session, author.id).meal_id)


@pytest.fixture
def notification(db_session, reader, post):
    notification = PostNotification(user_id=reader.id, post_id=post.id)
    db_session.add(notification)
    db_session.commit()
    return notification


def test_a_user_is_told_about_a_post_only_once(db_session, reader, post, notification):
    db_session.expunge(notification)
    db_session.add(PostNotification(user_id=reader.id, post_id=post.id))
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()


# Plain SQL below, so the database cascade is tested rather than the ORM.

def test_deleting_the_user_deletes_their_notifications(db_session, reader, notification):
    db_session.execute(delete(User).where(User.id == reader.id))
    db_session.commit()

    assert count_rows(db_session, PostNotification) == 0


def test_deleting_the_post_deletes_its_notifications(db_session, post, notification):
    db_session.execute(delete(MealPost).where(MealPost.id == post.id))
    db_session.commit()

    assert count_rows(db_session, PostNotification) == 0
