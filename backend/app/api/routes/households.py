"""FastAPI router for households (/api/v1/households)."""

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.api.friend_deps import get_friend_service
from app.api.household_deps import get_household_membership, require_owner
from app.db.session import get_db
from app.models.household_member import HouseholdMember
from app.models.user import User
from app.schemas.household import (
    HouseholdCreate,
    HouseholdMemberRead,
    HouseholdRead,
    HouseholdUpdate,
)
from app.schemas.invitation import InvitationCreate, InvitationRead, SentInvitationRead
from app.services import household_service, invitation_service
from app.services.friend_service import FriendService

router = APIRouter(prefix="/api/v1/households", tags=["households"])


@router.post("", response_model=HouseholdRead, status_code=status.HTTP_201_CREATED)
def create_household(
    payload: HouseholdCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return household_service.create_household(db, current_user, payload)


@router.get("", response_model=list[HouseholdRead])
def list_households(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return household_service.list_user_households(db, current_user)


@router.get("/{household_id}", response_model=HouseholdRead)
def get_household(
    membership: HouseholdMember = Depends(get_household_membership),
    db: Session = Depends(get_db),
):
    return household_service.get_household(db, membership)


@router.patch("/{household_id}", response_model=HouseholdRead)
def update_household(
    payload: HouseholdUpdate,
    membership: HouseholdMember = Depends(require_owner),
    db: Session = Depends(get_db),
):
    return household_service.update_household(db, membership, payload)


@router.delete("/{household_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_household(
    membership: HouseholdMember = Depends(require_owner),
    db: Session = Depends(get_db),
):
    household_service.delete_household(db, membership)


@router.get("/{household_id}/members", response_model=list[HouseholdMemberRead])
def list_household_members(
    membership: HouseholdMember = Depends(get_household_membership),
    db: Session = Depends(get_db),
):
    return household_service.list_members(db, membership)


# Declared before /members/{user_id}, which would otherwise read "me" as an id.
@router.delete(
    "/{household_id}/members/me",
    status_code=status.HTTP_204_NO_CONTENT,
)
def leave_household(
    membership: HouseholdMember = Depends(get_household_membership),
    db: Session = Depends(get_db),
):
    """Leave a household you are a member of. The owner cannot leave."""
    household_service.leave_household(db, membership)


@router.delete(
    "/{household_id}/members/{user_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def remove_household_member(
    user_id: int,
    membership: HouseholdMember = Depends(require_owner),
    db: Session = Depends(get_db),
):
    household_service.remove_member(db, membership, user_id)


@router.post(
    "/{household_id}/invitations",
    response_model=InvitationRead,
    status_code=status.HTTP_201_CREATED,
)
def create_invitation(
    payload: InvitationCreate,
    membership: HouseholdMember = Depends(require_owner),
    db: Session = Depends(get_db),
    friends: FriendService = Depends(get_friend_service),
):
    return invitation_service.create_invitation(db, membership, payload, friends)


@router.get("/{household_id}/invitations", response_model=list[SentInvitationRead])
def list_sent_invitations(
    membership: HouseholdMember = Depends(require_owner),
    db: Session = Depends(get_db),
):
    """Open invitations of the household (owner only)."""
    return invitation_service.list_sent_invitations(db, membership)


@router.delete(
    "/{household_id}/invitations/{invitation_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def cancel_invitation(
    invitation_id: int,
    membership: HouseholdMember = Depends(require_owner),
    db: Session = Depends(get_db),
):
    """Take back an invitation that has not been answered yet (owner only)."""
    invitation_service.cancel_invitation(db, membership, invitation_id)
