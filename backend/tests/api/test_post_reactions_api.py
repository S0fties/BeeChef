"""API tests for liking and disliking meal posts.

Each user has at most one reaction per post. PUT sets it (like or dislike,
switching replaces the old one) and DELETE takes it back. Both answer with
the post's current counts and the caller's own reaction, and both feeds show
the same numbers.
"""

import pytest

from app.main import app
from app.models.meal_post_reaction import MealPostReaction
from app.services.image_moderator import get_image_moderator
from tests.helpers import (
    add_friendship,
    add_meal_post,
    add_recipe,
    count_rows,
    register_and_login,
)

POSTS_URL = "/api/v1/posts"


@pytest.fixture
def maya(client, db_session):
    """The author of a post."""
    user_id, headers = register_and_login(client, email="maya@example.com")
    recipe = add_recipe(db_session, user_id)
    return user_id, headers, add_meal_post(db_session, user_id, recipe.meal_id)


@pytest.fixture
def omar(client):
    return register_and_login(client, email="omar@example.com")


@pytest.fixture
def no_moderator(client):
    """Publishing and editing without photos never calls the moderator."""
    app.dependency_overrides[get_image_moderator] = lambda: None


def react(client, headers, post_id, reaction):
    return client.put(
        f"{POSTS_URL}/{post_id}/reaction", json={"reaction": reaction}, headers=headers
    )


def unreact(client, headers, post_id):
    return client.delete(f"{POSTS_URL}/{post_id}/reaction", headers=headers)


def reactions(like_count=0, dislike_count=0, my_reaction=None):
    return {
        "like_count": like_count,
        "dislike_count": dislike_count,
        "my_reaction": my_reaction,
    }


def feed_item(client, headers, post_id, url=POSTS_URL):
    items = client.get(url, headers=headers).json()["items"]
    return next(item for item in items if item["id"] == post_id)


# ---------- setting, switching and removing ----------

def test_like_a_post(client, maya, omar):
    _, _, post = maya

    response = react(client, omar[1], post.id, "like")

    assert response.status_code == 200
    assert response.json() == reactions(like_count=1, my_reaction="like")


def test_dislike_a_post(client, maya, omar):
    _, _, post = maya

    response = react(client, omar[1], post.id, "dislike")

    assert response.json() == reactions(dislike_count=1, my_reaction="dislike")


def test_switching_replaces_the_old_reaction(client, db_session, maya, omar):
    _, _, post = maya
    react(client, omar[1], post.id, "like")

    response = react(client, omar[1], post.id, "dislike")

    assert response.json() == reactions(dislike_count=1, my_reaction="dislike")
    assert count_rows(db_session, MealPostReaction) == 1


def test_same_reaction_twice_counts_once(client, db_session, maya, omar):
    _, _, post = maya

    react(client, omar[1], post.id, "like")
    response = react(client, omar[1], post.id, "like")

    assert response.json() == reactions(like_count=1, my_reaction="like")
    assert count_rows(db_session, MealPostReaction) == 1


def test_remove_a_reaction(client, db_session, maya, omar):
    _, _, post = maya
    react(client, omar[1], post.id, "like")

    response = unreact(client, omar[1], post.id)

    assert response.status_code == 200
    assert response.json() == reactions()
    assert count_rows(db_session, MealPostReaction) == 0


def test_removing_without_a_reaction_is_harmless(client, maya, omar):
    _, _, post = maya

    response = unreact(client, omar[1], post.id)

    assert response.status_code == 200
    assert response.json() == reactions()


def test_authors_can_react_to_their_own_post(client, maya):
    _, maya_headers, post = maya

    response = react(client, maya_headers, post.id, "like")

    assert response.json() == reactions(like_count=1, my_reaction="like")


# ---------- counts across users ----------

def test_counts_add_up_and_my_reaction_is_per_viewer(client, maya, omar):
    _, maya_headers, post = maya
    _, lina_headers = register_and_login(client, email="lina@example.com")
    react(client, omar[1], post.id, "like")
    react(client, lina_headers, post.id, "like")

    response = react(client, maya_headers, post.id, "dislike")

    assert response.json() == reactions(like_count=2, dislike_count=1, my_reaction="dislike")
    assert unreact(client, omar[1], post.id).json() == reactions(like_count=1, dislike_count=1)


