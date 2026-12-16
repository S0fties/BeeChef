from fastapi import HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.diet import UserDiet
from app.schemas.diet import DietCreate


def get_diets_by_user(db: Session, user_id: int) -> list[UserDiet]:
    return (
        db.query(UserDiet)
        .filter(UserDiet.user_id == user_id)
        .order_by(UserDiet.id.asc())
        .all()
    )


def add_diet(db: Session, user_id: int, payload: DietCreate) -> UserDiet:
    existing = (
        db.query(UserDiet)
        .filter(
            UserDiet.user_id == user_id,
            UserDiet.diet_type == int(payload.diet_type),
        )
        .first()
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This diet type is already added for the user.",
        )

    db_diet = UserDiet(
        user_id=user_id,
        diet_type=int(payload.diet_type),
    )
    db.add(db_diet)
    try:
        db.commit()
        db.refresh(db_diet)
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This diet type is already added for the user.",
        )
    return db_diet


def delete_diet(db: Session, user_id: int, diet_id: int) -> None:
    db_diet = (
        db.query(UserDiet)
        .filter(UserDiet.id == diet_id, UserDiet.user_id == user_id)
        .first()
    )
    if not db_diet:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Diet record not found.",
        )

    db.delete(db_diet)
    db.commit()