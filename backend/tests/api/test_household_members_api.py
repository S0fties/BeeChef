"""API tests for household membership (/api/v1/households/{id}/members)."""

import pytest
from sqlalchemy import select

from app.models.household import Household
from app.models.household_member import HouseholdMember, HouseholdRole
from app.models.user_pp import UserPP
from tests.helpers import (
    add_friendship,
    add_household,
    add_member,
    count_rows,
    register_and_login,
)

HOUSEHOLDS_URL = "/api/v1/households"


def members_url(household_id: int) -> str:
    return f"{HOUSEHOLDS_URL}/{household_id}/members"


def member_url(household_id: int, user_id: int) -> str:
    return f"{members_url(household_id)}/{user_id}"


def is_member(db_session, user_id: int, household_id: int) -> bool:
    return (
        count_rows(
            db_session,
            HouseholdMember,
            HouseholdMember.user_id == user_id,
            HouseholdMember.household_id == household_id,
        )
        == 1
    )


# ---------- list members ----------

@pytest.mark.parametrize("role", [HouseholdRole.OWNER, HouseholdRole.MEMBER])
def test_every_member_role_can_list_members(client, db_session, role):
    owner_id, owner_headers = register_and_login(client, email="owner@example.com")
    member_id, member_headers = register_and_login(client, email="member@example.com")
    household = add_household(db_session, owner_id)
    add_member(db_session, member_id, household.id)
    headers = owner_headers if role == HouseholdRole.OWNER else member_headers

    response = client.get(members_url(household.id), headers=headers)

    assert response.status_code == 200
    assert {member["user_id"] for member in response.json()} == {owner_id, member_id}


def test_list_members_returns_profile_fields_and_roles(client, db_session):
    owner_id, headers = register_and_login(
        client, email="alex@example.com", name="Alex", surname="Owner", user_name="alex"
    )
    member_id, _ = register_and_login(
        client, email="maya@example.com", name="Maya", surname="Member", user_name="maya"
    )
    household = add_household(db_session, owner_id)
    add_member(db_session, member_id, household.id)

    response = client.get(members_url(household.id), headers=headers)

    assert response.status_code == 200
    assert response.json() == [
        {
            "user_id": owner_id,
            "user_name": "alex",
            "name": "Alex",
            "surname": "Owner",
            "role": "owner",
            "has_photo": False,
        },
        {
            "user_id": member_id,
            "user_name": "maya",
            "name": "Maya",
            "surname": "Member",
            "role": "member",
            "has_photo": False,
        },
    ]


def test_list_members_says_who_has_a_profile_photo(client, db_session):
    owner_id, headers = register_and_login(client, email="owner@example.com")
    member_id, _ = register_and_login(client, email="member@example.com")
    household = add_household(db_session, owner_id)
    add_member(db_session, member_id, household.id)
    db_session.add(UserPP(user_id=member_id, photo_data=b"\x89PNG", mime_type="image/png"))
    db_session.commit()

    response = client.get(members_url(household.id), headers=headers)

    assert response.status_code == 200
    assert {m["user_id"]: m["has_photo"] for m in response.json()} == {
        owner_id: False,
        member_id: True,
    }


def test_list_members_does_not_expose_emails(client, db_session):
    owner_id, headers = register_and_login(client)
    household = add_household(db_session, owner_id)

    response = client.get(members_url(household.id), headers=headers)

    assert response.status_code == 200
    assert "email" not in response.json()[0]


def test_list_members_puts_owner_first_then_join_order(client, db_session):
    first_member_id, headers = register_and_login(client, email="first@example.com")
    second_member_id, _ = register_and_login(client, email="second@example.com")
    owner_id, _ = register_and_login(client, email="owner@example.com")
    household = add_household(db_session, owner_id)
    add_member(db_session, first_member_id, household.id)
    add_member(db_session, second_member_id, household.id)

    response = client.get(members_url(household.id), headers=headers)

    assert response.status_code == 200
    assert [member["user_id"] for member in response.json()] == [
        owner_id,
        first_member_id,
        second_member_id,
    ]


def test_list_members_only_includes_that_household(client, db_session):
    owner_id, headers = register_and_login(client, email="owner@example.com")
    other_id, _ = register_and_login(client, email="other@example.com")
    household = add_household(db_session, owner_id, name="Ours")
    add_household(db_session, other_id, name="Theirs")

    response = client.get(members_url(household.id), headers=headers)

    assert response.status_code == 200
    assert [member["user_id"] for member in response.json()] == [owner_id]


