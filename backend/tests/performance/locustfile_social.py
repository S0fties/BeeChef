"""Locust scenarios for the social feed and shared households.

Works next to locustfile.py (catalog, inventory, shopping list) and uses the
same perf stack and load shapes. Run setup_users.py and seed_social.py first,
then start Locust from the repository root:

    docker run --rm --network beechef-perf_default `
      -v "${PWD}/backend/tests/performance:/mnt/perf" -w /mnt/perf -e PERF_SHAPE=load `
      locustio/locust:2.46.0 -f locustfile_social.py --host http://web --headless

Locust runs inside the Docker network on purpose: under heavy load the port
forwarding of Docker Desktop fails before the app does. PERF_SHAPE is load,
stress, spike (shapes.py), breakpoint or soak (shapes_social.py).

Every virtual user signs in as one of the 50 test users and repeats what the
app does on the Social and My Houses pages. Publishing photos is left out,
because it waits for the AI moderation. Whatever a scenario creates it also
removes, so the data set stays the same size during a run.

The run fails (exit code 1) when a request type breaks the NFR-02 limits.
"""

from __future__ import annotations

import itertools
import json
import os
import random
import threading
from contextlib import contextmanager
from pathlib import Path

from locust import HttpUser, between, events, task
from shapes_social import MAX_ERROR_RATE, MAX_P95_MS

FIXTURE_FILE = Path(__file__).resolve().with_name("perf_social.json")

_users: list[dict] = []
_tokens: dict[int, str] = {}
_user_counter = itertools.count()
_lock = threading.Lock()
_busy_houses: set[int] = set()


@events.test_start.add_listener
def _load_fixture(environment, **_kwargs) -> None:
    if "beechef.app" in (environment.host or ""):
        raise SystemExit("These scenarios write data. Do not run them against production.")
    if not FIXTURE_FILE.exists():
        raise SystemExit(f"{FIXTURE_FILE.name} not found. Run seed_social.py first.")
    _users[:] = json.loads(FIXTURE_FILE.read_text(encoding="utf-8"))["users"]
    _tokens.update({user["user_id"]: user["token"] for user in _users})


@events.quitting.add_listener
def _check_nfr02(environment, **_kwargs) -> None:
    """Check every request type on its own, so a slow one cannot hide in the average."""
    broken = [
        f"{entry.name}: p95 {entry.get_response_time_percentile(0.95):.0f} ms, "
        f"errors {entry.fail_ratio:.2%}"
        for entry in environment.stats.entries.values()
        # NFR-02 is about non-AI actions; those names start with a bracket.
        if not entry.name.startswith("(")
        and (
            entry.get_response_time_percentile(0.95) > MAX_P95_MS
            or entry.fail_ratio > MAX_ERROR_RATE
        )
    ]
    passed = not broken and environment.stats.total.num_requests > 0
    print("NFR-02:", "PASS" if passed else "FAIL " + "; ".join(broken))
    environment.process_exit_code = 0 if passed else 1


@contextmanager
def _only_one(household_id: int):
    """Let one virtual user at a time change the invitations of a household.

    Above 50 virtual users the test users are shared; two of them inviting the
    same friend would get a correct 409, which is not a performance problem.
    """
    with _lock:
        free = household_id not in _busy_houses
        if free:
            _busy_houses.add(household_id)
    try:
        yield free
    finally:
        if free:
            with _lock:
                _busy_houses.discard(household_id)


class SignedInUser(HttpUser):
    abstract = True
    wait_time = between(1, 3)

    def on_start(self) -> None:
        user = _users[next(_user_counter) % len(_users)]
        self.user_id: int = user["user_id"]
        self.household_id: int = user["household_id"]
        self.invitee_id: int = user["invitee_user_id"]
        self.client.headers["Authorization"] = f"Bearer {user['token']}"

    def get_json(self, url: str, name: str):
        response = self.client.get(url, name=name)
        return response.json() if response.ok else None


