from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.rate_limit import (
    clear_login_attempts,
    count_login_attempt,
    rate_limit,
    user_rate_limit,
)
from app.core.security import (
    DUMMY_HASH,
    create_access_token,
    hash_password,
    verify_password,
)
from app.db.session import get_db
from app.models.user import User
from app.schemas.user import Token, UserCreate, UserLogin, UserRead, PasswordChange, UsernameChange

router = APIRouter(prefix="/api/v1/auth", tags=["auth"])


@router.post(
    "/register",
    response_model=UserRead,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(rate_limit("auth_register", max_requests=20, window_seconds=300))],
)
def register(payload: UserCreate, db: Session = Depends(get_db)):
    email = payload.email.lower()
    user_name = payload.user_name

    if db.scalar(select(User).where(User.email == email)):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Email already registered")
    if db.scalar(select(User).where(User.user_name == user_name)):
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Username already taken")

    user = User(
        email=email,
        hashed_password=hash_password(payload.password),
        name=payload.name,
        surname=payload.surname,
        user_name=payload.user_name,
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError:  # concurrent request won the race on the unique index
        db.rollback()
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Username already registered")
    db.refresh(user)
    return user


@router.post(
    "/login",
    response_model=Token,
    dependencies=[Depends(rate_limit("auth_login", max_requests=15, window_seconds=60))],
)
def login(payload: UserLogin, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    count_login_attempt(email)
    user = db.scalar(select(User).where(User.email == email))

    # Always run a bcrypt check so response time doesn't reveal whether the email exists
    password_ok = verify_password(
        payload.password, user.hashed_password if user else DUMMY_HASH
    )
    if not user or not password_ok:
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED,
            "Incorrect email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )

    clear_login_attempts(email)
    return Token(access_token=create_access_token(str(user.id)))


@router.post(
    "/change-password",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(user_rate_limit("auth_change_password", max_requests=10, window_seconds=300))],
)
def change_password(payload: PasswordChange, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not verify_password(payload.current_password, current_user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect",
        )

    current_user.hashed_password = hash_password(payload.new_password)
    db.add(current_user)
    db.commit()

    return None

@router.post(
    "/change-username",
    response_model=UserRead,
    dependencies=[Depends(user_rate_limit("auth_change_username", max_requests=10, window_seconds=300))],
)
def change_username(
    payload: UsernameChange,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    new_user_name = payload.new_user_name.strip()

    if new_user_name == current_user.user_name:
        return current_user

    if db.scalar(select(User).where(User.user_name == new_user_name)):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Username already taken",
        )

    current_user.user_name = new_user_name
    db.add(current_user)
    try:
        db.commit()
    except IntegrityError:  # concurrent request won the race on the unique index
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Username already taken",
        )
    db.refresh(current_user)
    return current_user

@router.get("/me", response_model=UserRead)
def me(current_user: User = Depends(get_current_user)):
    return current_user