"""Tests for the UserPP model."""

import pytest
from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError

from app.models import User, UserPP

PNG_BYTES = b"\x89PNG\r\n\x1a\n" + b"\x00" * 16
JPEG_BYTES = b"\xff\xd8\xff\xe0" + b"\x00" * 16


@pytest.fixture
def user(db_session):
    u = User(
        email="ppuser@example.com",
        hashed_password="hash",
        name="Bee",
        surname="Chef",
        user_name="ppuser",
    )
    db_session.add(u)
    db_session.flush()
    return u


def count(db_session, model) -> int:
    return db_session.scalar(select(func.count()).select_from(model))


def assert_commit_fails(db_session):
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()


def test_user_pp_can_be_saved_and_read_back(db_session, user):
    pp = UserPP(user_id=user.id, photo_data=PNG_BYTES, mime_type="image/png")
    db_session.add(pp)
    db_session.commit()
    db_session.expire_all()

    saved = db_session.get(UserPP, pp.pp_id)
    assert saved is not None
    assert saved.pp_id == pp.pp_id
    assert saved.user_id == user.id
    assert saved.photo_data == PNG_BYTES
    assert saved.mime_type == "image/png"
    assert saved.user.id == user.id


def test_user_pp_requires_existing_user(db_session):
    db_session.add(UserPP(user_id=999_999, photo_data=PNG_BYTES, mime_type="image/png"))
    assert_commit_fails(db_session)


def test_user_can_have_only_one_pp(db_session, user):
    db_session.add(UserPP(user_id=user.id, photo_data=PNG_BYTES, mime_type="image/png"))
    db_session.commit()

    db_session.add(UserPP(user_id=user.id, photo_data=JPEG_BYTES, mime_type="image/jpeg"))
    assert_commit_fails(db_session)


def test_mime_type_must_be_jpeg_png_or_webp(db_session, user):
    db_session.add(UserPP(user_id=user.id, photo_data=b"GIF89a", mime_type="image/gif"))
    assert_commit_fails(db_session)


def test_deleting_user_cascades_to_user_pp(db_session, user):
    db_session.add(UserPP(user_id=user.id, photo_data=PNG_BYTES, mime_type="image/png"))
    db_session.commit()
    assert count(db_session, UserPP) == 1

    db_session.execute(delete(User).where(User.id == user.id))
    db_session.commit()
    assert count(db_session, UserPP) == 0