class SocialFeedUser(SignedInUser):
    """Someone reading the feeds on their phone."""

    weight = 7

    def on_start(self) -> None:
        super().on_start()
        self.posts: list[dict] = []

    def open_feed(self, path: str, name: str, before_id: int | None = None) -> int | None:
        """Load one feed page with the photos of the first posts, like the app does."""
        url = path + (f"?before_id={before_id}" if before_id else "")
        with self.client.get(url, name=name, catch_response=True) as response:
            if not response.ok:
                return None
            page = response.json()
            if not page["items"]:
                # An empty feed is always fast and would make the result useless.
                response.failure("The feed is empty. Run seed_social.py first.")
                return None
        self.posts = page["items"]
        # Photos are only downloaded near the screen. Nothing is cached between
        # visits here, which is heavier than real use.
        for post in self.posts[:4]:
            if post["image_urls"]:
                self.client.get(
                    post["image_urls"][0], name="GET /api/v1/posts/{id}/images/{id}"
                )
        for author in {p["author"]["id"] for p in self.posts[:4] if p["author"]["has_photo"]}:
            self.client.get(f"/api/v1/user-pp/{author}", name="GET /api/v1/user-pp/{id}")
        return page["next_before_id"]

    @task(5)
    def browse_global_feed(self) -> None:
        next_id = self.open_feed("/api/v1/posts", "GET /api/v1/posts")
        for _ in range(random.choice((0, 1, 1, 2))):
            if next_id is None:
                return
            self.wait()
            next_id = self.open_feed("/api/v1/posts", "GET /api/v1/posts (next page)", next_id)

    @task(3)
    def browse_friends_feed(self) -> None:
        self.get_json("/api/v1/friends", "GET /api/v1/friends")
        self.get_json("/api/v1/friends/requests", "GET /api/v1/friends/requests")
        self.open_feed("/api/v1/posts/friends", "GET /api/v1/posts/friends")

    @task(4)
    def react_to_post(self) -> None:
        if not self.posts:
            return
        url = f"/api/v1/posts/{random.choice(self.posts)['id']}/reaction"
        name = "/api/v1/posts/{id}/reaction"
        self.client.put(url, json={"reaction": "like"}, name=f"PUT {name}")
        if random.random() < 0.3:
            self.client.delete(url, name=f"DELETE {name}")

    @task(2)
    def read_and_write_comments(self) -> None:
        if not self.posts:
            return
        url = f"/api/v1/posts/{random.choice(self.posts)['id']}/comments"
        name = "/api/v1/posts/{id}/comments"
        self.get_json(url, f"GET {name}")
        created = self.client.post(url, json={"body": "Looks great!"}, name=f"POST {name}")
        if created.ok:
            self.client.delete(f"{url}/{created.json()['id']}", name=f"DELETE {name}/{{id}}")

    @task(2)
    def open_profile(self) -> None:
        if not self.posts:
            return
        author_id = random.choice(self.posts)["author"]["id"]
        self.get_json(f"/api/v1/users/{author_id}", "GET /api/v1/users/{id}")
        self.get_json(f"/api/v1/users/{author_id}/posts", "GET /api/v1/users/{id}/posts")


class HouseholdUser(SignedInUser):
    """An admin looking after their house, and a friend joining and leaving it."""

    weight = 3

    @property
    def house_url(self) -> str:
        return f"/api/v1/households/{self.household_id}"

    @task(5)
    def open_my_houses(self) -> None:
        self.get_json("/api/v1/households", "GET /api/v1/households")
        self.get_json(self.house_url, "GET /api/v1/households/{id}")
        self.get_json(f"{self.house_url}/members", "GET /api/v1/households/{id}/members")
        self.get_json("/api/v1/invitations", "GET /api/v1/invitations")

    @task(2)
    def rename_house(self) -> None:
        self.client.patch(
            self.house_url,
            json={"name": f"Perf Home {random.randint(1, 999)}"},
            name="PATCH /api/v1/households/{id}",
        )

    def invite(self) -> int | None:
        response = self.client.post(
            f"{self.house_url}/invitations",
            json={"friend_user_id": self.invitee_id},
            name="POST /api/v1/households/{id}/invitations",
        )
        return response.json()["id"] if response.ok else None

    @task(2)
    def invite_and_cancel(self) -> None:
        with _only_one(self.household_id) as free:
            if not free:
                return
            url = f"{self.house_url}/invitations"
            name = "/api/v1/households/{id}/invitations"
            self.get_json(url, f"GET {name}")
            invitation_id = self.invite()
            if invitation_id:
                self.client.delete(f"{url}/{invitation_id}", name=f"DELETE {name}/{{id}}")

    @task(1)
    def friend_joins_and_leaves(self) -> None:
        with _only_one(self.household_id) as free:
            if not free:
                return
            invitation_id = self.invite()
            if not invitation_id:
                return
            as_friend = {"Authorization": f"Bearer {_tokens[self.invitee_id]}"}
            self.client.post(
                f"/api/v1/invitations/{invitation_id}/accept",
                headers=as_friend,
                name="POST /api/v1/invitations/{id}/accept",
            )
            self.client.delete(
                f"{self.house_url}/members/me",
                headers=as_friend,
                name="DELETE /api/v1/households/{id}/members/me",
            )


# Same switch as locustfile.py: without PERF_SHAPE the -u/-r/-t flags apply.
_selected_shape = os.getenv("PERF_SHAPE", "").strip().lower()
if _selected_shape:
    from shapes import SHAPE_MAP
    from shapes_social import SOCIAL_SHAPES

    _shapes = {**SHAPE_MAP, **SOCIAL_SHAPES}
    if _selected_shape not in _shapes:
        raise ValueError(
            f"Unknown PERF_SHAPE={_selected_shape!r}. Choose from: {', '.join(_shapes)}"
        )
    ActiveLoadShape = _shapes[_selected_shape]
