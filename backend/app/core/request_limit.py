"""Cap on the number of requests that run at the same time."""

import asyncio

# FastAPI runs our endpoints in a pool of 40 threads (the anyio default).
MAX_PARALLEL_REQUESTS = 40


class RequestLimitMiddleware:
    """Let extra requests wait their turn instead of freezing the whole app.

    A request keeps its database connection from the login check until the end,
    but needs a free thread for every step in between. With more requests than
    threads, all threads could be waiting for a connection while the requests
    holding the connections waited for a thread, so nobody got any further.
    With at most one request per thread there is always a thread to finish with.
    """

    def __init__(self, app, limit: int = MAX_PARALLEL_REQUESTS) -> None:
        self.app = app
        self._places = asyncio.Semaphore(limit)

    async def __call__(self, scope, receive, send) -> None:
        # /health needs no thread or database, so it answers even under full load.
        if scope["type"] != "http" or scope["path"] == "/health":
            await self.app(scope, receive, send)
            return
        async with self._places:
            await self.app(scope, receive, send)
