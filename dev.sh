#!/usr/bin/env bash
# Starts the whole app: the Python engine (port 8000) and the web app (port 3000).
# Usage: ./dev.sh          Stop both with Ctrl+C.
set -e
cd "$(dirname "$0")"

if [ ! -f web/.env ]; then
  echo "Missing web/.env. Copy web/.env.example to web/.env and set DATABASE_URL." >&2
  exit 1
fi

# First run: install JavaScript packages. (uv installs the Python ones by itself.)
[ -d web/node_modules ] || (cd web && npm install)
# Create or update the database tables. Does nothing when already up to date.
(cd web && npx prisma migrate deploy)

trap 'kill 0' EXIT # stop both servers when this script exits
(cd engine && uv run uvicorn api.main:app --port 8000 --reload) &
(cd web && npm run dev) &
wait