def test_reactions_are_kept_per_post(client, db_session, maya, omar):
    maya_id, _, first = maya
    second = add_meal_post(db_session, maya_id, first.recipe_id)
    react(client, omar[1], first.id, "like")

    response = react(client, omar[1], second.id, "dislike")

    assert response.json() == reactions(dislike_count=1, my_reaction="dislike")
    assert feed_item(client, omar[1], first.id)["reactions"] == reactions(
        like_count=1, my_reaction="like"
    )


# ---------- reactions in the feeds ----------

def test_global_feed_shows_counts_and_the_viewers_reaction(client, maya, omar):
    _, maya_headers, post = maya
    react(client, omar[1], post.id, "like")
    react(client, maya_headers, post.id, "dislike")

    assert feed_item(client, omar[1], post.id)["reactions"] == reactions(1, 1, "like")
    # The author sees their own post, with their own reaction, on My posts.
    assert feed_item(client, maya_headers, post.id, url=f"{POSTS_URL}/mine")[
        "reactions"
    ] == reactions(1, 1, "dislike")


def test_friends_feed_shows_the_same_reactions(client, db_session, maya, omar):
    maya_id, _, post = maya
    omar_id, omar_headers = omar
    add_friendship(db_session, omar_id, maya_id)
    react(client, omar_headers, post.id, "like")

    item = feed_item(client, omar_headers, post.id, url=f"{POSTS_URL}/friends")

    assert item["reactions"] == reactions(like_count=1, my_reaction="like")


def test_post_without_reactions_shows_zero(client, maya, omar):
    _, _, post = maya

    assert feed_item(client, omar[1], post.id)["reactions"] == reactions()


def test_new_post_starts_without_reactions(client, db_session, omar, no_moderator):
    omar_id, headers = omar
    recipe = add_recipe(db_session, omar_id)

    response = client.post(
        POSTS_URL, data={"recipe_id": str(recipe.meal_id)}, headers=headers
    )

    assert response.status_code == 201
    assert response.json()["reactions"] == reactions()


def test_editing_a_post_keeps_its_reactions(client, maya, omar, no_moderator):
    _, maya_headers, post = maya
    react(client, omar[1], post.id, "like")
    react(client, maya_headers, post.id, "dislike")

    response = client.patch(
        f"{POSTS_URL}/{post.id}", data={"description": "Edited"}, headers=maya_headers
    )

    assert response.status_code == 200
    assert response.json()["reactions"] == reactions(1, 1, "dislike")


def test_deleting_a_post_removes_its_reactions(client, db_session, maya, omar):
    _, maya_headers, post = maya
    react(client, omar[1], post.id, "like")

    assert client.delete(f"{POSTS_URL}/{post.id}", headers=maya_headers).status_code == 204
    assert count_rows(db_session, MealPostReaction) == 0


# ---------- errors ----------

@pytest.mark.parametrize("call", [react, unreact], ids=["put", "delete"])
def test_unknown_post_is_not_found(client, omar, call):
    args = ("like",) if call is react else ()

    response = call(client, omar[1], 999_999, *args)

    assert response.status_code == 404
    assert response.json()["detail"] == "Post not found"


@pytest.mark.parametrize(
    "body",
    [{"reaction": "love"}, {"reaction": None}, {}],
    ids=["unknown-reaction", "null", "missing"],
)
def test_reaction_must_be_like_or_dislike(client, db_session, maya, omar, body):
    _, _, post = maya

    response = client.put(f"{POSTS_URL}/{post.id}/reaction", json=body, headers=omar[1])

    assert response.status_code == 400
    assert count_rows(db_session, MealPostReaction) == 0


@pytest.mark.parametrize("call", [react, unreact], ids=["put", "delete"])
def test_reacting_requires_authentication(client, maya, call):
    _, _, post = maya
    args = ("like",) if call is react else ()

    assert call(client, {}, post.id, *args).status_code == 401


def test_reacting_is_rate_limited_per_user(client, maya, omar):
    _, _, post = maya
    _, lina_headers = register_and_login(client, email="lina@example.com")

    statuses = [react(client, omar[1], post.id, "like").status_code for _ in range(61)]

    assert statuses[:60] == [200] * 60
    assert statuses[60] == 429
    # Another user's limit is separate.
    assert react(client, lina_headers, post.id, "like").status_code == 200
