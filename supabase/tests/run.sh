#!/usr/bin/env bash
# Прогоняет миграции и проверки правил доступа на временном Postgres (без Supabase).
set -euo pipefail
cd "$(dirname "$0")/../.."
DB=helpers_test
psql -q -c "drop database if exists $DB" -c "create database $DB" >/dev/null
for f in supabase/tests/stub_supabase.sql supabase/migrations/*.sql supabase/seed.sql supabase/tests/rls_test.sql; do
  psql -q -v ON_ERROR_STOP=1 -d $DB -f "$f"
done
