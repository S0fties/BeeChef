"""Reusable Locust LoadTestShape definitions for BeeChef performance tests.

Controlled via the ``PERF_SHAPE`` environment variable:
- ``load``:   NFR-02 verification (0 -> 25 VU ramp, 3 min steady, ramp down)
- ``stress``: Breakpoint discovery (10 -> 30 -> 60 -> 100 -> 150 VU steps)
- ``spike``:  Sudden traffic surge (5 -> 80 VU in 10s, hold 60s, recover 5 VU)
"""

from locust import LoadTestShape


class NfrLoadShape(LoadTestShape):
    """Normal expected usage: 0 -> 25 VU over 30s, hold 180s, ramp down 15s."""

    stages = [
        {"duration": 30, "users": 25, "spawn_rate": 1},
        {"duration": 210, "users": 25, "spawn_rate": 1},
        {"duration": 225, "users": 0, "spawn_rate": 2},
    ]

    def tick(self):
        run_time = self.get_run_time()
        for stage in self.stages:
            if run_time < stage["duration"]:
                return (stage["users"], stage["spawn_rate"])
        return None


class StressBreakpointShape(LoadTestShape):
    """Stepwise stress test to find breaking point and bottleneck."""

    stages = [
        {"duration": 60, "users": 10, "spawn_rate": 5},
        {"duration": 120, "users": 30, "spawn_rate": 5},
        {"duration": 180, "users": 60, "spawn_rate": 10},
        {"duration": 240, "users": 100, "spawn_rate": 15},
        {"duration": 300, "users": 150, "spawn_rate": 20},
    ]

    def tick(self):
        run_time = self.get_run_time()
        for stage in self.stages:
            if run_time < stage["duration"]:
                return (stage["users"], stage["spawn_rate"])
        return None


class SpikeRecoveryShape(LoadTestShape):
    """Sudden traffic surge and recovery verification."""

    stages = [
        {"duration": 30, "users": 5, "spawn_rate": 5},
        {"duration": 40, "users": 80, "spawn_rate": 10},
        {"duration": 100, "users": 80, "spawn_rate": 10},
        {"duration": 160, "users": 5, "spawn_rate": 20},
    ]

    def tick(self):
        run_time = self.get_run_time()
        for stage in self.stages:
            if run_time < stage["duration"]:
                return (stage["users"], stage["spawn_rate"])
        return None


SHAPE_MAP = {
    "load": NfrLoadShape,
    "stress": StressBreakpointShape,
    "spike": SpikeRecoveryShape,
}
