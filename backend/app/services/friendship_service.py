"""Service layer for friend search and friendship requests."""

from fastapi import HTTPException, status
from sqlalchemy import and_, case, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.friend_request import FriendRequest, FriendRequestStatus
from app.models.user import User
from app.schemas.friend import FriendRequestReceivedRead, FriendSearchResult
from app.schemas.user_profile import FriendStatus
from app.services import user_pp_service

_USER_NOT_FOUND_DETAIL = "User not found"
_REQUEST_NOT_FOUND_DETAIL = "Friend request not found"
_REQUEST_NOT_PENDING_DETAIL = "Friend request is no longer pending"
_PENDING_REQUEST_DETAIL = "A pending friend request already exists"
_ALREADY_FRIENDS_DETAIL = "You're already friends."


def _to_results(db: Session, users: list[User]) -> list[FriendSearchResult]:
    with_photo = user_pp_service.ids_with_photo(db, (user.id for user in users))
    return [
        FriendSearchResult(
            id=user.id,
            user_name=user.user_name,
            name=user.name,
            surname=user.surname,
            has_photo=user.id in with_photo,
        )
        for user in users
    ]


def search_users(
    db: Session,
    current_user: User,
    username: str,
    limit: int = 20,
    offset: int = 0,
) -> list[FriendSearchResult]:
    """Find users by a case-insensitive username substring, excluding yourself."""
    query = username.strip()
    if not query:
        return []
    users = list(
        db.scalars(
            select(User)
            .where(
                User.id != current_user.id,
                User.user_name.ilike(f"%{query}%"),
            )
            .order_by(User.user_name)
            .limit(limit)
            .offset(offset)
        ).all()
    )
    return _to_results(db, users)


def _between(first_user_id: int, second_user_id: int):
    """Requests between two users, whichever of them sent it."""
    return or_(
        and_(
            FriendRequest.requester_user_id == first_user_id,
            FriendRequest.recipient_user_id == second_user_id,
        ),
        and_(
            FriendRequest.requester_user_id == second_user_id,
            FriendRequest.recipient_user_id == first_user_id,
        ),
    )


def friend_ids(user_id: int):
    """Subquery of the user's accepted friends, whichever side sent the request.

    Removing a friend deletes the row, and pending or declined requests are
    filtered out, so only current friendships count (FR-47, FR-48).
    """
    return select(
        case(
            (FriendRequest.requester_user_id == user_id, FriendRequest.recipient_user_id),
            else_=FriendRequest.requester_user_id,
        )
    ).where(
        FriendRequest.status == FriendRequestStatus.ACCEPTED,
        or_(
            FriendRequest.requester_user_id == user_id,
            FriendRequest.recipient_user_id == user_id,
        ),
    )


def get_friend_status(
    db: Session, viewer: User, user_id: int
) -> tuple[FriendStatus, int | None]:
    """How the viewer and the user are connected, and the pending request's id."""
    if user_id == viewer.id:
        return FriendStatus.SELF, None
    request = db.scalars(
        select(FriendRequest).where(
            _between(viewer.id, user_id),
            FriendRequest.status.in_(
                [FriendRequestStatus.PENDING, FriendRequestStatus.ACCEPTED]
            ),
        )
    ).first()
    if request is None:
        return FriendStatus.NONE, None
    if request.status == FriendRequestStatus.ACCEPTED:
        return FriendStatus.FRIENDS, None
    if request.requester_user_id == viewer.id:
        return FriendStatus.REQUEST_SENT, request.id
    return FriendStatus.REQUEST_RECEIVED, request.id


def create_friend_request(
    db: Session, requester: User, friend_user_id: int
) -> FriendRequest:
    if friend_user_id == requester.id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Cannot add yourself")
    if db.get(User, friend_user_id) is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, _USER_NOT_FOUND_DETAIL)

    existing = db.scalars(
        select(FriendRequest).where(
            _between(requester.id, friend_user_id),
            FriendRequest.status.in_(
                [FriendRequestStatus.PENDING, FriendRequestStatus.ACCEPTED]
            ),
        )
    ).first()
    if existing is not None:
        detail = (
            _ALREADY_FRIENDS_DETAIL
            if existing.status == FriendRequestStatus.ACCEPTED
            else _PENDING_REQUEST_DETAIL
        )
        raise HTTPException(status.HTTP_409_CONFLICT, detail)

    request = FriendRequest(
        requester_user_id=requester.id,
        recipient_user_id=friend_user_id,
    )
    db.add(request)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, _PENDING_REQUEST_DETAIL)
    db.refresh(request)
    return request


