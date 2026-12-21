"""Locust performance, load, stress, and spike test suite for BeeChef.

User classes:
- ``PublicBaselineUser``: 100% read-only smoke/baseline profile safe for
  ``https://beechef.app``.
- ``BeeChefMemberUser``: Authenticated weighted non-AI user flows with
  self-cleaning CRUD tasks for the isolated local prod-clone environment.

Optional shape selection via ``PERF_SHAPE`` env var:
  ``load`` | ``stress`` | ``spike``
When ``PERF_SHAPE`` is unset, standard Locust ``-u/-r/-t`` flags apply.
"""

from __future__ import annotations

import itertools
import json
import os
import random
import threading
from pathlib import Path

from locust import HttpUser, between, task

USERS_FILE = Path(
    os.getenv("PERF_USERS_FILE", str(Path(__file__).resolve().parent / "perf_users.json"))
)
SEARCH_TERMS = ("tomato", "onion", "milk", "rice", "egg", "garlic", "chicken", "oil")

_fixture_lock = threading.Lock()
_fixture_data: dict | None = None
_user_counter = itertools.count()

# Thread-safe per-household item lease sets so concurrent VUs sharing a
# household (e.g., 100-150 VUs with 50 seeded users) avoid false 409 conflicts.
_lease_lock = threading.Lock()
_leased_inventory_items: dict[int, set[int]] = {}
_leased_shopping_items: dict[int, set[int]] = {}


def _load_fixtures() -> dict:
    global _fixture_data
    with _fixture_lock:
        if _fixture_data is None:
            if not USERS_FILE.exists():
                raise FileNotFoundError(
                    f"Fixture file not found: {USERS_FILE}. "
                    "Run setup_users.py first."
                )
            _fixture_data = json.loads(USERS_FILE.read_text(encoding="utf-8"))
        return _fixture_data


def _acquire_item(lease_map: dict[int, set[int]], household_id: int, pool: list[int]) -> int | None:
    with _lease_lock:
        in_use = lease_map.setdefault(household_id, set())
        available = [item_id for item_id in pool if item_id not in in_use]
        if not available:
            return None
        chosen = random.choice(available)
        in_use.add(chosen)
        return chosen


def _release_item(lease_map: dict[int, set[int]], household_id: int, item_id: int) -> None:
    with _lease_lock:
        in_use = lease_map.get(household_id)
        if in_use is not None:
            in_use.discard(item_id)


class PublicBaselineUser(HttpUser):
    """Read-only baseline user safe for live https://beechef.app."""

    wait_time = between(1, 2)

    @task(3)
    def get_landing_page(self) -> None:
        self.client.get("/", name="GET / (PWA shell)")

    @task(3)
    def get_health(self) -> None:
        self.client.get("/health", name="GET /health")

    @task(3)
    def get_health_db(self) -> None:
        self.client.get("/health/db", name="GET /health/db")

    @task(4)
    def list_catalog_items(self) -> None:
        self.client.get("/api/v1/items?limit=50", name="GET /api/v1/items")

    @task(2)
    def search_catalog_items(self) -> None:
        term = random.choice(SEARCH_TERMS)
        self.client.get(
            f"/api/v1/items?search={term}&limit=20",
            name="GET /api/v1/items?search=...",
        )


