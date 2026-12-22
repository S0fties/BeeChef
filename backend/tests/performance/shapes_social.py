"""Load shapes for finding the limit and for long runs (see also shapes.py).

- ``breakpoint``: 100 more virtual users every minute until the app gives in
- ``soak``: normal load for a long time, 30 minutes unless PERF_SOAK_MINUTES says otherwise
"""

import os

from locust import LoadTestShape

MAX_P95_MS = 2000
MAX_ERROR_RATE = 0.01


class BreakpointShape(LoadTestShape):
    """Add users step by step and stop at the first step that breaks NFR-02."""

    step_users = 100
    step_seconds = 60
    max_users = 1000

    def __init__(self) -> None:
        super().__init__()
        self._step = 1
        self._requests = 0
        self._failures = 0

    def _finish_step(self) -> bool:
        """Print one line about the step that just ended; True if it was too much."""
        total = self.runner.stats.total
        requests = total.num_requests - self._requests
        failures = total.num_failures - self._failures
        self._requests, self._failures = total.num_requests, total.num_failures
        # Covers the last seconds of the step, when all its users are active.
        # None means that nothing was answered in that time.
        p95 = total.get_current_response_time_percentile(0.95) or float("inf")
        error_rate = failures / requests if requests else 1.0
        broken = p95 > MAX_P95_MS or error_rate > MAX_ERROR_RATE
        print(
            f"STEP {self._step * self.step_users} users: "
            f"{requests / self.step_seconds:.0f} req/s, p95 {p95:.0f} ms, "
            f"errors {error_rate:.2%} {'BROKEN' if broken else 'ok'}",
            flush=True,
        )
        return broken

    def tick(self):
        if self.get_run_time() >= self._step * self.step_seconds:
            if self._finish_step() or (self._step + 1) * self.step_users > self.max_users:
                return None
            self._step += 1
        return self._step * self.step_users, 20


class SoakShape(LoadTestShape):
    """25 users, the normal load of NFR-02, held long enough to show a slow leak."""

    users = 25
    seconds = float(os.getenv("PERF_SOAK_MINUTES", "30")) * 60

    def tick(self):
        return (self.users, 5) if self.get_run_time() < self.seconds else None


SOCIAL_SHAPES = {"breakpoint": BreakpointShape, "soak": SoakShape}
