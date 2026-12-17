#!/usr/bin/env bash
# Recria o banco do zero a partir de supabase/migrations num Postgres local
# descartável e roda os testes de RLS (supabase/tests/rls_tests.sql).
#
# Não precisa de Docker: só dos binários do Postgres no PATH
# (Windows: `scoop install postgresql`; macOS: `brew install postgresql`).
#
# Uso: bash supabase/tests/run.sh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
PORT="${PGTEST_PORT:-54329}"
WORK="$(mktemp -d)"
DATA="$WORK/data"
PSQL=(psql -X -q -h localhost -p "$PORT" -U postgres -v ON_ERROR_STOP=1)

cleanup() {
  pg_ctl -D "$DATA" -m fast stop >/dev/null 2>&1 || true
  rm -rf "$WORK"
}
trap cleanup EXIT

initdb -D "$DATA" -U postgres -A trust -E UTF8 --locale=C >/dev/null
pg_ctl -D "$DATA" -o "-p $PORT" -l "$WORK/pg.log" -w start >/dev/null 2>&1

"${PSQL[@]}" -c "create database test;"
"${PSQL[@]}" -d test -f "$ROOT/supabase/tests/bootstrap.sql"

for f in "$ROOT"/supabase/migrations/*.sql; do
  echo "== migration $(basename "$f")"
  # supabase_vault só existe na plataforma Supabase
  status=0
  out=$(sed 's/^CREATE EXTENSION IF NOT EXISTS "supabase_vault".*/-- vault omitido no teste local/' "$f" \
    | "${PSQL[@]}" -d test --single-transaction 2>&1) || status=$?
  printf '%s\n' "$out" | grep -v "transaction in progress" || true
  # psql com ON_ERROR_STOP retorna != 0 se a migration falhou
  [ "$status" -eq 0 ] || { echo "Falha ao aplicar $(basename "$f")"; exit 1; }
done

echo "== testes de RLS (compare cada resultado com o 'esperado' do título)"
psql -X -h localhost -p "$PORT" -U postgres -d test -f "$ROOT/supabase/tests/rls_tests.sql" 2>&1 \
  | sed -E 's/^psql:[^:]*:[0-9]+: //'
