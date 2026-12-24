"""Verify sliding-window rate limiting on POST /api/v1/auth/login.

Expects RATE_LIMIT_ENABLED=true on the target isolated perf-clone server.
Sends 18 rapid invalid login attempts (limit is 15 requests / 60s per IP) and
confirms requests 1..15 are not rate-limited while 16..18 return HTTP 429 with
a ``Retry-After`` header.
"""

from __future__ import annotations

import argparse
import sys

import requests


def main() -> int:
    parser = argparse.ArgumentParser(description="Verify login rate limiting.")
    parser.add_argument("--base-url", default="http://localhost:8088")
    parser.add_argument("--attempts", type=int, default=18)
    parser.add_argument("--limit", type=int, default=15)
    args = parser.parse_args()
    base_url = args.base_url.rstrip("/")

    if "beechef.app" in base_url:
        print("REFUSING to run rate-limit flood test against production!", file=sys.stderr)
        return 2

    session = requests.Session()
    statuses: list[tuple[int, int, str | None]] = []

    for i in range(1, args.attempts + 1):
        resp = session.post(
            f"{base_url}/api/v1/auth/login",
            # A new email each time: failed logins are also limited per account.
            json={"email": f"ratelimit_probe_{i}@beechef.test", "password": "wrong-password"},
            timeout=10,
        )
        retry_after = resp.headers.get("Retry-After")
        statuses.append((i, resp.status_code, retry_after))
        print(f"Attempt {i:02d}: HTTP {resp.status_code} (Retry-After={retry_after})")

    early_429 = [s for s in statuses[: args.limit] if s[1] == 429]
    late_non_429 = [s for s in statuses[args.limit :] if s[1] != 429]
    missing_retry = [s for s in statuses[args.limit :] if not s[2]]

    if early_429 or late_non_429 or missing_retry:
        print(
            f"FAIL: early_429={early_429}, late_non_429={late_non_429}, "
            f"missing_retry={missing_retry}",
            file=sys.stderr,
        )
        return 1

    print(
        f"PASS: First {args.limit} attempts returned non-429, attempts "
        f"{args.limit + 1}..{args.attempts} returned HTTP 429 with Retry-After."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
