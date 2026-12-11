#!/usr/bin/env bash
set -euo pipefail

psql -X -U postgres -d postgres -v ON_ERROR_STOP=1 <<'SQL'
\getenv app_user SONATAFLOW_USER
\getenv app_password SONATAFLOW_PASSWORD
SELECT NOT EXISTS (
    SELECT 1 FROM pg_database
    WHERE datname = 'sonataflow' AND pg_get_userbyid(datdba) <> :'app_user'
) AS ownership_matches
\gset
\if :ownership_matches
\else
  \echo 'The sonataflow database is owned by another role.'
  SELECT 1/0;
\endif
SELECT format('CREATE ROLE %I LOGIN PASSWORD %L', :'app_user', :'app_password')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'app_user')
\gexec
SELECT format('CREATE DATABASE sonataflow OWNER %I', :'app_user')
WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = 'sonataflow')
\gexec
SQL

PGPASSWORD="$SONATAFLOW_PASSWORD" psql -X   -U "$SONATAFLOW_USER" -d sonataflow -v ON_ERROR_STOP=1 -Atc "SELECT current_database()"
