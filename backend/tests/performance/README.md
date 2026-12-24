# Performance tests

These tests check NFR-02: at least 95% of common non-AI actions finish within 2 seconds.
We also expect fewer than 1% errors. The results are in [REPORT.md](REPORT.md).

They run against a local copy of production with the same CPU and memory limits as the
server, never against beechef.app. Everything needed is Docker; the page tests also need
Node 22+ and Chrome.

## Start the test environment

Run all commands from the repository root in PowerShell.

```powershell
docker compose -p beechef-perf -f docker-compose.perf.yml up -d --build --wait

# 50 test users with a household each, then the social feed and shared houses
docker run --rm --network beechef-perf_default `
  -v "${PWD}/backend/tests/performance:/mnt/perf" -w /mnt/perf --entrypoint python `
  locustio/locust:2.46.0 setup_users.py --base-url http://web
python backend/tests/performance/seed_social.py
```

Tokens last 24 hours. Run `seed_social.py` again before every test: it renews them and
clears what a stopped run left behind.

## Run a load test

```powershell
docker run --rm --network beechef-perf_default `
  -v "${PWD}/backend/tests/performance:/mnt/perf" -w /mnt/perf -e PERF_SHAPE=load `
  locustio/locust:2.46.0 -f locustfile_social.py --host http://web --headless
```

| `PERF_SHAPE` | What it does | Time |
| --- | --- | --- |
| `load` | 25 users, the normal load of NFR-02 | 4 min |
| `stress` | 10 to 150 users in steps | 5 min |
| `spike` | 5 to 80 users within 10 seconds, then back | 3 min |
| `breakpoint` | 100 more users every minute until NFR-02 breaks | up to 10 min |
| `soak` | 25 users for a long time (`-e PERF_SOAK_MINUTES=30`) | 30 min |

- `locustfile_social.py`: feeds, photos, reactions, comments, profiles, houses, invitations
- `locustfile.py`: catalog, inventory, shopping list and recipes (`load`, `stress`, `spike`)
- `collect_metrics.ps1 -OutFile $env:TEMP\metrics.csv`: CPU, memory and database connections; run it
  in a second terminal during a test

Locust runs inside the Docker network because the port forwarding of Docker Desktop fails
under heavy load before the app does.

## Other tests

- **Slow AI:** see the top of `locustfile_slow_ai.py`. A stand-in answers instead of Gemini.
- **Mobile pages:** `node backend/tests/performance/lighthouse_social.mjs --runs 5`
- **Login rate limit:** set `$env:PERF_RATE_LIMIT_ENABLED="true"`, start the environment
  again with the first command above, then run:

```powershell
docker run --rm --network beechef-perf_default `
  -v "${PWD}/backend/tests/performance:/mnt/perf" -w /mnt/perf --entrypoint python `
  locustio/locust:2.46.0 verify_rate_limit.py --base-url http://web
```

Set the variable back to `"false"` and start the environment once more before a load test.

## Clean up

```powershell
docker compose -p beechef-perf -f docker-compose.perf.yml down -v
```
