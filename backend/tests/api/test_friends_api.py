"""API tests for friend search and friendship requests."""

import pytest

from app.models.friend_request import FriendRequest, FriendRequestStatus
from tests.helpers import (
    add_friendship,
    add_profile_photo,
    count_rows,
    register_and_login,
)

FRIENDS_URL = "/api/v1/friends"


def send_request(client, headers, friend_user_id):
    return client.post(
        f"{FRIENDS_URL}/requests",
        json={"friend_user_id": friend_user_id},
        headers=headers,
    )


def test_search_users_matches_username_and_excludes_current_user(client):
    own_id, headers = register_and_login(client, email="maya@example.com")
    friend_id, _ = register_and_login(client, email="mayal@example.com")
    register_and_login(client, email="other@example.com")

    response = client.get(
        f"{FRIENDS_URL}/search", params={"username": "MAYA"}, headers=headers
    )

    assert response.status_code == 200
    assert response.json() == [
        {
            "id": friend_id,
            "user_name": "mayal",
            "name": "Bee",
            "surname": "Chef",
            "has_photo": False,
        }
    ]
    assert all(user["id"] != own_id for user in response.json())
    assert "email" not in response.json()[0]


def test_send_request_and_accept_adds_each_user_to_the_other_friends(
    client, db_session
):
    sender_id, sender_headers = register_and_login(client, email="sender@example.com")
    recipient_id, recipient_headers = register_and_login(
        client, email="recipient@example.com"
    )

    sent = send_request(client, sender_headers, recipient_id)

    assert sent.status_code == 201
    sent_body = sent.json()
    assert sent_body["recipient_user_id"] == recipient_id
    assert sent_body["status"] == "pending"

    received = client.get(f"{FRIENDS_URL}/requests", headers=recipient_headers)
    assert received.status_code == 200
    assert len(received.json()) == 1
    request = received.json()[0]
    assert request["id"] == sent_body["id"]
    assert request["user_name"] == "sender"

    accepted = client.post(
        f"{FRIENDS_URL}/requests/{request['id']}/accept",
        headers=recipient_headers,
    )
    assert accepted.status_code == 200
    assert accepted.json()["status"] == "accepted"
    assert (
        client.get(FRIENDS_URL, headers=recipient_headers).json()[0]["id"] == sender_id
    )
    assert client.get(FRIENDS_URL, headers=sender_headers).json()[0]["id"] == recipient_id
    assert client.get(f"{FRIENDS_URL}/requests", headers=recipient_headers).json() == []
    assert count_rows(db_session, FriendRequest) == 1


def test_cannot_send_duplicate_or_reverse_pending_request(client, db_session):
    sender_id, sender_headers = register_and_login(client, email="sender@example.com")
    recipient_id, recipient_headers = register_and_login(
        client, email="recipient@example.com"
    )
    first = send_request(client, sender_headers, recipient_id)

    duplicate = send_request(client, sender_headers, recipient_id)
    reverse = send_request(client, recipient_headers, sender_id)

    assert first.status_code == 201
    assert duplicate.status_code == reverse.status_code == 409
    assert count_rows(db_session, FriendRequest) == 1


def test_sender_can_list_only_their_own_pending_requests(client):
    sender_id, sender_headers = register_and_login(
        client, email="sender@example.com"
    )
    recipient_id, recipient_headers = register_and_login(
        client, email="recipient@example.com"
    )
    _, other_headers = register_and_login(client, email="other@example.com")
    sent = send_request(client, sender_headers, recipient_id)

    sender_requests = client.get(
        f"{FRIENDS_URL}/requests/sent", headers=sender_headers
    )
    recipient_requests = client.get(
        f"{FRIENDS_URL}/requests/sent", headers=recipient_headers
    )
    unrelated_requests = client.get(
        f"{FRIENDS_URL}/requests/sent", headers=other_headers
    )

    assert sender_requests.status_code == 200
    assert sender_requests.json() == [
        {
            "id": sent.json()["id"],
            "user_id": recipient_id,
            "user_name": "recipient",
            "name": "Bee",
            "surname": "Chef",
            "has_photo": False,
            "status": "pending",
            "created_at": sent.json()["created_at"],
        }
    ]
    assert recipient_requests.json() == []
    assert unrelated_requests.json() == []


