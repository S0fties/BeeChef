"""Does a slow AI photo check hold up everybody else?

Some users publish a photo over and over, so they spend their time waiting for
the moderation, while 10 others read the feed. Only the readers count for the
result. Needs the stack from docker-compose.slow-ai.yml. From the repository root:

    docker run --rm --network beechef-perf_default `
      -v "${PWD}/backend/tests/performance:/mnt/perf" -w /mnt/perf -e PERF_PUBLISHERS=20 `
      locustio/locust:2.46.0 -f locustfile_slow_ai.py --host http://web --headless `
      -u 30 -r 30 -t 60s

-u is the number of publishers plus the 10 readers.
"""

import os
import random

from locust import between, constant, task
from locustfile_social import SignedInUser

READERS = 10
PUBLISHERS = int(os.getenv("PERF_PUBLISHERS", "20"))
FEED = "/api/v1/posts"
PHOTO = b"\xff\xd8\xff\xe0" + random.randbytes(300 * 1024)


class Reader(SignedInUser):
    fixed_count = READERS
    wait_time = between(1, 3)

    @task
    def read_feed(self) -> None:
        self.client.get(FEED, name="GET /api/v1/posts")


# A class with a fixed count of 0 would still be started by Locust.
if PUBLISHERS:

    class Publisher(SignedInUser):
        fixed_count = PUBLISHERS
        wait_time = constant(0)

        @task
        def publish_photo(self) -> None:
            page = self.get_json(FEED, "(setup) pick a recipe")
            if not page:
                return
            # Waiting for the AI is expected here, so the time itself is not a
            # failure; the name keeps it out of the NFR-02 check.
            created = self.client.post(
                FEED,
                data={"recipe_id": page["items"][-1]["recipe"]["meal_id"]},
                files=[("images", ("meal.jpg", PHOTO, "image/jpeg"))],
                name="(AI) POST /api/v1/posts",
            )
            if created.ok:
                self.client.delete(f"{FEED}/{created.json()['id']}", name="(setup) clean up")
