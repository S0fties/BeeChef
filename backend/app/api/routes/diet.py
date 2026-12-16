from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db  # Adjust import to match your deps module
from app.models.user import User
from app.schemas.diet import DietCreate, DietResponse
from app.services import diet_service

router = APIRouter(prefix="/api/v1/diet", tags=["Diet"])


@router.get("", response_model=list[DietResponse])
def get_diet(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return diet_service.get_diets_by_user(db=db, user_id=current_user.id)


@router.post("", response_model=DietResponse, status_code=status.HTTP_201_CREATED)
def add_diet(
    payload: DietCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return diet_service.add_diet(db=db, user_id=current_user.id, payload=payload)


@router.delete("/{diet_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_diet(
    diet_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    diet_service.delete_diet(db=db, user_id=current_user.id, diet_id=diet_id)