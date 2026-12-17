#!/usr/bin/env bash
# Recria o banco do zero a partir de supabase/migrations num Postgres local
# descartável e roda os testes de RLS (supabase/tests/rls_tests.sql).
#
# A saída é comparada com supabase/tests/rls_tests.expected: qualquer diferença
# reprova (exit 1). Depois de mudar um teste de propósito, revise a saída e
# regrave o esperado com:  bash supabase/tests/run.sh --update
#
# Não precisa de Docker: só dos binários do Postgres no PATH
# (Windows: `scoop install postgresql`; macOS: `brew install postgresql`).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
PORT="${PGTEST_PORT:-54329}"
WORK="$(mktemp -d)"
DATA="$WORK/data"
EXPECTED="$ROOT/supabase/tests/rls_tests.expected"
PSQL=(psql -X -q -h localhost -p "$PORT" -U postgres -v ON_ERROR_STOP=1)

cleanup() {
  pg_ctl -D "$DATA" -m fast stop >/dev/null 2>&1 || true
  rm -rf "$WORK"
}
trap cleanup EXIT

initdb -D "$DATA" -U postgres -A trust -E UTF8 --locale=C >/dev/null
# fora do Windows o socket vai para a pasta temporária (no CI /var/run/postgresql não é gravável)
PGOPTS="-p $PORT"
case "$(uname -s)" in Linux|Darwin) PGOPTS="$PGOPTS -k $WORK" ;; esac
pg_ctl -D "$DATA" -o "$PGOPTS" -l "$WORK/pg.log" -w start >/dev/null 2>&1 || { cat "$WORK/pg.log"; exit 1; }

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

echo "== testes de RLS"
LC_MESSAGES=C PGOPTIONS="-c lc_messages=C" \
  psql -X -h localhost -p "$PORT" -U postgres -d test -f "$ROOT/supabase/tests/rls_tests.sql" 2>&1 \
  | sed -E 's/^psql:.*rls_tests[.]sql:[0-9]+: //' | tr -d '\r' > "$WORK/actual.txt"

if [ "${1:-}" = "--update" ]; then
  cp "$WORK/actual.txt" "$EXPECTED"
  echo "Esperado regravado em supabase/tests/rls_tests.expected — revise o diff antes de commitar."
  exit 0
fi

if diff -u "$EXPECTED" "$WORK/actual.txt"; then
  echo "OK: todos os cenários de RLS bateram com o esperado."
else
  echo "FALHA: a saída dos testes de RLS mudou (diff acima)."
  exit 1
fi