def test_list_members_hides_existence_from_non_members(client, db_session):
    owner_id, _ = register_and_login(client, email="owner@example.com")
    _, outsider_headers = register_and_login(client, email="outsider@example.com")
    household = add_household(db_session, owner_id)

    existing = client.get(members_url(household.id), headers=outsider_headers)
    missing = client.get(members_url(household.id + 1000), headers=outsider_headers)

    assert existing.status_code == 404
    assert existing.json() == {"detail": "Household not found"}
    assert missing.status_code == 404
    assert missing.json() == existing.json()


def test_list_members_without_token_returns_401(client, db_session):
    owner_id, _ = register_and_login(client)
    household = add_household(db_session, owner_id)

    response = client.get(members_url(household.id))

    assert response.status_code == 401


# ---------- remove member ----------

def test_owner_can_remove_member(client, db_session):
    owner_id, headers = register_and_login(client, email="owner@example.com")
    member_id, _ = register_and_login(client, email="member@example.com")
    household = add_household(db_session, owner_id)
    add_member(db_session, member_id, household.id)

    response = client.delete(member_url(household.id, member_id), headers=headers)

    assert response.status_code == 204
    assert response.content == b""
    assert not is_member(db_session, member_id, household.id)
    assert is_member(db_session, owner_id, household.id)
    assert db_session.get(Household, household.id) is not None


def test_removed_member_loses_access_to_household(client, db_session):
    owner_id, owner_headers = register_and_login(client, email="owner@example.com")
    member_id, member_headers = register_and_login(client, email="member@example.com")
    household = add_household(db_session, owner_id)
    add_member(db_session, member_id, household.id)

    client.delete(member_url(household.id, member_id), headers=owner_headers)

    response = client.get(f"{HOUSEHOLDS_URL}/{household.id}", headers=member_headers)
    assert response.status_code == 404
    assert client.get(HOUSEHOLDS_URL, headers=member_headers).json() == []


def test_removing_member_keeps_their_other_households(client, db_session):
    owner_id, owner_headers = register_and_login(client, email="owner@example.com")
    member_id, _ = register_and_login(client, email="member@example.com")
    household = add_household(db_session, owner_id)
    own_household = add_household(db_session, member_id, name="Member Home")
    add_member(db_session, member_id, household.id)

    client.delete(member_url(household.id, member_id), headers=owner_headers)

    assert is_member(db_session, member_id, own_household.id)


def test_removed_member_can_be_invited_again(client, db_session):
    owner_id, headers = register_and_login(client, email="owner@example.com")
    member_id, _ = register_and_login(client, email="member@example.com")
    household = add_household(db_session, owner_id)
    add_member(db_session, member_id, household.id)
    add_friendship(db_session, owner_id, member_id)

    client.delete(member_url(household.id, member_id), headers=headers)
    response = client.post(
        f"{HOUSEHOLDS_URL}/{household.id}/invitations",
        json={"friend_user_id": member_id},
        headers=headers,
    )

    assert response.status_code == 201


def test_member_cannot_remove_other_members(client, db_session):
    owner_id, _ = register_and_login(client, email="owner@example.com")
    member_id, member_headers = register_and_login(client, email="member@example.com")
    other_id, _ = register_and_login(client, email="other@example.com")
    household = add_household(db_session, owner_id)
    add_member(db_session, member_id, household.id)
    add_member(db_session, other_id, household.id)

    response = client.delete(member_url(household.id, other_id), headers=member_headers)

    assert response.status_code == 403
    assert response.json() == {"detail": "Insufficient permissions in this household"}
    assert is_member(db_session, other_id, household.id)


def test_member_cannot_remove_owner(client, db_session):
    owner_id, _ = register_and_login(client, email="owner@example.com")
    member_id, member_headers = register_and_login(client, email="member@example.com")
    household = add_household(db_session, owner_id)
    add_member(db_session, member_id, household.id)

    response = client.delete(member_url(household.id, owner_id), headers=member_headers)

    assert response.status_code == 403
    assert is_member(db_session, owner_id, household.id)


def test_owner_cannot_remove_themselves(client, db_session):
    owner_id, headers = register_and_login(client)
    household = add_household(db_session, owner_id)

    response = client.delete(member_url(household.id, owner_id), headers=headers)

    assert response.status_code == 409
    assert response.json() == {"detail": "The household owner cannot be removed"}
    assert is_member(db_session, owner_id, household.id)


