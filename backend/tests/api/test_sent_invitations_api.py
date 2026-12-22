"""API tests for the admin's side of invitations: seeing and cancelling sent ones."""

from types import SimpleNamespace

import pytest

from app.models.invitation import Invitation, InvitationStatus
from tests.helpers import (
    add_friendship,
    add_household,
    add_invitation,
    add_member,
    count_rows,
    register_and_login,
)

HOUSEHOLDS_URL = "/api/v1/households"


def sent_url(household_id, invitation_id=None):
    url = f"{HOUSEHOLDS_URL}/{household_id}/invitations"
    return url if invitation_id is None else f"{url}/{invitation_id}"


@pytest.fixture
def house(client, db_session):
    """An admin who invited Maya to their household."""
    owner_id, owner_headers = register_and_login(client, email="owner@example.com")
    maya_id, maya_headers = register_and_login(
        client, email="maya@example.com", name="Maya", surname="Chen"
    )
    household = add_household(db_session, owner_id)
    return SimpleNamespace(
        id=household.id,
        owner_id=owner_id,
        owner_headers=owner_headers,
        maya_id=maya_id,
        maya_headers=maya_headers,
        invitation_id=add_invitation(db_session, household.id, owner_id, maya_id).id,
    )


# ---------- list ----------

def test_admin_sees_who_was_invited(client, house):
    response = client.get(sent_url(house.id), headers=house.owner_headers)

    assert response.status_code == 200
    [item] = response.json()
    assert item.pop("created_at")
    assert item == {
        "id": house.invitation_id,
        "invitee_user_id": house.maya_id,
        "user_name": "maya",
        "name": "Maya",
        "surname": "Chen",
    }


def test_only_open_invitations_of_this_household_are_listed(client, db_session, house):
    omar_id, _ = register_and_login(client, email="omar@example.com")
    for closed in (InvitationStatus.ACCEPTED, InvitationStatus.DECLINED):
        add_invitation(db_session, house.id, house.owner_id, omar_id, status=closed)
    other = add_household(db_session, house.owner_id, name="Beach House")
    add_invitation(db_session, other.id, house.owner_id, omar_id)

    items = client.get(sent_url(house.id), headers=house.owner_headers).json()

    assert [item["id"] for item in items] == [house.invitation_id]


# ---------- cancel ----------

def test_cancelled_invitation_disappears_for_both_sides(client, db_session, house):
    url = sent_url(house.id, house.invitation_id)

    response = client.delete(url, headers=house.owner_headers)

    assert response.status_code == 204
    assert client.get(sent_url(house.id), headers=house.owner_headers).json() == []
    assert client.get("/api/v1/invitations", headers=house.maya_headers).json() == []
    accept = client.post(
        f"/api/v1/invitations/{house.invitation_id}/accept", headers=house.maya_headers
    )
    assert accept.status_code == 404


def test_friend_can_be_invited_again_after_cancelling(client, db_session, house):
    add_friendship(db_session, house.owner_id, house.maya_id)
    client.delete(sent_url(house.id, house.invitation_id), headers=house.owner_headers)

    response = client.post(
        sent_url(house.id),
        json={"friend_user_id": house.maya_id},
        headers=house.owner_headers,
    )

    assert response.status_code == 201


@pytest.mark.parametrize(
    "closed_status", [InvitationStatus.ACCEPTED, InvitationStatus.DECLINED]
)
def test_answered_invitation_cannot_be_cancelled(client, db_session, house, closed_status):
    db_session.get(Invitation, house.invitation_id).status = closed_status
    db_session.commit()

    response = client.delete(
        sent_url(house.id, house.invitation_id), headers=house.owner_headers
    )

    assert response.status_code == 409
    assert response.json() == {"detail": "Invitation is no longer pending"}
    assert count_rows(db_session, Invitation) == 1


def test_invitation_must_belong_to_the_household_in_the_url(client, db_session, house):
    """Being the admin of one household gives no power over another's invitations."""
    omar_id, omar_headers = register_and_login(client, email="omar@example.com")
    omars_house = add_household(db_session, omar_id, name="Omar's")

    response = client.delete(
        sent_url(omars_house.id, house.invitation_id), headers=omar_headers
    )

    assert response.status_code == 404
    assert count_rows(db_session, Invitation) == 1


# ---------- permissions ----------

def test_plain_members_and_outsiders_have_no_access(client, db_session, house):
    omar_id, omar_headers = register_and_login(client, email="omar@example.com")
    add_member(db_session, omar_id, house.id)
    cancel_url = sent_url(house.id, house.invitation_id)

    assert client.get(sent_url(house.id), headers=omar_headers).status_code == 403
    assert client.delete(cancel_url, headers=omar_headers).status_code == 403
    assert client.get(sent_url(house.id), headers=house.maya_headers).status_code == 404
    assert client.delete(cancel_url, headers=house.maya_headers).status_code == 404
    assert client.get(sent_url(house.id)).status_code == 401
    assert client.delete(cancel_url).status_code == 401
    assert count_rows(db_session, Invitation) == 1
