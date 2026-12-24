"""In-memory sliding-window rate limiter for sensitive API endpoints."""

from collections import deque
import hashlib
import ipaddress
import math
import threading
import time
from typing import Callable

from fastapi import Depends, HTTPException, Request, status

from app.api.deps import get_current_user
from app.core.config import settings
from app.models.user import User

MAX_TRACKED_KEYS = 10_000

# Failed logins allowed per account, no matter how many IP addresses they come from.
LOGIN_FAILURE_MAX_ATTEMPTS = 10
LOGIN_FAILURE_WINDOW_SECONDS = 15 * 60


class SlidingWindowRateLimiter:
    """Thread-safe in-memory sliding-window rate limiter with bounded memory."""

    def __init__(self, max_keys: int = MAX_TRACKED_KEYS) -> None:
        self._max_keys = max_keys
        self._lock = threading.Lock()
        self._buckets: dict[tuple[str, str], deque[float]] = {}

    def check(self, bucket: str, client_id: str, max_requests: int, window_seconds: int) -> None:
        now = time.monotonic()
        cutoff = now - window_seconds
        key = (bucket, client_id)

        with self._lock:
            timestamps = self._buckets.get(key)
            if timestamps is None:
                if len(self._buckets) >= self._max_keys:
                    self._evict_stale(now, window_seconds)
                timestamps = deque()
                self._buckets[key] = timestamps

            while timestamps and timestamps[0] <= cutoff:
                timestamps.popleft()

            if len(timestamps) >= max_requests:
                retry_after = max(1, math.ceil(window_seconds - (now - timestamps[0])))
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Too many requests. Please try again later.",
                    headers={"Retry-After": str(retry_after)},
                )

            timestamps.append(now)

    def _evict_stale(self, now: float, window_seconds: int) -> None:
        cutoff = now - window_seconds
        stale_keys = [
            key for key, ts in self._buckets.items() if not ts or ts[-1] <= cutoff
        ]
        for key in stale_keys:
            self._buckets.pop(key, None)
        # If still at capacity (e.g., distributed flood), drop oldest inserted keys.
        while len(self._buckets) >= self._max_keys:
            oldest_key = next(iter(self._buckets))
            self._buckets.pop(oldest_key, None)

    def forget(self, bucket: str, client_id: str) -> None:
        """Drop the counter of one client."""
        with self._lock:
            self._buckets.pop((bucket, client_id), None)

    def reset(self) -> None:
        with self._lock:
            self._buckets.clear()


rate_limiter = SlidingWindowRateLimiter()
# Kept apart so a flood of IP addresses cannot push the account counters out.
login_failure_limiter = SlidingWindowRateLimiter()


def get_client_ip(request: Request) -> str:
    """Return the address to rate limit by.

    Headers such as CF-Connecting-IP are not read here, because anyone who reaches
    the server directly can fake them. Caddy checks them and passes the verified
    address on in X-Forwarded-For, which uvicorn turns into ``request.client``.
    """
    host = request.client.host if request.client else ""
    try:
        address = ipaddress.ip_address(host)
    except ValueError:
        return host or "unknown"
    if address.version == 6:
        if address.ipv4_mapped:
            return str(address.ipv4_mapped)
        # One IPv6 customer usually owns a whole /64, so count it as one client.
        return str(ipaddress.ip_network((address, 64), strict=False))
    return str(address)


def rate_limit(
    bucket: str,
    max_requests: int,
    window_seconds: int,
) -> Callable[[Request], None]:
    """FastAPI dependency enforcing a per-IP sliding-window rate limit."""

    def _dependency(request: Request) -> None:
        if not settings.RATE_LIMIT_ENABLED:
            return
        client_ip = get_client_ip(request)
        rate_limiter.check(bucket, f"ip:{client_ip}", max_requests, window_seconds)

    return _dependency


def user_rate_limit(
    bucket: str,
    max_requests: int,
    window_seconds: int,
) -> Callable[[User], None]:
    """FastAPI dependency enforcing a per-authenticated-user sliding-window rate limit."""

    def _dependency(current_user: User = Depends(get_current_user)) -> None:
        if not settings.RATE_LIMIT_ENABLED:
            return
        rate_limiter.check(bucket, f"user:{current_user.id}", max_requests, window_seconds)

    return _dependency


def _account_key(email: str) -> str:
    # Hashed so that a huge "email" cannot fill the memory.
    return hashlib.sha256(email.encode("utf-8", "surrogatepass")).hexdigest()


def count_login_attempt(email: str) -> None:
    """Count a login attempt for this account; raise 429 after too many failures.

    Counted before the password check, so parallel guesses cannot slip through.
    Unknown emails count too, otherwise a 429 would reveal which accounts exist.
    """
    if not settings.RATE_LIMIT_ENABLED:
        return
    login_failure_limiter.check(
        "login_failures",
        _account_key(email),
        LOGIN_FAILURE_MAX_ATTEMPTS,
        LOGIN_FAILURE_WINDOW_SECONDS,
    )


def clear_login_attempts(email: str) -> None:
    """Start over after a successful login."""
    login_failure_limiter.forget("login_failures", _account_key(email))


def reset_rate_limiter() -> None:
    """Clear all rate-limit counters (used between pytest runs)."""
    rate_limiter.reset()
    login_failure_limiter.reset()