def test_sender_can_cancel_request_and_recipient_no_longer_sees_it(
    client, db_session
):
    sender_id, sender_headers = register_and_login(
        client, email="sender@example.com"
    )
    recipient_id, recipient_headers = register_and_login(
        client, email="recipient@example.com"
    )
    sent = send_request(client, sender_headers, recipient_id)

    cancelled = client.delete(
        f"{FRIENDS_URL}/requests/{sent.json()['id']}", headers=sender_headers
    )

    assert cancelled.status_code == 204
    assert client.get(
        f"{FRIENDS_URL}/requests/sent", headers=sender_headers
    ).json() == []
    assert client.get(
        f"{FRIENDS_URL}/requests", headers=recipient_headers
    ).json() == []
    assert count_rows(
        db_session, FriendRequest, FriendRequest.id == sent.json()["id"]
    ) == 0


def test_only_sender_can_cancel_pending_request(client, db_session):
    sender_id, sender_headers = register_and_login(
        client, email="sender@example.com"
    )
    recipient_id, recipient_headers = register_and_login(
        client, email="recipient@example.com"
    )
    sent = send_request(client, sender_headers, recipient_id)

    cancelled = client.delete(
        f"{FRIENDS_URL}/requests/{sent.json()['id']}", headers=recipient_headers
    )

    assert cancelled.status_code == 404
    assert client.get(FRIENDS_URL, headers=sender_headers).json() == []
    assert client.get(f"{FRIENDS_URL}/requests", headers=recipient_headers).json()
    assert count_rows(
        db_session, FriendRequest, FriendRequest.id == sent.json()["id"]
    ) == 1


@pytest.mark.parametrize(
    ("friend_id", "expected_status", "expected_detail"),
    [
        (0, 400, None),
        (999_999, 404, "User not found"),
    ],
)
def test_send_request_validates_target(
    client, friend_id, expected_status, expected_detail
):
    _, headers = register_and_login(client)

    response = send_request(client, headers, friend_id)

    assert response.status_code == expected_status
    if expected_detail:
        assert response.json() == {"detail": expected_detail}


def test_cannot_send_request_to_yourself(client):
    user_id, headers = register_and_login(client)

    response = send_request(client, headers, user_id)

    assert response.status_code == 400
    assert response.json() == {"detail": "Cannot add yourself"}


def test_only_recipient_can_accept_request(client):
    _, sender_headers = register_and_login(client, email="sender@example.com")
    recipient_id, recipient_headers = register_and_login(
        client, email="recipient@example.com"
    )
    _, other_headers = register_and_login(client, email="other@example.com")
    sent = send_request(client, sender_headers, recipient_id)

    response = client.post(
        f"{FRIENDS_URL}/requests/{sent.json()['id']}/accept",
        headers=other_headers,
    )

    assert sent.status_code == 201
    assert response.status_code == 404
    assert client.get(f"{FRIENDS_URL}/requests", headers=recipient_headers).json()


def test_declined_request_can_be_sent_again(client, db_session):
    _, sender_headers = register_and_login(client, email="sender@example.com")
    recipient_id, recipient_headers = register_and_login(
        client, email="recipient@example.com"
    )
    first = send_request(client, sender_headers, recipient_id)
    declined = client.post(
        f"{FRIENDS_URL}/requests/{first.json()['id']}/decline",
        headers=recipient_headers,
    )
    second = send_request(client, sender_headers, recipient_id)

    assert declined.status_code == 204
    assert second.status_code == 201
    assert count_rows(db_session, FriendRequest) == 2
    assert count_rows(
        db_session, FriendRequest, FriendRequest.status == FriendRequestStatus.DECLINED
    ) == 1


def test_either_friend_can_remove_the_friendship(client, db_session):
    requester_id, requester_headers = register_and_login(
        client, email="requester@example.com"
    )
    recipient_id, recipient_headers = register_and_login(
        client, email="recipient@example.com"
    )
    sent = send_request(client, requester_headers, recipient_id)
    accepted = client.post(
        f"{FRIENDS_URL}/requests/{sent.json()['id']}/accept",
        headers=recipient_headers,
    )
    assert accepted.status_code == 200
    assert count_rows(
        db_session, FriendRequest, FriendRequest.status == FriendRequestStatus.ACCEPTED
    ) == 1

    removed = client.delete(
        f"{FRIENDS_URL}/{requester_id}", headers=recipient_headers
    )

    assert removed.status_code == 204
    assert client.get(FRIENDS_URL, headers=requester_headers).json() == []
    assert client.get(FRIENDS_URL, headers=recipient_headers).json() == []
    assert count_rows(
        db_session, FriendRequest, FriendRequest.status == FriendRequestStatus.ACCEPTED
    ) == 0


