#!/usr/bin/env bash
# Applies all migrations + seed to a throwaway local Postgres and runs RLS tests.
# Needs postgres binaries (initdb, pg_ctl, psql) on PATH or in /usr/lib/postgresql/*/bin.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
BIN="$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | tail -1 || true)"; export PATH="$BIN:$PATH"
DATA="$(mktemp -d)"; PORT=54329
trap 'pg_ctl -D "$DATA" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$DATA"' EXIT
initdb -D "$DATA" -U postgres -A trust >/dev/null
pg_ctl -D "$DATA" -o "-p $PORT -k $DATA -c listen_addresses=''" -l "$DATA/log" start >/dev/null
P="psql -h $DATA -p $PORT -U postgres -v ON_ERROR_STOP=1 -q"
$P -c "create database tryme"
$P -d tryme -f "$ROOT/supabase/tests/supabase_stubs.sql"
for f in "$ROOT"/supabase/migrations/*.sql; do echo "apply $(basename "$f")"; $P -d tryme -f "$f"; done
$P -d tryme -f "$ROOT/supabase/seed.sql"
$P -d tryme -f "$ROOT/supabase/tests/rls_test.sql" 2>&1 | sed 's/^psql:[^ ]* NOTICE:  /  /'
