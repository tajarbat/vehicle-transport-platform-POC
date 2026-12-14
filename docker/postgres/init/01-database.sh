#!/bin/sh
# Runs once, when the PostgreSQL data volume is first initialised.
# Schema objects are owned by Prisma migrations (db-init service); this only
# sets database-level defaults.
set -eu

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<-EOSQL
  ALTER DATABASE "$POSTGRES_DB" SET timezone TO 'UTC';
  ALTER DATABASE "$POSTGRES_DB" SET statement_timeout TO '30s';
  ALTER DATABASE "$POSTGRES_DB" SET idle_in_transaction_session_timeout TO '60s';
EOSQL

echo "Database \"$POSTGRES_DB\" initialised (timezone UTC, statement timeouts)."
