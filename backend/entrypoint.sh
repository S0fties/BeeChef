#!/bin/sh
set -e

mkdir -p /app/uploads /app/private_receipts
if [ "$(id -u)" = "0" ]; then
  chown -R appuser:appuser /app/uploads /app/private_receipts
  echo "Running database migrations..."
  setpriv --reuid=appuser --regid=appuser --init-groups alembic upgrade head
  echo "Starting BeeChef API..."
  exec setpriv --reuid=appuser --regid=appuser --init-groups uvicorn app.main:app --host 0.0.0.0 --port 8000 --proxy-headers --forwarded-allow-ips="*"
fi

echo "Running database migrations..."
alembic upgrade head

echo "Starting BeeChef API..."
exec uvicorn app.main:app --host 0.0.0.0 --port 8000 --proxy-headers --forwarded-allow-ips="*"
