"""Tests for the cap on requests that run at the same time."""

import asyncio

import anyio.to_thread
import pytest

from app.core.request_limit import MAX_PARALLEL_REQUESTS, RequestLimitMiddleware
from app.main import app


class SlowApp:
    """ASGI app that keeps every request open until it is released."""

    def __init__(self):
        self.running = 0
        self.most_running = 0
        self.finished = 0
        self.release = asyncio.Event()

    async def __call__(self, scope, receive, send):
        self.running += 1
        self.most_running = max(self.most_running, self.running)
        try:
            await self.release.wait()
            if scope.get("path") == "/broken":
                raise RuntimeError("boom")
            self.finished += 1
        finally:
            self.running -= 1


def request(app_, path="/api/v1/posts", kind="http"):
    return asyncio.create_task(app_({"type": kind, "path": path}, None, None))


async def let_tasks_run():
    for _ in range(5):
        await asyncio.sleep(0)


def test_extra_requests_wait_and_are_answered_later():
    async def scenario():
        slow = SlowApp()
        limited = RequestLimitMiddleware(slow, limit=3)
        tasks = [request(limited) for _ in range(10)]
        await let_tasks_run()
        assert slow.running == 3

        slow.release.set()
        await asyncio.gather(*tasks)
        assert slow.finished == 10
        assert slow.most_running == 3

    asyncio.run(scenario())


def test_a_failing_request_gives_its_place_back():
    async def scenario():
        slow = SlowApp()
        slow.release.set()
        limited = RequestLimitMiddleware(slow, limit=1)
        for _ in range(3):
            with pytest.raises(RuntimeError):
                await request(limited, "/broken")
        await asyncio.wait_for(request(limited), timeout=1)
        assert slow.finished == 1

    asyncio.run(scenario())


@pytest.mark.parametrize(("path", "kind"), [("/health", "http"), ("", "lifespan")])
def test_health_and_startup_never_wait(path, kind):
    async def scenario():
        slow = SlowApp()
        limited = RequestLimitMiddleware(slow, limit=1)
        tasks = [request(limited), request(limited, path, kind)]
        await let_tasks_run()
        assert slow.running == 2
        slow.release.set()
        await asyncio.gather(*tasks)

    asyncio.run(scenario())


def test_app_runs_no_more_requests_than_it_has_threads():
    """More requests than threads is what allowed the freeze."""

    async def threads():
        return anyio.to_thread.current_default_thread_limiter().total_tokens

    assert MAX_PARALLEL_REQUESTS <= asyncio.run(threads())
    assert RequestLimitMiddleware in [middleware.cls for middleware in app.user_middleware]
