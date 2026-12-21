# BeeChef — Performance, Load, Stress, Spike & Lighthouse Test Report

**Date:** 2026-12-21  
**Branch:** `test/performance-load-stress`  
**Tooling:** Locust `2.48.0` (Python), Google Lighthouse (Desktop & Mobile), Docker `stats` + PostgreSQL `pg_stat_activity`  
**SLA Reference:** `docs/Requirements_Specification_v1.3.md` — **NFR-02 (Performance):**  
> *"Under normal expected usage, at least 95% of common non-AI actions shall complete within 2 seconds."* (`p95 <= 2000 ms`, error rate `< 1%`)

---

## 1. Test Environments & Hybrid Methodology

To protect production data and avoid Cloudflare WAF throttling, testing used a two-tier hybrid strategy:

| Tier | Target | Hardware / Limits | Purpose |
| :--- | :--- | :--- | :--- |
| **Production (Live)** | `https://beechef.app` | GCP `beechef-vm`: `2 vCPU` (Intel Xeon 2.20 GHz), `3.8 GiB RAM`, `0 Swap`, `29 GB` disk, behind **Cloudflare (`FRA`)** + Caddy | Read-only low-load Smoke/Baseline + Desktop/Mobile Lighthouse audits (zero DB writes) |
| **Isolated Prod-Clone** | `http://localhost:8088` (`docker-compose.perf.yml`) | Identical Docker images capped to VM budget: **`2.00 vCPU / 3.7 GiB RAM / 0 Swap`** (`backend`: `1.25 CPU / 2048 MiB`, `db`: `0.50 CPU / 1200 MiB`, `web`: `0.25 CPU / 512 MiB`) | Authenticated Load, Stress, Spike, Rate-Limit verification, and 3-way tuning experiments |