def test_cannot_remove_a_non_friend(client, db_session):
    user_id, headers = register_and_login(client, email="user@example.com")
    other_id, other_headers = register_and_login(client, email="other@example.com")
    pending = send_request(client, headers, other_id)

    response = client.delete(f"{FRIENDS_URL}/{other_id}", headers=headers)

    assert response.status_code == 404
    assert response.json() == {"detail": "Friendship not found"}
    assert client.get(f"{FRIENDS_URL}/requests", headers=other_headers).json()[0][
        "user_id"
    ] == user_id
    assert count_rows(
        db_session, FriendRequest, FriendRequest.id == pending.json()["id"]
    ) == 1


def test_friend_endpoints_require_authentication(client):
    assert client.get(FRIENDS_URL).status_code == 401
    assert (
        client.get(f"{FRIENDS_URL}/search", params={"username": "maya"}).status_code
        == 401
    )
    assert client.get(f"{FRIENDS_URL}/requests").status_code == 401
    assert (
        client.post(
            f"{FRIENDS_URL}/requests", json={"friend_user_id": 1}
        ).status_code
        == 401
    )
    assert client.delete(f"{FRIENDS_URL}/1").status_code == 401
    assert client.get(f"{FRIENDS_URL}/requests/sent").status_code == 401
    assert client.delete(f"{FRIENDS_URL}/requests/1").status_code == 401


def test_friends_and_search_say_who_has_a_profile_photo(client, db_session):
    own_id, headers = register_and_login(client, email="viewer@example.com")
    with_photo, _ = register_and_login(client, email="cook_ada@example.com")
    without_photo, _ = register_and_login(client, email="cook_ben@example.com")
    add_friendship(db_session, own_id, with_photo)
    add_friendship(db_session, without_photo, own_id)
    add_profile_photo(db_session, with_photo)

    friends = client.get(FRIENDS_URL, headers=headers)
    found = client.get(
        f"{FRIENDS_URL}/search", params={"username": "cook"}, headers=headers
    )

    expected = {with_photo: True, without_photo: False}
    assert {user["id"]: user["has_photo"] for user in friends.json()} == expected
    assert {user["id"]: user["has_photo"] for user in found.json()} == expected


def test_friend_requests_say_whether_the_other_person_has_a_photo(client, db_session):
    sender_id, sender_headers = register_and_login(client, email="sender@example.com")
    recipient_id, recipient_headers = register_and_login(
        client, email="recipient@example.com"
    )
    send_request(client, sender_headers, recipient_id)
    add_profile_photo(db_session, sender_id)

    [received] = client.get(f"{FRIENDS_URL}/requests", headers=recipient_headers).json()
    [sent] = client.get(f"{FRIENDS_URL}/requests/sent", headers=sender_headers).json()

    assert (received["user_id"], received["has_photo"]) == (sender_id, True)
    assert (sent["user_id"], sent["has_photo"]) == (recipient_id, False)


def test_cannot_send_a_request_to_a_friend(client, db_session):
    user_id, headers = register_and_login(client, email="user@example.com")
    friend_id, friend_headers = register_and_login(client, email="friend@example.com")
    add_friendship(db_session, user_id, friend_id)

    from_user = send_request(client, headers, friend_id)
    from_friend = send_request(client, friend_headers, user_id)

    assert from_user.status_code == from_friend.status_code == 409
    assert from_user.json() == {"detail": "You're already friends."}
    assert count_rows(db_session, FriendRequest) == 1


def test_cancelled_request_cannot_be_accepted(client):
    _, sender_headers = register_and_login(client, email="sender@example.com")
    recipient_id, recipient_headers = register_and_login(
        client, email="recipient@example.com"
    )
    request_url = (
        f"{FRIENDS_URL}/requests/"
        f"{send_request(client, sender_headers, recipient_id).json()['id']}"
    )
    assert client.delete(request_url, headers=sender_headers).status_code == 204

    response = client.post(f"{request_url}/accept", headers=recipient_headers)

    assert response.status_code == 404
    assert client.get(FRIENDS_URL, headers=recipient_headers).json() == []


def test_declined_request_cannot_be_accepted(client):
    _, sender_headers = register_and_login(client, email="sender@example.com")
    recipient_id, recipient_headers = register_and_login(
        client, email="recipient@example.com"
    )
    request_url = (
        f"{FRIENDS_URL}/requests/"
        f"{send_request(client, sender_headers, recipient_id).json()['id']}"
    )
    assert client.post(f"{request_url}/decline", headers=recipient_headers).status_code == 204

    response = client.post(f"{request_url}/accept", headers=recipient_headers)

    assert response.status_code == 409
    assert client.get(FRIENDS_URL, headers=recipient_headers).json() == []
