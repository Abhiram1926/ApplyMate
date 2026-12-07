#!/bin/sh
# Container start: bring the database schema up to date, then run the API.
# RUN_MIGRATIONS=0 skips the migration step (e.g. when several API containers share one database).
set -e

if [ "${RUN_MIGRATIONS:-1}" = "1" ]; then
  echo "Applying database migrations..."
  alembic upgrade head
fi

echo "Starting ApplyMate API on port ${PORT:-8000}..."
# exec: uvicorn replaces this shell, so it receives Docker's stop signal and shuts down cleanly.
exec uvicorn app.main:app --host 0.0.0.0 --port "${PORT:-8000}" --proxy-headers
