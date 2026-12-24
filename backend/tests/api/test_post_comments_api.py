"""API tests for commenting on meal posts.

Any signed-in user can read and write comments. A comment can be deleted by
the person who wrote it and by the author of the post.
"""

import pytest

from app.models.meal_post_comment import MealPostComment
from tests.helpers import (
    add_friendship,
    add_meal_post,
    add_profile_photo,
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
    """A signed-in user with no household and no friends."""
    return register_and_login(
        client, email="omar@example.com", name="Omar", surname="Patel"
    )


def comments_url(post_id):
    return f"{POSTS_URL}/{post_id}/comments"


def comment(client, headers, post_id, body="Looks great"):
    return client.post(comments_url(post_id), json={"body": body}, headers=headers)


def read(client, headers, post_id, **params):
    return client.get(comments_url(post_id), params=params, headers=headers)


def bodies(response):
    return [item["body"] for item in response.json()["items"]]


def feed_count(client, headers, post_id, url=POSTS_URL):
    items = client.get(url, headers=headers).json()["items"]
    return next(item["comment_count"] for item in items if item["id"] == post_id)


# ---------- writing ----------

def test_user_comments_on_a_post(client, db_session, maya, omar):
    omar_id, headers = omar
    add_profile_photo(db_session, omar_id)

    response = comment(client, headers, maya[2].id, "  Looks great!  ")

    assert response.status_code == 201
    body = response.json()
    assert body.pop("id") > 0
    assert body.pop("created_at")
    assert body == {
        "body": "Looks great!",
        "author": {
            "id": omar_id,
            "user_name": "omar",
            "name": "Omar",
            "surname": "Patel",
            "has_photo": True,
        },
        "can_delete": True,
    }


@pytest.mark.parametrize("body", ["", "   ", "x" * 301, "nul \x00 byte", None])
def test_invalid_comments_are_refused(client, db_session, maya, omar, body):
    response = comment(client, omar[1], maya[2].id, body)

    assert response.status_code == 400
    assert count_rows(db_session, MealPostComment) == 0


@pytest.mark.parametrize("length", [1, 2, 299, 300])
def test_comments_of_1_to_300_characters_are_saved(client, maya, omar, length):
    response = comment(client, omar[1], maya[2].id, "x" * length)

    assert response.status_code == 201
    assert response.json()["body"] == "x" * length


def test_longest_comment_with_line_breaks_and_emoji_is_kept(client, maya, omar):
    text = ("Harika 🍝\n" * 40)[:300].strip()

    comment(client, omar[1], maya[2].id, text)

    assert bodies(read(client, omar[1], maya[2].id)) == [text]


# ---------- reading ----------

def test_comments_are_listed_newest_first_with_paging(client, maya, omar):
    _, maya_headers, post = maya
    for number in range(1, 6):
        comment(client, omar[1], post.id, f"Comment {number}")

    first = read(client, maya_headers, post.id, limit=2)
    second = read(
        client, maya_headers, post.id, limit=2, before_id=first.json()["next_before_id"]
    )
    last = read(
        client, maya_headers, post.id, limit=2, before_id=second.json()["next_before_id"]
    )

    assert bodies(first) == ["Comment 5", "Comment 4"]
    assert bodies(second) == ["Comment 3", "Comment 2"]
    assert bodies(last) == ["Comment 1"]
    assert last.json()["next_before_id"] is None


def test_only_comments_of_that_post_are_listed(client, db_session, maya, omar):
    maya_id, _, post = maya
    other = add_meal_post(db_session, maya_id, add_recipe(db_session, maya_id).meal_id)
    comment(client, omar[1], other.id, "On the other post")

    response = read(client, omar[1], post.id)

    assert response.json() == {"items": [], "next_before_id": None}


def test_reader_is_told_which_comments_they_can_delete(client, maya, omar):
    _, maya_headers, post = maya
    comment(client, omar[1], post.id, "From Omar")
    comment(client, maya_headers, post.id, "From Maya")

    def deletable(headers):
        items = read(client, headers, post.id).json()["items"]
        return {item["body"]: item["can_delete"] for item in items}

    assert deletable(omar[1]) == {"From Omar": True, "From Maya": False}
    # Maya wrote the post, so she can clean up under it.
    assert deletable(maya_headers) == {"From Omar": True, "From Maya": True}


def test_email_is_never_shown(client, maya, omar):
    comment(client, omar[1], maya[2].id)

    assert "omar@example.com" not in read(client, maya[1], maya[2].id).text


# ---------- deleting ----------

def test_writer_deletes_their_own_comment(client, db_session, maya, omar):
    created = comment(client, omar[1], maya[2].id).json()

    response = client.delete(f"{comments_url(maya[2].id)}/{created['id']}", headers=omar[1])

    assert response.status_code == 204
    assert count_rows(db_session, MealPostComment) == 0


def test_post_author_deletes_someone_elses_comment(client, db_session, maya, omar):
    created = comment(client, omar[1], maya[2].id).json()

    response = client.delete(f"{comments_url(maya[2].id)}/{created['id']}", headers=maya[1])

    assert response.status_code == 204
    assert count_rows(db_session, MealPostComment) == 0


def test_nobody_else_can_delete_a_comment(client, db_session, maya, omar):
    _, lina_headers = register_and_login(client, email="lina@example.com")
    created = comment(client, omar[1], maya[2].id).json()

    response = client.delete(
        f"{comments_url(maya[2].id)}/{created['id']}", headers=lina_headers
    )

    assert response.status_code == 403
    assert count_rows(db_session, MealPostComment) == 1


def test_own_post_cannot_be_used_to_delete_comments_elsewhere(client, db_session, maya, omar):
    """The comment must belong to the post in the URL."""
    omar_id, omar_headers = omar
    omars_post = add_meal_post(db_session, omar_id, add_recipe(db_session, omar_id).meal_id)
    mayas_comment = comment(client, maya[1], maya[2].id).json()

    response = client.delete(
        f"{comments_url(omars_post.id)}/{mayas_comment['id']}", headers=omar_headers
    )

    assert response.status_code == 404
    assert count_rows(db_session, MealPostComment) == 1


# ---------- comment count on posts ----------

def test_every_feed_shows_the_comment_count(client, db_session, maya, omar):
    maya_id, maya_headers, post = maya
    omar_id, omar_headers = omar
    add_friendship(db_session, omar_id, maya_id)
    quiet = add_meal_post(db_session, maya_id, add_recipe(db_session, maya_id).meal_id)
    comment(client, omar_headers, post.id)
    comment(client, maya_headers, post.id)

    assert feed_count(client, omar_headers, post.id) == 2
    assert feed_count(client, omar_headers, quiet.id) == 0
    assert feed_count(client, omar_headers, post.id, f"{POSTS_URL}/friends") == 2
    assert feed_count(client, maya_headers, post.id, f"{POSTS_URL}/mine") == 2


def test_likes_do_not_change_the_comment_count(client, maya, omar):
    post = maya[2]
    comment(client, omar[1], post.id)
    comment(client, omar[1], post.id)
    for headers in (maya[1], omar[1]):
        client.put(
            f"{POSTS_URL}/{post.id}/reaction", json={"reaction": "like"}, headers=headers
        )

    [item] = client.get(POSTS_URL, headers=omar[1]).json()["items"]

    assert item["comment_count"] == 2
    assert item["reactions"]["like_count"] == 2


def test_editing_a_post_keeps_its_comment_count(client, maya, omar):
    _, maya_headers, post = maya
    comment(client, omar[1], post.id)

    response = client.patch(
        f"{POSTS_URL}/{post.id}", data={"description": "Edited"}, headers=maya_headers
    )

    assert response.json()["comment_count"] == 1


# ---------- errors ----------

def test_missing_post_is_not_found(client, omar):
    assert read(client, omar[1], 999_999).status_code == 404
    assert comment(client, omar[1], 999_999).status_code == 404
    assert client.delete(f"{comments_url(999_999)}/1", headers=omar[1]).status_code == 404


def test_missing_comment_is_not_found(client, maya, omar):
    response = client.delete(f"{comments_url(maya[2].id)}/999999", headers=omar[1])

    assert response.status_code == 404


def test_comments_require_authentication(client, maya):
    url = comments_url(maya[2].id)

    assert client.get(url).status_code == 401
    assert client.post(url, json={"body": "Hi"}).status_code == 401
    assert client.delete(f"{url}/1").status_code == 401
