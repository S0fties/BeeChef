#!/bin/sh
set -e

mkdir -p /app/uploads /app/private_receipts
WORKERS="${UVICORN_WORKERS:-1}"
export SEED_ON_STARTUP="false"

if [ "$(id -u)" = "0" ]; then
  chown -R appuser:appuser /app/uploads /app/private_receipts
  echo "Running database migrations..."
  setpriv --reuid=appuser --regid=appuser --init-groups alembic upgrade head
  echo "Seeding shared catalog..."
  setpriv --reuid=appuser --regid=appuser --init-groups python -m app.db.seed || echo "Seeding skipped"  echo "Starting BeeChef API (${WORKERS} worker(s))..."
  exec setpriv --reuid=appuser --regid=appuser --init-groups uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers "$WORKERS" --proxy-headers --forwarded-allow-ips="*"
fi

echo "Running database migrations..."
alembic upgrade head

echo "Seeding shared catalog..."
python -m app.db.seed || echo "Seeding skipped"

echo "Starting BeeChef API (${WORKERS} worker(s))..."
exec uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers "$WORKERS" --proxy-headers --forwarded-allow-ips="*"