def test_remove_user_who_is_not_a_member_returns_404(client, db_session):
    owner_id, headers = register_and_login(client, email="owner@example.com")
    stranger_id, _ = register_and_login(client, email="stranger@example.com")
    household = add_household(db_session, owner_id)
    add_household(db_session, stranger_id, name="Elsewhere")

    response = client.delete(member_url(household.id, stranger_id), headers=headers)

    assert response.status_code == 404
    assert response.json() == {"detail": "Member not found"}
    assert is_member(db_session, stranger_id, household.id) is False


def test_non_member_cannot_remove_members(client, db_session):
    owner_id, _ = register_and_login(client, email="owner@example.com")
    member_id, _ = register_and_login(client, email="member@example.com")
    _, outsider_headers = register_and_login(client, email="outsider@example.com")
    household = add_household(db_session, owner_id)
    add_member(db_session, member_id, household.id)

    response = client.delete(
        member_url(household.id, member_id), headers=outsider_headers
    )

    assert response.status_code == 404
    assert response.json() == {"detail": "Household not found"}
    assert is_member(db_session, member_id, household.id)


def test_remove_member_without_token_returns_401(client, db_session):
    owner_id, _ = register_and_login(client, email="owner@example.com")
    member_id, _ = register_and_login(client, email="member@example.com")
    household = add_household(db_session, owner_id)
    add_member(db_session, member_id, household.id)

    response = client.delete(member_url(household.id, member_id))

    assert response.status_code == 401
    assert is_member(db_session, member_id, household.id)


def test_remove_member_with_non_integer_user_id_returns_400(client, db_session):
    owner_id, headers = register_and_login(client)
    household = add_household(db_session, owner_id)

    response = client.delete(f"{members_url(household.id)}/abc", headers=headers)

    assert response.status_code == 400
    assert db_session.scalar(
        select(HouseholdMember.id).where(HouseholdMember.user_id == owner_id)
    )


# ---------- leave ----------

def leave(client, household_id, headers):
    return client.delete(f"{members_url(household_id)}/me", headers=headers)


def test_member_can_leave_household(client, db_session):
    owner_id, owner_headers = register_and_login(client, email="owner@example.com")
    member_id, member_headers = register_and_login(client, email="member@example.com")
    household = add_household(db_session, owner_id)
    own_household = add_household(db_session, member_id, name="Member Home")
    add_member(db_session, member_id, household.id)

    response = leave(client, household.id, member_headers)

    assert response.status_code == 204
    assert not is_member(db_session, member_id, household.id)
    assert is_member(db_session, owner_id, household.id)
    # Their other household is not touched.
    assert is_member(db_session, member_id, own_household.id)
    url = f"{HOUSEHOLDS_URL}/{household.id}"
    assert client.get(url, headers=member_headers).status_code == 404
    assert client.get(url, headers=owner_headers).status_code == 200


def test_owner_cannot_leave_household(client, db_session):
    owner_id, headers = register_and_login(client)
    household = add_household(db_session, owner_id)

    response = leave(client, household.id, headers)

    assert response.status_code == 409
    assert response.json() == {
        "detail": "The admin cannot leave the household. You can delete it instead."
    }
    assert is_member(db_session, owner_id, household.id)


def test_member_who_left_can_be_invited_and_join_again(client, db_session):
    owner_id, owner_headers = register_and_login(client, email="owner@example.com")
    member_id, member_headers = register_and_login(client, email="member@example.com")
    household = add_household(db_session, owner_id)
    add_member(db_session, member_id, household.id)
    add_friendship(db_session, owner_id, member_id)
    leave(client, household.id, member_headers)

    invitation = client.post(
        f"{HOUSEHOLDS_URL}/{household.id}/invitations",
        json={"friend_user_id": member_id},
        headers=owner_headers,
    ).json()
    client.post(f"/api/v1/invitations/{invitation['id']}/accept", headers=member_headers)

    assert is_member(db_session, member_id, household.id)


def test_leaving_twice_or_a_strangers_household_is_not_found(client, db_session):
    owner_id, _ = register_and_login(client, email="owner@example.com")
    member_id, member_headers = register_and_login(client, email="member@example.com")
    household = add_household(db_session, owner_id)
    add_member(db_session, member_id, household.id)
    leave(client, household.id, member_headers)

    assert leave(client, household.id, member_headers).status_code == 404
    assert leave(client, 999_999, member_headers).status_code == 404


def test_leave_requires_authentication(client, db_session):
    owner_id, _ = register_and_login(client)
    household = add_household(db_session, owner_id)

    assert leave(client, household.id, {}).status_code == 401
