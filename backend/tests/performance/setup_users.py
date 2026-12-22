"""Idempotent user & household fixture builder for BeeChef Locust load tests.

Creates ``count`` authenticated users, one household per user, seeds 5 baseline
inventory items per household, and writes a disjoint ``crud_item_ids`` pool to
``perf_users.json`` so self-cleaning CRUD tasks never hit 409 conflicts against
the seeded items.

Usage:
    python setup_users.py --base-url http://localhost:8088 --count 50
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import requests

DEFAULT_PASSWORD = "PerfTestPass123!"
SEED_ITEMS_PER_HOUSEHOLD = 5


def ensure_db_ready(session: requests.Session, base_url: str) -> None:
    resp = session.get(f"{base_url}/health/db", timeout=10)
    if resp.status_code != 200:
        raise RuntimeError(
            f"Target {base_url}/health/db returned {resp.status_code}: {resp.text}"
        )


def fetch_ingredient_ids(session: requests.Session, base_url: str) -> list[int]:
    resp = session.get(
        f"{base_url}/api/v1/items",
        params={"item_type": "ingredient", "limit": 200},
        timeout=15,
    )
    resp.raise_for_status()
    items = resp.json()
    ids = [item["id"] for item in items]
    if len(ids) < 20:
        raise RuntimeError(
            f"Expected at least 20 seeded INGREDIENT items, got {len(ids)}."
        )
    return ids


def register_and_login(
    session: requests.Session, base_url: str, idx: int
) -> tuple[str, str]:
    email = f"perf_user_{idx}@beechef-perf.com"
    username = f"perf_user_{idx}"

    reg_resp = session.post(
        f"{base_url}/api/v1/auth/register",
        json={
            "email": email,
            "password": DEFAULT_PASSWORD,
            "name": "Perf",
            "surname": f"User{idx}",
            "user_name": username,
        },
        timeout=15,
    )
    if reg_resp.status_code == 400 and "already" in reg_resp.text.lower():
        pass
    elif reg_resp.status_code != 201:
        raise RuntimeError(
            f"Register failed for {email}: {reg_resp.status_code} {reg_resp.text}"
        )

    login_resp = session.post(
        f"{base_url}/api/v1/auth/login",
        json={"email": email, "password": DEFAULT_PASSWORD},
        timeout=15,
    )
    if login_resp.status_code != 200:
        raise RuntimeError(
            f"Login failed for {email}: {login_resp.status_code} {login_resp.text}"
        )
    return email, login_resp.json()["access_token"]


def ensure_household(
    session: requests.Session, base_url: str, token: str, idx: int
) -> int:
    headers = {"Authorization": f"Bearer {token}"}
    list_resp = session.get(
        f"{base_url}/api/v1/households", headers=headers, timeout=15
    )
    list_resp.raise_for_status()
    households = list_resp.json()
    if households:
        return households[0]["id"]

    create_resp = session.post(
        f"{base_url}/api/v1/households",
        headers=headers,
        json={"name": f"Perf Home {idx}"},
        timeout=15,
    )
    create_resp.raise_for_status()
    return create_resp.json()["id"]


def seed_inventory(
    session: requests.Session,
    base_url: str,
    token: str,
    household_id: int,
    seed_item_ids: list[int],
) -> None:
    headers = {"Authorization": f"Bearer {token}"}
    for item_id in seed_item_ids:
        resp = session.post(
            f"{base_url}/api/v1/inventory",
            headers=headers,
            json={
                "household_id": household_id,
                "item_id": item_id,
                "is_available": True,
                "quantity": 2.0,
                "unit": "pcs",
                "location": "Pantry",
            },
            timeout=15,
        )
        if resp.status_code not in (201, 409):
            raise RuntimeError(
                f"Seeding item {item_id} failed for household {household_id}: "
                f"{resp.status_code} {resp.text}"
            )


def main() -> int:
    parser = argparse.ArgumentParser(description="Seed perf users for Locust tests.")
    parser.add_argument("--base-url", default="http://localhost:8088")
    parser.add_argument("--count", type=int, default=50)
    parser.add_argument(
        "--output",
        type=Path,
        default=Path(__file__).resolve().parent / "perf_users.json",
    )
    args = parser.parse_args()
    base_url = args.base_url.rstrip("/")

    if "beechef.app" in base_url:
        print(
            "REFUSING to seed performance test users against production beechef.app!",
            file=sys.stderr,
        )
        return 2

    session = requests.Session()
    ensure_db_ready(session, base_url)
    all_ingredient_ids = fetch_ingredient_ids(session, base_url)
    seed_item_ids = all_ingredient_ids[:SEED_ITEMS_PER_HOUSEHOLD]
    crud_item_ids = all_ingredient_ids[SEED_ITEMS_PER_HOUSEHOLD:]

    users = []
    for idx in range(1, args.count + 1):
        email, token = register_and_login(session, base_url, idx)
        household_id = ensure_household(session, base_url, token, idx)
        seed_inventory(session, base_url, token, household_id, seed_item_ids)
        users.append(
            {
                "email": email,
                "token": token,
                "household_id": household_id,
            }
        )
        if idx % 10 == 0 or idx == args.count:
            print(f"Prepared {idx}/{args.count} performance test users...")

    payload = {
        "base_url": base_url,
        "seed_item_ids": seed_item_ids,
        "crud_item_ids": crud_item_ids,
        "users": users,
    }
    args.output.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    print(
        f"Saved {len(users)} users and {len(crud_item_ids)} CRUD item IDs to {args.output}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
