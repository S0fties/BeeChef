# BeeChef
BeeChef is an AI-powered smart kitchen application that helps households track inventory and reduce food waste. It features automated stock updates and generative AI for personalized recipe recommendations.

## Team Members

| Name | Management Role | Development Role |
| :--- | :--- | :--- |
| Eren Söylemez | Product Owner | Full Stack Developer |
| Erdem Toruk | Scrum Master | Full Stack Developer |
| Ahmet Yasir Göktepe | DevOps Manager | Full Stack Developer |
| Mehmet Akif Ögrenir | Test Manager | Full Stack Developer |
| Celal Gündoğdu | UX Manager | Full Stack Developer |

## Prerequisites

Before running the project, make sure you have the following installed:
* **Node.js:** Download and install the latest LTS version from [nodejs.org](https://nodejs.org/en/download).
* **Python:** Version 3.8 or higher.
* **Docker Desktop:** Required for the PostgreSQL database. Make sure it is running. Download from [docker.com](https://www.docker.com/products/docker-desktop/).

## Quick Start

Clone the repository:
```bash
git clone https://github.com/S0fties/BeeChef.git
cd BeeChef
```

### 1. Database Setup
From the project root directory, start PostgreSQL with Docker:
```bash
docker compose up -d
```

Check that the container is running and healthy:
```bash
docker compose ps
```

### 2. Backend Setup
From the repository root, create and activate a Python virtual environment:

```bash
cd backend
python -m venv venv
```

Activate the virtual environment:

* **Windows:** `venv\Scripts\activate`
* **Mac/Linux:** `source venv/bin/activate`

Install the backend and test dependencies:

```bash
python -m pip install -r requirements-dev.txt
```

Create your local environment file from the example:

* **Windows:** `copy .env.example .env`
* **Mac/Linux:** `cp .env.example .env`

Edit `backend/.env` and set both database URLs. With the default Docker Compose
credentials, use:

```bash
DATABASE_URL=postgresql+psycopg://beechef:ronaldo@localhost:5432/beechef_db
TEST_DATABASE_URL=postgresql+psycopg://beechef:ronaldo@localhost:5432/beechef_db_test
```

Keep the two URLs pointed at different databases. The application and Alembic use
`DATABASE_URL`; pytest uses only `TEST_DATABASE_URL`.

### Database Migrations
Database tables are managed with [Alembic](https://alembic.sqlalchemy.org/). Run these from the `backend` directory with the virtual environment activated and the database running:

```bash
alembic upgrade head                          # apply all migrations
alembic current                               # show the current migration
alembic revision --autogenerate -m "message"  # create a migration after changing models
```

Run `alembic upgrade head` after every `git pull` that adds new migration files.

### Database Seeding
Populate the shared catalog with standard ingredients and appliances from `backend/data/items_catalog.csv`:

```bash
python -m app.db.seed
```

This command is safe to run multiple times (*idempotent*). Run it after `alembic upgrade head` on a fresh database or whenever seed catalog files are updated.

### Backend Tests
From the `backend` directory, with the virtual environment activated and PostgreSQL
running, run the complete test suite:

```bash
python -m pytest
```

Pytest runs all tests under `backend/tests` against `TEST_DATABASE_URL` and resets
its tables before each run; each test's data is rolled back afterward. Set it to a
separate database locally. In CI, `DATABASE_URL` and `TEST_DATABASE_URL` both point
to the same disposable test database.

### Run the Backend
From the `backend` directory, with the virtual environment activated:

```bash
uvicorn app.main:app --reload
```

### 3. Frontend Setup
Open a **new** terminal tab:
```bash
cd frontend
npm install

npm run dev
```

### Frontend Tests
From the `frontend` directory, run the tests once:

```bash
npm run test
```

To keep Vitest running in watch mode during development:

```bash
npm run test:watch
```

### Mobil Test
```bash
backend/ uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
frontend/ npm run dev -- --host
```

## Production Deployment

BeeChef runs in production using **Docker Compose** (`docker-compose.prod.yml`) with three containers:
* `db` — PostgreSQL 16 with persistent volume (`postgres_prod_data`)
* `backend` — FastAPI + Uvicorn (automatically runs `alembic upgrade head` and idempotent catalog seeding on startup)
* `web` — React PWA static bundle served by **Caddy**, which automatically provisions HTTPS (Let's Encrypt) and reverse-proxies `/api/*`, `/uploads/*`, and `/health*` to the backend

### 1. Configure Production Environment
On the server (e.g., `/opt/beechef`), copy the production template and fill in strong secrets:
```bash
cp .env.prod.example .env.prod
```
Key variables to set in `.env.prod`:
* `SITE_ADDRESS` — Your production domain (e.g., `beechef.app`) for automatic HTTPS, or `:80` for local HTTP testing.
* `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` — Production PostgreSQL credentials.
* `SECRET_KEY` — Generate with `python -c "import secrets; print(secrets.token_hex(32))"`.
* `CORS_ORIGINS` — Comma-separated allowed origins (e.g., `https://beechef.app`).
* `GEMINI_API_KEY` & `GROQ_API_KEY` — API keys for AI receipt scanning and recipe generation.

### 2. Build & Start Production Stack
```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build
```
Verify the deployment:
```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod ps
curl -s http://localhost/health/db
```

### 3. Automated CD (GitHub Actions)
Pushes to `main` automatically deploy via `.github/workflows/deploy.yml` once the following GitHub Repository Secrets are configured:
* `SERVER_HOST` — Server IP address or hostname
* `SERVER_USER` — SSH user (e.g., `yasir`)
* `SSH_PRIVATE_KEY` — Private SSH key authorized on the server
* `SERVER_DEPLOY_PATH` *(optional, defaults to `/opt/beechef`)*
* `SERVER_PORT` *(optional, defaults to `22`)*

### 4. Client IP & Rate Limiting
Login and registration are rate limited per visitor IP. `frontend/Caddyfile` accepts the `CF-Connecting-IP` header only from [Cloudflare's IP ranges](https://www.cloudflare.com/ips/) and passes the verified address to the backend.
* If Cloudflare changes its ranges, update the `trusted_proxies` list and the server firewall.
* If the site moves behind another proxy (e.g. Cloudflare Tunnel), add that proxy's address to `trusted_proxies`; otherwise all visitors share one limit.

### Live URL
* **Production URL:** https://beechef.app