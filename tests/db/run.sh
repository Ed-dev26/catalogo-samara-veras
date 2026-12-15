#!/usr/bin/env bash
# Testa as migrações num PostgreSQL 16 descartável (porta 54329).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
BIN=/usr/lib/postgresql/16/bin
D="$(mktemp -d)"; chmod 777 "$D"
AS=""; [ "$(id -u)" = 0 ] && AS="runuser -u postgres --"
PSQL="$AS $BIN/psql -h $D -p 54329 -d postgres -X -q -v ON_ERROR_STOP=1"
cleanup(){ $AS $BIN/pg_ctl -D "$D/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$D"; }
trap cleanup EXIT
$AS $BIN/initdb -D "$D/data" -U postgres >/dev/null
$AS $BIN/pg_ctl -D "$D/data" -o "-p 54329 -k $D -c listen_addresses=''" -w start >/dev/null
# imita o Supabase: papéis e privilégios padrão do schema public
$PSQL -c "create role anon nologin; create role authenticated nologin;
  grant usage on schema public to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant all on functions to anon, authenticated;"
for f in "$ROOT"/supabase/0*.sql "$ROOT"/tests/db/test_reservas.sql; do $PSQL -f "$f"; done
# concorrência real: duas sessões tentam o mesmo horário ao mesmo tempo
SLOT=$($PSQL -At -c "select t_slot(t_dia(2), '15:00')")
try(){ $PSQL -At -c "begin; select id from criar_reserva('limpeza','$SLOT','Cliente $1','9899000000$1'); select pg_sleep(1); commit;" >/dev/null 2>"$D/err$1" && echo ok || echo erro; }
try 1 > "$D/r1" & try 2 > "$D/r2" & wait
OKS=$(cat "$D/r1" "$D/r2" | grep -c '^ok$' || true)
grep -h HORARIO_INDISPONIVEL "$D"/err1 "$D"/err2 >/dev/null || { echo "concorrência: erro esperado ausente"; exit 1; }
[ "$OKS" = 1 ] || { echo "concorrência: $OKS reservas aceitas (esperado 1)"; exit 1; }
echo "DB TESTS OK"