class BeeChefMemberUser(HttpUser):
    """Weighted authenticated non-AI traffic mix for isolated local prod-clone."""

    wait_time = between(1, 3)

    def on_start(self) -> None:
        fixtures = _load_fixtures()
        users = fixtures["users"]
        idx = next(_user_counter) % len(users)
        user = users[idx]
        self.household_id: int = user["household_id"]
        self.crud_item_ids: list[int] = fixtures["crud_item_ids"]
        self.headers = {"Authorization": f"Bearer {user['token']}"}

    @task(10)
    def check_health_db(self) -> None:
        self.client.get("/health/db", name="GET /health/db")

    @task(10)
    def get_me(self) -> None:
        self.client.get(
            "/api/v1/auth/me", headers=self.headers, name="GET /api/v1/auth/me"
        )

    @task(10)
    def search_items(self) -> None:
        term = random.choice(SEARCH_TERMS)
        self.client.get(
            f"/api/v1/items?search={term}&limit=50",
            name="GET /api/v1/items?search=...",
        )

    @task(10)
    def list_inventory(self) -> None:
        self.client.get(
            f"/api/v1/inventory?household_id={self.household_id}",
            headers=self.headers,
            name="GET /api/v1/inventory",
        )

    @task(10)
    def list_global_feed(self) -> None:
        self.client.get(
            "/api/v1/posts?limit=20",
            headers=self.headers,
            name="GET /api/v1/posts",
        )

    @task(10)
    def list_households(self) -> None:
        self.client.get(
            "/api/v1/households",
            headers=self.headers,
            name="GET /api/v1/households",
        )

    @task(5)
    def get_shopping_list(self) -> None:
        self.client.get(
            f"/api/v1/shopping-list?household_id={self.household_id}",
            headers=self.headers,
            name="GET /api/v1/shopping-list",
        )

    @task(5)
    def get_preferences(self) -> None:
        self.client.get(
            "/api/v1/preferences",
            headers=self.headers,
            name="GET /api/v1/preferences",
        )

    @task(5)
    def list_recipes(self) -> None:
        self.client.get(
            "/api/recipes",
            headers=self.headers,
            name="GET /api/recipes",
        )

    @task(15)
    def inventory_crud_cycle(self) -> None:
        item_id = _acquire_item(
            _leased_inventory_items, self.household_id, self.crud_item_ids
        )
        if item_id is None:
            return

        entry_id = None
        try:
            with self.client.post(
                "/api/v1/inventory",
                headers=self.headers,
                json={
                    "household_id": self.household_id,
                    "item_id": item_id,
                    "is_available": True,
                    "quantity": 1.0,
                    "unit": "pcs",
                    "location": "Fridge",
                },
                name="POST /api/v1/inventory",
                catch_response=True,
            ) as resp:
                if resp.status_code == 201:
                    entry_id = resp.json().get("id")
                    resp.success()
                else:
                    resp.failure(f"POST inventory status={resp.status_code}")

            if entry_id is None:
                return

            self.client.patch(
                f"/api/v1/inventory/{entry_id}?household_id={self.household_id}",
                headers=self.headers,
                json={"quantity": 2.5},
                name="PATCH /api/v1/inventory/{id}",
            )
            self.client.delete(
                f"/api/v1/inventory/{entry_id}?household_id={self.household_id}",
                headers=self.headers,
                name="DELETE /api/v1/inventory/{id}",
            )
        finally:
            _release_item(_leased_inventory_items, self.household_id, item_id)

    @task(10)
    def shopping_list_crud_cycle(self) -> None:
        item_id = _acquire_item(
            _leased_shopping_items, self.household_id, self.crud_item_ids
        )
        if item_id is None:
            return

        entry_id = None
        try:
            with self.client.post(
                f"/api/v1/shopping-list/entries?household_id={self.household_id}",
                headers=self.headers,
                json={"item_id": item_id, "quantity": 1.0, "unit": "pcs"},
                name="POST /api/v1/shopping-list/entries",
                catch_response=True,
            ) as resp:
                if resp.status_code == 201:
                    entries = resp.json().get("entries", [])
                    for entry in entries:
                        if entry.get("item_id") == item_id:
                            entry_id = entry.get("id")
                            break
                    resp.success()
                else:
                    resp.failure(f"POST shopping entry status={resp.status_code}")

            if entry_id is not None:
                self.client.delete(
                    f"/api/v1/shopping-list/entries/{entry_id}?household_id={self.household_id}",
                    headers=self.headers,
                    name="DELETE /api/v1/shopping-list/entries/{id}",
                )
        finally:
            _release_item(_leased_shopping_items, self.household_id, item_id)


# Only expose a LoadTestShape subclass when PERF_SHAPE is explicitly selected,
# so regular CLI runs (-u / -r / -t) such as Smoke are never overridden.
_selected_shape = os.getenv("PERF_SHAPE", "").strip().lower()
if _selected_shape:
    from shapes import SHAPE_MAP

    if _selected_shape not in SHAPE_MAP:
        raise ValueError(
            f"Unknown PERF_SHAPE={_selected_shape!r}. Choose from: {', '.join(SHAPE_MAP)}"
        )
    ActiveLoadShape = SHAPE_MAP[_selected_shape]
