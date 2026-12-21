# BeeChef Performance, Load, Stress & Spike Test Suite

This directory contains the reproducible **Locust** performance test suite for BeeChef, aligned with **NFR-02** in `docs/Requirements_Specification_v1.3.md`:

> *Under normal expected usage, at least 95% of common non-AI actions shall complete within 2 seconds.* (`p95 <= 2000 ms`, error rate `< 1%`)

## Why Hybrid Testing?
- **Live `https://beechef.app`** is behind Cloudflare (`FRA`) and shares the production PostgreSQL database. Only **read-only low-load Smoke/Baseline** (`PublicBaselineUser`) and **Lighthouse** (Desktop & Mobile PWA) are run against it.
- **Isolated Local Prod-Clone (`docker-compose.perf.yml`)** runs identical production Docker images (`db`, `backend`, `web` Caddy proxy) capped to match the GCP VM (`beechef-vm`: `2 vCPU`, `3.8 GiB RAM`, `0 Swap`). All **Load**, **Stress**, **Spike**, **Rate-Limit**, and **Before/After Optimization** runs happen here with zero impact on production.
- **AI Endpoint Isolation:** `/api/recipes/generate`, `/api/v1/receipts/*/scan`, and image-moderated `/api/v1/posts` consume external Groq/Gemini quotas and are excluded from high-VU tests (matching NFR-02's non-AI scope).

## Setup

```powershell
# 1. Install Locust (isolated from CI requirements)
cd BeeChef/backend
.\venv\Scripts\python.exe -m pip install -r tests/performance/requirements-perf.txt

# 2. Start isolated prod-clone stack (http://localhost:8088)
cd ..
docker compose -p beechef-perf -f docker-compose.perf.yml up -d --build

# 3. Seed 50 test users, households, baseline inventory & JWT pool
cd backend
.\venv\Scripts\python.exe tests/performance/setup_users.py --base-url http://localhost:8088 --count 50
```

## Running Tests

### 1. Live Smoke / Baseline (`https://beechef.app`, read-only)
```powershell
.\venv\Scripts\locust.exe -f tests/performance/locustfile.py PublicBaselineUser `
  --host https://beechef.app -u 2 -r 1 -t 60s --headless `
  --csv tests/performance/results/live_smoke --html tests/performance/results/live_smoke.html
```

### 2. Local Prod-Clone Load / Stress / Spike
Set `PERF_SHAPE` to `load`, `stress`, or `spike`:

```powershell
# Load Test (NFR-02: 0 -> 25 VU ramp, 3 min steady)
$env:PERF_SHAPE="load"
.\venv\Scripts\locust.exe -f tests/performance/locustfile.py BeeChefMemberUser `
  --host http://localhost:8088 --headless `
  --csv tests/performance/results/before/load --html tests/performance/results/before/load.html

# Stress Test (10 -> 30 -> 60 -> 100 -> 150 VU steps)
$env:PERF_SHAPE="stress"
.\venv\Scripts\locust.exe -f tests/performance/locustfile.py BeeChefMemberUser `
  --host http://localhost:8088 --headless `
  --csv tests/performance/results/before/stress --html tests/performance/results/before/stress.html

# Spike Test (5 -> 80 VU in 10s, hold 60s, recover 5 VU)
$env:PERF_SHAPE="spike"
.\venv\Scripts\locust.exe -f tests/performance/locustfile.py BeeChefMemberUser `
  --host http://localhost:8088 --headless `
  --csv tests/performance/results/before/spike --html tests/performance/results/before/spike.html
```

### 3. Resource & PostgreSQL Metrics Collection (Parallel Terminal)
```powershell
powershell -ExecutionPolicy Bypass -File tests/performance/collect_metrics.ps1 `
  -OutFile tests/performance/results/before/load_metrics.csv -DurationSeconds 240
```

### 4. Rate-Limit Verification
```powershell
$env:PERF_RATE_LIMIT_ENABLED="true"
docker compose -p beechef-perf -f ../docker-compose.perf.yml up -d backend
.\venv\Scripts\python.exe tests/performance/verify_rate_limit.py --base-url http://localhost:8088
```

### 5. Frontend / PWA Lighthouse
```powershell
npx --yes lighthouse https://beechef.app --preset=desktop --chrome-flags="--headless --no-sandbox" --output=html --output=json --output-path=tests/performance/results/lighthouse-desktop
npx --yes lighthouse https://beechef.app --chrome-flags="--headless --no-sandbox" --output=html --output=json --output-path=tests/performance/results/lighthouse-mobile
```

## Cleanup
```powershell
docker compose -p beechef-perf -f docker-compose.perf.yml down -v
```
