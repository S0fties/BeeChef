"""FastAPI router for household shopping lists."""

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.user import User
from app.schemas.shopping_list import (
    ShoppingListCompleteRequest,
    ShoppingListCompleteResponse,
    ShoppingListEntryCreate,
    ShoppingListEntryUpdate,
    ShoppingListRead,
    ShoppingTripRead,
)
from app.services import shopping_list_service

router = APIRouter(prefix="/api/v1/shopping-list", tags=["shopping-list"])


@router.get("", response_model=ShoppingListRead | None)
def get_shopping_list(
    household_id: int | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    resolved_household_id = shopping_list_service.resolve_household_id(
        db, current_user, household_id, allow_none=True
    )
    if resolved_household_id is None:
        return None
    return shopping_list_service.get_shopping_list(db, resolved_household_id)


@router.post("/generate", response_model=ShoppingListRead | None)
def generate_shopping_list(
    household_id: int | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    resolved_household_id = shopping_list_service.resolve_household_id(
        db, current_user, household_id
    )
    return shopping_list_service.generate_shopping_list(
        db, resolved_household_id
    )


@router.post(
    "/entries",
    response_model=ShoppingListRead,
    status_code=status.HTTP_201_CREATED,
)
def add_shopping_list_entry(
    payload: ShoppingListEntryCreate,
    household_id: int | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    resolved_household_id = shopping_list_service.resolve_household_id(
        db, current_user, household_id
    )
    return shopping_list_service.add_shopping_list_entry(
        db, resolved_household_id, payload
    )


@router.patch("/entries/{entry_id}", response_model=ShoppingListRead)
def update_shopping_list_entry(
    entry_id: int,
    payload: ShoppingListEntryUpdate,
    household_id: int | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    resolved_household_id = shopping_list_service.resolve_household_id(
        db, current_user, household_id
    )
    return shopping_list_service.update_shopping_list_entry(
        db, resolved_household_id, entry_id, payload
    )


@router.delete("/entries/{entry_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_shopping_list_entry(
    entry_id: int,
    household_id: int | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    resolved_household_id = shopping_list_service.resolve_household_id(
        db, current_user, household_id
    )
    shopping_list_service.remove_shopping_list_entry(
        db, resolved_household_id, entry_id
    )
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.delete("", status_code=status.HTTP_204_NO_CONTENT)
def clear_shopping_list(
    household_id: int | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    resolved_household_id = shopping_list_service.resolve_household_id(
        db, current_user, household_id
    )
    shopping_list_service.clear_shopping_list(db, resolved_household_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/complete", response_model=ShoppingListCompleteResponse)
def complete_shopping_list(
    payload: ShoppingListCompleteRequest,
    household_id: int | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    resolved_household_id = shopping_list_service.resolve_household_id(
        db, current_user, household_id
    )
    return shopping_list_service.complete_shopping_list(
        db, resolved_household_id, current_user, payload
    )


@router.get("/history", response_model=list[ShoppingTripRead])
def list_shopping_history(
    household_id: int | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    resolved_household_id = shopping_list_service.resolve_household_id(
        db, current_user, household_id, allow_none=True
    )
    if resolved_household_id is None:
        return []
    return shopping_list_service.list_shopping_history(
        db, resolved_household_id, limit=limit
    )


@router.post("/history/{trip_id}/readd", response_model=ShoppingListRead | None)
def readd_shopping_trip(
    trip_id: int,
    household_id: int | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    resolved_household_id = shopping_list_service.resolve_household_id(
        db, current_user, household_id
    )
    return shopping_list_service.readd_shopping_trip(
        db, resolved_household_id, trip_id
    )


@router.delete("/history/{trip_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_shopping_trip(
    trip_id: int,
    household_id: int | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    resolved_household_id = shopping_list_service.resolve_household_id(
        db, current_user, household_id
    )
    shopping_list_service.delete_shopping_trip(
        db, resolved_household_id, trip_id
    )
    return Response(status_code=status.HTTP_204_NO_CONTENT)
