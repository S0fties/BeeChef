"""Unit tests for password hashing and JWT handling in app.core.security (NFR-01).

They need no database: every function here works on plain values.
"""

from datetime import datetime, timedelta, timezone

import jwt
import pytest

from app.core.config import settings
from app.core.security import (
    create_access_token,
    decode_access_token,
    hash_password,
    verify_password,
)


# ---------- passwords ----------

def test_hash_password_does_not_store_the_plain_password():
    hashed = hash_password("correct-horse")

    assert hashed != "correct-horse"
    assert "correct-horse" not in hashed


def test_hash_password_salts_every_hash():
    assert hash_password("correct-horse") != hash_password("correct-horse")


def test_verify_password_accepts_the_right_password():
    assert verify_password("correct-horse", hash_password("correct-horse")) is True


def test_verify_password_rejects_a_wrong_password():
    assert verify_password("wrong-horse", hash_password("correct-horse")) is False


def test_verify_password_is_case_sensitive():
    assert verify_password("Correct-Horse", hash_password("correct-horse")) is False


def test_verify_password_returns_false_for_a_malformed_hash():
    assert verify_password("correct-horse", "not-a-bcrypt-hash") is False


# ---------- access tokens ----------

def test_access_token_round_trips_the_subject():
    payload = decode_access_token(create_access_token("42"))

    assert payload["sub"] == "42"
    assert payload["type"] == "access"


def test_access_token_expires_after_the_configured_minutes():
    before = datetime.now(timezone.utc)
    payload = decode_access_token(create_access_token("42"))

    expires_at = datetime.fromtimestamp(payload["exp"], tz=timezone.utc)
    expected = before + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    assert abs((expires_at - expected).total_seconds()) < 5


def _token(**overrides):
    now = datetime.now(timezone.utc)
    payload = {"sub": "42", "iat": now, "exp": now + timedelta(minutes=5), "type": "access"}
    payload.update(overrides)
    payload = {key: value for key, value in payload.items() if value is not None}
    return jwt.encode(payload, settings.SECRET_KEY, algorithm=settings.ALGORITHM)


def test_decode_rejects_an_expired_token():
    expired = _token(exp=datetime.now(timezone.utc) - timedelta(seconds=1))

    with pytest.raises(jwt.ExpiredSignatureError):
        decode_access_token(expired)


def test_decode_rejects_a_token_signed_with_another_key():
    forged = jwt.encode(
        {"sub": "42", "exp": datetime.now(timezone.utc) + timedelta(minutes=5), "type": "access"},
        "some-other-secret-key-that-is-long-enough",
        algorithm=settings.ALGORITHM,
    )

    with pytest.raises(jwt.InvalidSignatureError):
        decode_access_token(forged)


def test_decode_rejects_a_token_of_another_type():
    with pytest.raises(jwt.InvalidTokenError):
        decode_access_token(_token(type="refresh"))


def test_decode_rejects_a_token_without_a_subject():
    with pytest.raises(jwt.InvalidTokenError):
        decode_access_token(_token(sub=None))


def test_decode_rejects_a_token_without_an_expiry():
    with pytest.raises(jwt.InvalidTokenError):
        decode_access_token(_token(exp=None))


def test_decode_rejects_an_unsigned_token():
    unsigned = jwt.encode(
        {"sub": "42", "exp": datetime.now(timezone.utc) + timedelta(minutes=5), "type": "access"},
        key=None,
        algorithm="none",
    )

    with pytest.raises(jwt.InvalidTokenError):
        decode_access_token(unsigned)


def test_decode_rejects_garbage():
    with pytest.raises(jwt.InvalidTokenError):
        decode_access_token("not.a.token")