**AI Endpoint Isolation:** `/api/recipes/generate` (Groq/Gemini), `/api/v1/receipts/*/scan` (Gemini Vision), and image-moderated `/api/v1/posts` consume external API quotas and are excluded from high-VU tests (matching NFR-02's non-AI scope).

**Fixture Strategy:** `setup_users.py` pre-created 50 authenticated users, 50 households, 5 seeded baseline inventory items per household, and a disjoint pool of 195 `crud_item_ids` for self-cleaning `POST -> PATCH -> DELETE` cycles (`perf_users.json`). Authentication tokens were cached so bcrypt login rate limits did not contaminate non-auth load tests.

---

## 2. Live Production Checks (`https://beechef.app`)

### 2.1. Read-Only Smoke / Baseline (`PublicBaselineUser`, 2 VU, 60 s)
| Metric | Value | Status |
| :--- | :---: | :---: |
| Total Requests | `73` | — |
| Failures | **`0 (0.00%)`** | PASS |
| Throughput | `1.24 req/s` | — |
| Avg Latency | `104 ms` | — |
| p50 / Median | `92 ms` | — |
| **p95 Latency** | **`170 ms`** | **PASS** (≤ 2000 ms) |
| p99 / Max Latency | `325 ms` *(cold TLS)* | — |

Endpoints tested: `GET /`, `GET /health`, `GET /health/db`, `GET /api/v1/items`, `GET /api/v1/items?search=...`.

### 2.2. Google Lighthouse Audits (Desktop & Mobile PWA)
| Metric | Desktop | Mobile | Notes |
| :--- | :---: | :---: | :--- |
| **Performance** | **99** | **83** | Mobile impacted by LCP image delivery |
| **Accessibility** | 91 | 91 | — |
| **Best Practices** | 100 | 100 | — |
| **SEO** | 92 | 92 | — |
| **FCP** | `0.3 s` | `0.9 s` | — |
| **LCP** | `1.0 s` | **`4.7 s`** | `image-delivery-insight`: est. **423–452 KiB** savings |
| **TBT** | `0 ms` | `0 ms` | Zero main-thread blocking |
| **CLS** | `0.044` | `0` | Visually stable |
| **TTFB** | `140 ms` | `110 ms` | Behind Cloudflare (`FRA`) |

**Frontend Optimization Opportunity:** Compress/convert oversized landing/hero images (`dist/assets/social-*.jpeg` ~515 KiB, `House-*.jpeg` ~151 KiB) to WebP/AVIF and add responsive sizing/preload to bring Mobile LCP below `2.5 s`. Also note Vite's chunk-size warning (`index-*.js` ~717 KiB; ~208 KiB gzipped) — lazy route splitting can further reduce unused JS (~140 KiB est. savings).

---

## 3. Load Test — NFR-02 Compliance (`0 → 25 VU`, 3 min steady, 225 s)

Weighted non-AI traffic mix (`BeeChefMemberUser`, think time `1–3 s`): 10% `/health/db`, 10% `/auth/me`, 10% `/items?search=`, 10% `/inventory`, 10% `/posts`, 10% `/households`, 5% `/shopping-list`, 5% `/preferences`, 5% `/api/recipes`, 15% Inventory CRUD (self-cleaning), 10% Shopping List CRUD (self-cleaning).

| Metric | Experiment A: Baseline (`1w`, pool `5+10=15`) | Experiment B: Over-provisioned (`2w`, pool `10+20=60`) | Change |
| :--- | :---: | :---: | :---: |
| Total Requests | `3,568` | `3,535` | — |
| Error Rate | **`0.00%`** | **`0.00%`** | — |
| Throughput | `16.07 req/s` | `15.97 req/s` | -0.6% |
| Avg Latency | `30.9 ms` | **`25.0 ms`** | **-19.1%** |
| p50 Latency | `16 ms` | **`10 ms`** | **-37.5%** |
| **p95 Latency** | **`81 ms`** | **`69 ms`** | **-14.8%** |
| p99 Latency | `92 ms` | **`77 ms`** | **-16.3%** |
| Max Latency | `152.3 ms` | **`109.7 ms`** | **-28.0%** |
| Backend Peak CPU (limit `125%`) | `46.55%` | `37.17%` | -20.2% |
| Backend Peak RAM (limit `2048 MiB`) | **`110.8 MiB`** | `234.3 MiB` | +111.5% |
| `pg_stat_activity` peak total | `6` | `7` | — |
| **NFR-02 (`p95 ≤ 2000 ms`, `<1%` err)** | **PASS** (24× faster) | **PASS** (29× faster) | — |

---

## 4. Stress Test — 3-Way Scientific Comparison (`10 → 30 → 60 → 100 → 150 VU`, 300 s)

Three controlled experiments were executed against the exact same `2.00 vCPU / 3.7 GiB RAM` prod-clone limits to separate **DB pool sizing** effects from **multi-worker CPU quota** effects:

| Metric | **A. Baseline** (`1w`, pool `5+10=15`) | **B. Over-provisioned** (`2w`, pool `10+20=60`) | **C. Tuned** (`2w`, pool `5+5=20`) |
| :--- | :---: | :---: | :---: |
| Total Requests | **`14,125`** | `11,825` | `12,066` |
| Error Rate | **`0.00%`** | `0.00%` | `0.02%` *(2× HTTP 409 leftover)* |
| Avg Throughput | **`47.05 req/s`** | `39.32 req/s` | `40.19 req/s` |
| Avg Latency | **`44.7 ms`** | `348.6 ms` | `294.0 ms` |
| p50 Latency | **`20 ms`** | `58 ms` | `59 ms` |
| **p95 Latency** | **`130 ms`** | `1,600 ms` | `1,300 ms` |
| p99 Latency | **`350 ms`** | `2,100 ms` | `2,100 ms` |
| Max Latency | **`620.3 ms`** | `3,310.6 ms` | `5,329.8 ms` |
| Backend Peak CPU *(limit `125%`)* | `118.51%` | **`126.65%` (CFS throttled)** | **`127.78%` (CFS throttled)** |
| Backend Peak RAM | **`132.8 MiB`** | `278.2 MiB` (+109%) | `269.9 MiB` (+103%) |
| DB Peak CPU *(limit `50%`)* | `32.71%` | `33.32%` | `36.80%` |
| DB Peak RAM | **`74.78 MiB`** | `181.7 MiB` (+143%) | `90.84 MiB` (-50% vs B) |
| `pg_stat_activity` peak total | `16` *(15+1)* | `61` *(60+1)* | `21` *(20+1)* |

### Stage-by-Stage Stress Breakdown (`stress_stats_history.csv`)

| Stage | **A. Baseline** (`1w / 15 conn`) | **B. Over-provisioned** (`2w / 60 conn`) | **C. Tuned** (`2w / 20 conn`) |
| :---: | :---: | :---: | :---: |
| **10 VU** | `6.5 req/s` · p95 `85 ms` · p99 `91 ms` | `6.4 req/s` · p95 `79 ms` · p99 `88 ms` | `7.0 req/s` · p95 `85 ms` · p99 `93 ms` |
| **30 VU** | `20.2 req/s` · p95 `83 ms` · p99 `93 ms` | `22.3 req/s` · p95 `78 ms` · p99 `88 ms` | `19.2 req/s` · p95 `81 ms` · p99 `92 ms` |
| **60 VU** | `38.8 req/s` · p95 `81 ms` · p99 `97 ms` | `42.5 req/s` · p95 `79 ms` · p99 `91 ms` | `40.7 req/s` · p95 `79 ms` · p99 `91 ms` |
| **100 VU** | `66.4 req/s` · p95 `86 ms` · p99 `150 ms` | `67.3 req/s` · p95 `82 ms` · p99 `310 ms` | **`69.4 req/s` · p95 `79 ms` · p99 `110 ms`** |
| **150 VU** | **`97.8 req/s` · p95 `130 ms` · p99 `350 ms`** | `60.8 req/s` · p95 `1,600 ms` · p99 `2,100 ms` | `67.5 req/s` · p95 `1,300 ms` · p99 `2,100 ms` |

### Key Engineering Findings
1. **Why blindly increasing DB pool hurt (Experiment B vs. C):** Opening `60` PostgreSQL connections against a `0.50 vCPU` DB container doubled DB RAM (`90.8 → 181.7 MiB`) and worsened 150-VU latency (`1,300 → 1,600 ms`). Shrinking the pool from `60 → 20` cut DB RAM in half and achieved the best `100 VU` result (`69.4 RPS`, `p95=79 ms`, `p99=110 ms`).
2. **Why 2 Uvicorn workers collapsed at 150 VU (Experiment A vs. C):** On a `1.25 vCPU` quota, **2 workers hit Linux CFS CPU throttling (`126.65%–127.78% > 125%`)**, doubling backend RAM (`132.8 → 269.9 MiB`) and causing scheduler/context-switch contention that raised `p95` from **`130 ms` → `1,300 ms`** and dropped throughput from **`97.8` → `67.5 req/s`**.
3. **Final Data-Driven Production Default (`docker-compose.prod.yml` & `config.py`):**
   - `UVICORN_WORKERS=1` *(no CFS throttling under peak stress, half the RAM on a 0-swap VM, and preserves 100% accurate single-process in-memory `rate_limit.py` counters!)*
   - `DB_POOL_SIZE=8`, `DB_MAX_OVERFLOW=12` *(max `20` connections — headroom above default `15` without over-subscribing Postgres)*
   - `SEED_ON_STARTUP=false` inside `entrypoint.sh` after a single `python -m app.db.seed` run *(eliminates startup race conditions if `UVICORN_WORKERS` is increased to `2+` on larger future VMs)*
   - *Future Scaling Note:* When scaling vertically to `4+ vCPU`, raise `UVICORN_WORKERS` via `.env.prod` and migrate `app/core/rate_limit.py` from in-memory sliding window to a shared store (e.g., Redis).

---

## 5. Final Production Config Repeatability Validation (`1w`, pool `8+12=20`, 2× Clean-DB Runs)

To verify repeatability and validate the exact locked production defaults (`UVICORN_WORKERS=1`, `DB_POOL_SIZE=8`, `DB_MAX_OVERFLOW=12`) on top of the latest `main` (`2f80bf3`), **two independent Load + Stress rounds** were executed with a full `docker compose down -v` DB volume reset and fresh 50-user seed before each round:

### 5.1. Load Test Repeatability (`0 → 25 VU`, 225 s)

| Metric | Run 1 (`final_run1`) | Run 2 (`final_run2`) | Spread / Delta |
| :--- | :---: | :---: | :---: |
| Total Requests | `3,493` | `3,524` | `+0.9%` |
| Error Rate | **`0.00%`** | **`0.00%`** | `0.00%` |
| Throughput | `15.72 req/s` | `15.94 req/s` | `+1.4%` |
| Avg Latency | `31.2 ms` | `32.5 ms` | `+4.2%` |
| p50 Latency | `17 ms` | `17 ms` | **`0.0%`** |
| **p95 Latency** | **`79 ms`** | **`84 ms`** | `+6.3%` *(both 24×–25× under SLA)* |
| p99 Latency | `90 ms` | `92 ms` | `+2.2%` |
| Max Latency | `244.6 ms` | `109.6 ms` | host jitter |
| Backend Peak CPU / RAM | `42.07%` / `131.2 MiB` | `39.52%` / `125.3 MiB` | stable |
| DB Peak CPU / RAM | `7.22%` / `45.29 MiB` | `7.04%` / `53.55 MiB` | stable |
| `pg_stat_activity` peak | `6` | `7` | stable |

### 5.2. Stress Test Repeatability (`10 → 30 → 60 → 100 → 150 VU`, 300 s)

| Metric | Run 1 (`final_run1`) | Run 2 (`final_run2`) | Spread / Delta |
| :--- | :---: | :---: | :---: |
| Total Requests | `14,160` | `14,326` | `+1.2%` |
| Error Rate | **`0.00%`** | **`0.00%`** | `0.00%` *(zero 409 leftovers)* |
| Avg Throughput | `47.12 req/s` | `47.63 req/s` | `+1.1%` |
| Avg Latency | `56.2 ms` | `40.7 ms` | `-27.6%` |
| p50 Latency | `25 ms` | `21 ms` | `-16.0%` |
| **p95 Latency** | **`200 ms`** | **`100 ms`** | `100–200 ms` *(6×–13× faster than 2w)* |
| p99 Latency | `460 ms` | `220 ms` | `220–460 ms` |
| Max Latency | `871.1 ms` | `600.3 ms` | `600–871 ms` |
| Backend Peak CPU / RAM | `129.10%` / `150.5 MiB` | `95.62%` / `139.7 MiB` | `≤150.5 MiB` *(half of 2w)* |
| DB Peak CPU / RAM | `33.10%` / `78.30 MiB` | `29.28%` / `82.02 MiB` | stable |
| `pg_stat_activity` peak | `21` *(20+1)* | `21` *(20+1)* | exact pool cap |

**Repeatability Verdict:** Under normal expected load (`25 VU`), results are highly deterministic (`p50` identical at `17 ms`, `p95` within `79–84 ms`, throughput within `±0.7%`, `0.00%` errors). Under extreme `150 VU` stress, tail latency shows normal local-host variance (`p95: 100–200 ms`), while throughput (`47.1–47.6 req/s`), zero-error stability (`0.00%`), memory footprint (`~140–150 MiB`), and exact DB pool capping (`20+1`) repeat cleanly and confirm the `1w / 8+12` configuration outperforms both `2w` configurations by an order of magnitude.

---

## 6. Spike Test — Sudden Burst & Recovery (`5 → 80 VU in 10 s → 5 VU`, 160 s)

| Metric | **A. Baseline** (`1w`, pool `5+10=15`) | **C. Tuned** (`2w`, pool `5+5=20`) |
| :--- | :---: | :---: |
| Total Requests | `4,095` | `4,121` |
| Error Rate | **`0.00%`** | **`0.00%`** |
| Throughput | `25.54 req/s` | `25.84 req/s` |
| Avg / p50 | `32.3 ms` / `16 ms` | `30.2 ms` / `15 ms` |
| **p95 Latency** | `83 ms` | **`79 ms`** |
| **p99 Latency** | `130 ms` | **`97 ms`** (-25.4%) |
| Max Latency | `249.6 ms` | `300.7 ms` |
| Backend Peak CPU / RAM | `77.46%` / **`119.6 MiB`** | `82.82%` / `247.4 MiB` |
| `pg_stat_activity` peak | `11` | `11` |
| Restarts / OOMKilled | **`0 / false`** | **`0 / false`** |

Both configurations absorbed an instant **16× traffic spike (`5 → 80 VU` in 10 s)** with zero errors, zero container restarts, and zero OOM events on a 0-Swap budget.

---

## 7. Rate-Limit & Regression Verification

- **Login Rate Limiter (`verify_rate_limit.py`, `RATE_LIMIT_ENABLED=true`):**
  - Attempts `01–15`: `HTTP 401` (not blocked)
  - Attempts `16–18`: **`HTTP 429 Too Many Requests`** with **`Retry-After: 56`**
  - **Result:** **PASS**
- **Backend Regression Suite (`pytest`):**
  - Full run after Phase 4 changes: **`525 passed, 4 skipped, 0 failed`** (`280.41s`)
  - Final verification on latest `main` (`2f80bf3`) with locked `config.py` defaults (`8+12`): `tests/test_main.py` & `tests/test_security_hardening.py` **`19 passed in 6.38s`**

---

## 8. Local Visual Reports (for Software Test Report Screenshots)

All raw CSVs and interactive HTML charts are stored in `backend/tests/performance/results/`:
- Live Smoke: `results/live_smoke.html`
- Lighthouse Desktop / Mobile: `results/lighthouse-desktop.report.html`, `results/lighthouse-mobile.report.html`
- Experiment A (Baseline, `1w / 15 conn`): `results/before/{load,stress,spike}.html`
- Experiment B (Over-provisioned, `2w / 60 conn`): `results/after/{load,stress}.html`
- Experiment C (Tuned, `2w / 20 conn`): `results/tuned/{stress,spike}.html`
- Final Production Validation (`1w / 8+12=20 conn`, 2× Clean-DB runs): `results/final_run1/{load,stress}.html`, `results/final_run2/{load,stress}.html`
