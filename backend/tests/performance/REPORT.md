# Performance test report

Measured on 23 December 2026 on `main` at e0a3fc9.

**Result:** BeeChef meets NFR-02 (95% of non-AI actions within 2 seconds, and we also expect
fewer than 1% errors) at normal load, and still does with 500 users at the same time.
The tests found one serious problem, a complete freeze at 200 users, which #113 fixed.

## Load tests

p95 is the time within which 95% of the requests were answered.

| Test | Users | Requests | p95 | Errors | NFR-02 |
| --- | --- | --- | --- | --- | --- |
| Normal load, feed and houses | 25 | 9,777 | 18 ms | 0% | met |
| Normal load, inventory, shopping and recipes | 25 | 3,505 | 25 ms | 0% | met |
| Stress | 10 to 150 | 36,224 | 240 ms | 0% | met |
| Spike | 5 to 80 in 10 s | 11,496 | 35 ms | 0% | met |
| Soak, 30 minutes | 25 | 104,678 | 18 ms | 0% | met |

- **Limit:** the server handles about 220 requests per second. From 200 users on, more users
  only means longer waiting. 500 users still get p95 1.8 s; 600 get 2.3 s, without errors.
- **Bottleneck:** the CPU of the backend. It reached its cap of 1.25 cores, while the
  database stayed below its own and memory below 300 MB.
- **Soak:** backend memory went from about 103 to 133 MB in 30 minutes. That is small, but
  30 minutes is too short to say that it stops growing.
- **Login rate limit:** attempts 1 to 15 pass, 16 to 18 get a 429 with `Retry-After`.

## The freeze and its fix (#113)

Requests held a database connection while they waited for a free thread, and the threads
waited for a free connection. With enough users nobody could continue. A slow AI check had
a similar effect, because it kept its connection for the whole wait. Now at most 40 requests
run in parallel and connections are given back before an AI call.

Both versions were measured on the same machine with the same data:

| | Before | After |
| --- | --- | --- |
| 100 users, p95 | 310 ms | 57 ms |
| 200 users | froze, 8.5% errors | p95 560 ms, 0% errors |
| Most users within NFR-02 (steps of 100) | 100 | 500 |
| Feed p95, 20 users publishing with a 10 s AI check | 9.0 s | 0.2 s |
| Feed p95, 30 users publishing with a 10 s AI check | 9.5 s | 0.16 s |

**Remaining limit:** 40 AI calls at the same moment still make everybody else wait.

## Pages on a phone

Lighthouse with a simulated mid-range phone on a slow connection, signed in and with an
empty cache. Median of 5 runs. A layout shift up to 0.1 is good, above 0.25 is poor.

| Page | Performance | Accessibility | Largest content | Layout shift | Download |
| --- | --- | --- | --- | --- | --- |
| Social | 97 | 96 | 2.6 s | 0.007 | 2.2 MB |
| My Houses | 92 | 96 | 2.7 s | 0.124 | 0.4 MB |
| Inventory | 97 | 100 | 2.6 s | 0.007 | 0.5 MB |
| Shopping list | 96 | 100 | 2.7 s | 0.040 | 0.3 MB |
| Recipe generator | **73** | 96 | 2.8 s | **0.612** | 0.4 MB |
| Profile | 97 | 95 | 2.6 s | 0.000 | 0.3 MB |

**Recipe generator:** content moves down while the page loads, so a user can tap the wrong
thing. My Houses has a smaller shift of the same kind.

## How far the numbers go

- The tests ran on a copy of production on a laptop, capped to the CPU share and memory of
  the server. The laptop's cores are likely faster, so expect somewhat longer times on
  beechef.app. The before and after comparison is not affected.
- Internet delay is not part of the load tests, and the AI was replaced by a stand-in.
- Each load test ran once. The feed had 400 posts, about 390 photos, 2,900 comments and
  13,000 reactions.

All numbers are in [load_tests.csv](results/social/load_tests.csv) and
[lighthouse.csv](results/social/lighthouse.csv). [README.md](README.md) explains how to
repeat the tests.
