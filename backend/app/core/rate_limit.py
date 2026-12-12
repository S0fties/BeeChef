"""In-memory sliding-window rate limiter for sensitive API endpoints."""

from collections import deque
import math
import threading
import time
from typing import Callable

from fastapi import Depends, HTTPException, Request, status

from app.api.deps import get_current_user
from app.core.config import settings
from app.models.user import User

MAX_TRACKED_KEYS = 10_000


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

    def reset(self) -> None:
        with self._lock:
            self._buckets.clear()


rate_limiter = SlidingWindowRateLimiter()


def get_client_ip(request: Request) -> str:
    """Extract the real client IP behind Cloudflare / Caddy reverse proxies."""
    cf_ip = request.headers.get("cf-connecting-ip")
    if cf_ip:
        return cf_ip.strip()
    forwarded_for = request.headers.get("x-forwarded-for")
    if forwarded_for:
        first = forwarded_for.split(",")[0].strip()
        if first:
            return first
    if request.client and request.client.host:
        return request.client.host
    return "unknown"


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


def reset_rate_limiter() -> None:
    """Clear all rate-limit counters (used between pytest runs)."""
    rate_limiter.reset()
