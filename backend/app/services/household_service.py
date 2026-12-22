"""Service layer for household operations."""

from fastapi import HTTPException, status
from sqlalchemy import case, select
from sqlalchemy.orm import Session

from app.models.household import Household
from app.models.household_member import HouseholdMember, HouseholdRole
from app.models.user import User
from app.models.user_pp import UserPP
from app.schemas.household import (
    HouseholdCreate,
    HouseholdMemberRead,
    HouseholdRead,
    HouseholdUpdate,
)


def _to_read(household: Household, role: HouseholdRole) -> HouseholdRead:
    return HouseholdRead(
        id=household.id,
        name=household.name,
        created_at=household.created_at,
        role=role,
    )


def create_household(
    db: Session, user: User, payload: HouseholdCreate
) -> HouseholdRead:
    """Create a household and register its creator as owner in one transaction."""
    household = Household(name=payload.name)
    db.add(household)
    db.flush()

    db.add(
        HouseholdMember(
            user_id=user.id,
            household_id=household.id,
            role=HouseholdRole.OWNER,
        )
    )
    db.commit()
    db.refresh(household)
    return _to_read(household, HouseholdRole.OWNER)


def list_user_households(db: Session, user: User) -> list[HouseholdRead]:
    """Return every household the user belongs to, with the user's role."""
    rows = db.execute(
        select(Household, HouseholdMember.role)
        .join(HouseholdMember, HouseholdMember.household_id == Household.id)
        .where(HouseholdMember.user_id == user.id)
        .order_by(Household.id.asc())
    ).all()
    return [_to_read(household, role) for household, role in rows]


def get_membership_or_404(
    db: Session, user: User, household_id: int
) -> HouseholdMember:
    """Return the user's membership or 404, hiding whether the household exists."""
    membership = db.scalar(
        select(HouseholdMember).where(
            HouseholdMember.user_id == user.id,
            HouseholdMember.household_id == household_id,
        )
    )
    if membership is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Household not found")
    return membership


def get_household(db: Session, membership: HouseholdMember) -> HouseholdRead:
    """Return the household referenced by an already authorized membership."""
    household = db.get(Household, membership.household_id)
    return _to_read(household, membership.role)

def update_household(
    db: Session, membership: HouseholdMember, payload: HouseholdUpdate
) -> HouseholdRead:
    """Apply the provided fields to the household of an authorized owner."""
    household = db.get(Household, membership.household_id)
    updates = payload.model_dump(exclude_unset=True)

    if "name" in updates:
        household.name = updates["name"]

    role = membership.role
    db.commit()
    db.refresh(household)
    return _to_read(household, role)


def delete_household(db: Session, membership: HouseholdMember) -> None:
    """Delete the household; dependent rows are removed by database cascades."""
    household = db.get(Household, membership.household_id)
    db.delete(household)
    db.commit()


def list_members(db: Session, membership: HouseholdMember) -> list[HouseholdMemberRead]:
    """Return the members of an authorized household, owner first then by join order."""
    # Membership ids grow with every insert, so ordering by id is the join order.
    owner_first = case((HouseholdMember.role == HouseholdRole.OWNER, 0), else_=1)
    rows = db.execute(
        select(User, HouseholdMember.role)
        .join(HouseholdMember, HouseholdMember.user_id == User.id)
        .where(HouseholdMember.household_id == membership.household_id)
        .order_by(owner_first, HouseholdMember.id.asc())
    ).all()
    user_ids = [user.id for user, _ in rows]
    with_photo = (
        set(db.scalars(select(UserPP.user_id).where(UserPP.user_id.in_(user_ids))))
        if user_ids
        else set()
    )
    return [
        HouseholdMemberRead(
            user_id=user.id,
            user_name=user.user_name,
            name=user.name,
            surname=user.surname,
            role=role,
            has_photo=user.id in with_photo,
        )
        for user, role in rows
    ]


def leave_household(db: Session, membership: HouseholdMember) -> None:
    """End the current user's own membership; what they added to the house stays.

    The owner cannot leave, because a household must always keep its owner.
    """
    if membership.role == HouseholdRole.OWNER:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "The admin cannot leave the household. You can delete it instead.",
        )
    db.delete(membership)
    db.commit()


def remove_member(db: Session, membership: HouseholdMember, user_id: int) -> None:
    """Remove a user from the owner's household.

    The owner cannot remove themselves: a household must always keep its owner,
    and deleting the whole household is a separate, explicit operation.
    """
    if user_id == membership.user_id:
        raise HTTPException(
            status.HTTP_409_CONFLICT, "The household owner cannot be removed"
        )

    target = db.scalar(
        select(HouseholdMember).where(
            HouseholdMember.household_id == membership.household_id,
            HouseholdMember.user_id == user_id,
        )
    )
    if target is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Member not found")

    db.delete(target)
    db.commit()
