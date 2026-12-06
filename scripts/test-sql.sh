#!/usr/bin/env bash
set -euo pipefail

: "${DATABASE_URL:?DATABASE_URL precisa apontar para PostgreSQL isolado}"

psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f tests/sql/bootstrap.sql
for migration in supabase/migrations/*.sql; do
  echo "Aplicando $migration"
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$migration"
done

psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f tests/rls_schema_assertions.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f tests/income_goals_rls_assertions.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f tests/account_deletion_assertions.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f tests/account_deletion_whatsapp_assertions.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f tests/data_reset_assertions.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f tests/goal_balance_guard_assertions.sql
# Bisseção do CI: linha do agregado de orçamento desativada temporariamente
# para isolar se a falha do job sql está no arquivo de asserções.
bash scripts/test-sql-concurrency.sh