def list_received_requests(
    db: Session, recipient: User
) -> list[FriendRequestReceivedRead]:
    rows = db.execute(
        select(FriendRequest, User)
        .join(User, User.id == FriendRequest.requester_user_id)
        .where(
            FriendRequest.recipient_user_id == recipient.id,
            FriendRequest.status == FriendRequestStatus.PENDING,
        )
        .order_by(FriendRequest.created_at.desc(), FriendRequest.id.desc())
    ).all()
    with_photo = user_pp_service.ids_with_photo(db, (user.id for _, user in rows))
    return [
        FriendRequestReceivedRead(
            id=request.id,
            user_id=sender.id,
            user_name=sender.user_name,
            name=sender.name,
            surname=sender.surname,
            has_photo=sender.id in with_photo,
            status=request.status,
            created_at=request.created_at,
        )
        for request, sender in rows
    ]


def list_sent_requests(
    db: Session, requester: User
) -> list[FriendRequestReceivedRead]:
    rows = db.execute(
        select(FriendRequest, User)
        .join(User, User.id == FriendRequest.recipient_user_id)
        .where(
            FriendRequest.requester_user_id == requester.id,
            FriendRequest.status == FriendRequestStatus.PENDING,
        )
        .order_by(FriendRequest.created_at.desc(), FriendRequest.id.desc())
    ).all()
    with_photo = user_pp_service.ids_with_photo(db, (user.id for _, user in rows))
    return [
        FriendRequestReceivedRead(
            id=request.id,
            user_id=recipient.id,
            user_name=recipient.user_name,
            name=recipient.name,
            surname=recipient.surname,
            has_photo=recipient.id in with_photo,
            status=request.status,
            created_at=request.created_at,
        )
        for request, recipient in rows
    ]


def list_friends(db: Session, user: User) -> list[FriendSearchResult]:
    friends = list(
        db.scalars(
            select(User)
            .join(
                FriendRequest,
                or_(
                    and_(
                        FriendRequest.requester_user_id == user.id,
                        FriendRequest.recipient_user_id == User.id,
                    ),
                    and_(
                        FriendRequest.recipient_user_id == user.id,
                        FriendRequest.requester_user_id == User.id,
                    ),
                ),
            )
            .where(FriendRequest.status == FriendRequestStatus.ACCEPTED)
            .order_by(User.user_name)
        ).all()
    )
    return _to_results(db, friends)


def remove_friend(db: Session, user: User, friend_user_id: int) -> None:
    friendship = db.scalar(
        select(FriendRequest).where(
            FriendRequest.status == FriendRequestStatus.ACCEPTED,
            _between(user.id, friend_user_id),
        )
    )
    if friendship is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Friendship not found")

    db.delete(friendship)
    db.commit()


def _get_recipient_request(
    db: Session, recipient: User, request_id: int
) -> FriendRequest:
    request = db.scalar(
        select(FriendRequest).where(
            FriendRequest.id == request_id,
            FriendRequest.recipient_user_id == recipient.id,
        )
    )
    if request is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, _REQUEST_NOT_FOUND_DETAIL)
    if request.status != FriendRequestStatus.PENDING:
        raise HTTPException(status.HTTP_409_CONFLICT, _REQUEST_NOT_PENDING_DETAIL)
    return request


def accept_friend_request(
    db: Session, recipient: User, request_id: int
) -> FriendRequest:
    request = _get_recipient_request(db, recipient, request_id)
    request.status = FriendRequestStatus.ACCEPTED
    db.commit()
    db.refresh(request)
    return request


def decline_friend_request(db: Session, recipient: User, request_id: int) -> None:
    request = _get_recipient_request(db, recipient, request_id)
    request.status = FriendRequestStatus.DECLINED
    db.commit()


def cancel_friend_request(db: Session, requester: User, request_id: int) -> None:
    request = db.scalar(
        select(FriendRequest).where(
            FriendRequest.id == request_id,
            FriendRequest.requester_user_id == requester.id,
        )
    )
    if request is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, _REQUEST_NOT_FOUND_DETAIL)
    if request.status != FriendRequestStatus.PENDING:
        raise HTTPException(status.HTTP_409_CONFLICT, _REQUEST_NOT_PENDING_DETAIL)

    db.delete(request)
    db.commit()
