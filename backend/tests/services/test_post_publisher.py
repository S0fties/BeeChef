"""Tests for PostPublisher, the subject of the Observer pattern."""

import pytest

from app.models import MealPost
from app.services.post_publisher import PostPublisher
from tests.helpers import add_meal_post, add_recipe, add_user, count_rows


class RecordingObserver:
    def __init__(self):
        self.post_ids = []

    def on_post_published(self, db, post):
        self.post_ids.append(post.id)


class FailingObserver:
    def on_post_published(self, db, post):
        raise RuntimeError("observer is broken")


@pytest.fixture
def post(db_session):
    author = add_user(db_session, "maya@example.com", "maya")
    return add_meal_post(db_session, author.id, add_recipe(db_session, author.id).meal_id)


def test_every_attached_observer_is_told_once(db_session, post):
    publisher = PostPublisher()
    first, second = RecordingObserver(), RecordingObserver()
    publisher.attach(first)
    publisher.attach(first)
    publisher.attach(second)

    publisher.notify(db_session, post)

    assert first.post_ids == [post.id]
    assert second.post_ids == [post.id]


def test_a_detached_observer_is_not_told(db_session, post):
    publisher = PostPublisher()
    observer = RecordingObserver()
    publisher.attach(observer)
    publisher.detach(observer)

    publisher.notify(db_session, post)

    assert observer.post_ids == []


def test_a_failing_observer_affects_neither_the_post_nor_the_others(db_session, post):
    publisher = PostPublisher()
    observer = RecordingObserver()
    publisher.attach(FailingObserver())
    publisher.attach(observer)

    publisher.notify(db_session, post)

    assert observer.post_ids == [post.id]
    assert count_rows(db_session, MealPost) == 1
