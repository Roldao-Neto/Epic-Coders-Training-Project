#!/usr/bin/env bash
# Release gate: build (warnings as errors), full suite incl. Postgres, leftover test databases, optional Bruno.
# Usage: scripts/release-gate.sh [--bruno]
set -euo pipefail

BRUNO_CLI="@usebruno/cli@4.3.0"
repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$repo_root"

run_bruno=false
for arg in "$@"; do
  case "$arg" in
    --bruno) run_bruno=true ;;
    *) echo "usage: scripts/release-gate.sh [--bruno]" >&2; exit 2 ;;
  esac
done

stage() { echo "[release-gate] $1"; }

env_value() {
  local key="$1" value=""
  if [ -f .env ]; then
    value="$(grep -E "^${key}=" .env | tail -n 1 | cut -d= -f2- || true)"
    value="${value%\"}"; value="${value#\"}"
    value="${value%\'}"; value="${value#\'}"
  fi
  printf '%s' "$value"
}

postgres_user="${POSTGRES_USER:-$(env_value POSTGRES_USER)}"
postgres_db="${POSTGRES_DB:-$(env_value POSTGRES_DB)}"

stage "1/4 postgres_db up"
docker compose up -d --wait postgres_db

stage "2/4 build (warnings as errors)"
DOTNET_CLI_UI_LANGUAGE=en dotnet build backend/backend.csproj --no-incremental
DOTNET_CLI_UI_LANGUAGE=en dotnet build backend/tests/EpicCoders.Tests --no-incremental

stage "3/4 full suite with Postgres tests"
if [ -z "${EPIC_CODERS_TEST_POSTGRES:-}" ]; then
  postgres_password="${POSTGRES_PASSWORD:-$(env_value POSTGRES_PASSWORD)}"
  if [ -z "$postgres_user" ] || [ -z "$postgres_password" ]; then
    echo "POSTGRES_USER / POSTGRES_PASSWORD missing (.env or environment)" >&2
    exit 1
  fi
  EPIC_CODERS_TEST_POSTGRES="Host=localhost;Port=5432;Username=${postgres_user};Password=${postgres_password}"
fi
export EPIC_CODERS_TEST_POSTGRES
dotnet test backend/tests/EpicCoders.Tests --no-build

stage "4/4 no leftover test databases"
leftover="$(docker compose exec -T postgres_db psql -U "$postgres_user" -d "$postgres_db" -tAc \
  "select count(*) from pg_database where datname like 'epic_coders_test_%'" | tr -d '[:space:]')"
if [ "$leftover" != "0" ]; then
  echo "leftover epic_coders_test_* databases: ${leftover:-unknown}" >&2
  exit 1
fi

if [ "$run_bruno" = true ]; then
  stage "bruno anonymous run"
  if ! command -v npx >/dev/null 2>&1; then
    echo "npx not found; install Node.js (the CLI runs via: npx --yes ${BRUNO_CLI})" >&2
    exit 1
  fi
  backend_port="${BACKEND_PORT:-$(env_value BACKEND_PORT)}"
  backend_url="${BACKEND_URL:-http://localhost:${backend_port:-5254}}"
  healthy=false
  for _ in $(seq 1 30); do
    if curl -fsS "${backend_url}/health" >/dev/null 2>&1; then healthy=true; break; fi
    sleep 2
  done
  if [ "$healthy" != true ]; then
    echo "backend not answering ${backend_url}/health (the gate does not start it)" >&2
    exit 1
  fi
  bruno_args=(--env Local --env-var "host=${backend_url}")
  [ -n "${BRUNO_SESSION_COOKIE:-}" ] && bruno_args+=(--env-var "sessionCookie=${BRUNO_SESSION_COOKIE}")
  [ -n "${BRUNO_ADMIN_SESSION_COOKIE:-}" ] && bruno_args+=(--env-var "adminSessionCookie=${BRUNO_ADMIN_SESSION_COOKIE}")
  (cd bruno && npx --yes "$BRUNO_CLI" run "${bruno_args[@]}")
fi

stage "green"
