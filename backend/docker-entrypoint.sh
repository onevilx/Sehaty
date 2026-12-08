#!/bin/sh
set -eu

: "${DATABASE_URL:?DATABASE_URL must be set}"
: "${BOOTSTRAP_ADMIN_EMAIL:?BOOTSTRAP_ADMIN_EMAIL must be set}"
: "${BOOTSTRAP_ADMIN_PASSWORD:?BOOTSTRAP_ADMIN_PASSWORD must be set}"

if [ "$#" -eq 0 ]; then
  echo "[startup] No backend command supplied." >&2
  exit 1
fi

echo "[startup] Applying pending Prisma migrations."
if ! ./node_modules/.bin/prisma migrate deploy; then
  echo "[startup] Migration failed; backend will not start." >&2
  exit 1
fi

echo "[startup] Running the minimal bootstrap seed."
if ! npm run seed; then
  echo "[startup] Seed failed; backend will not start." >&2
  exit 1
fi

echo "[startup] Database ready. Starting backend."
exec "$@"

