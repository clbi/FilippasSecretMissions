#!/bin/sh
# Körs bara första gången databasen skapas. Appen får en egen roll som inte är
# superuser och bara äger sin egen databas (plan.md, säkerhet).
set -eu
psql -v ON_ERROR_STOP=1 -U postgres -v pw="$FSM_DB_PASSWORD" <<'SQL'
CREATE ROLE fsm LOGIN PASSWORD :'pw' NOSUPERUSER NOCREATEDB NOCREATEROLE;
CREATE DATABASE fsm OWNER fsm;
REVOKE ALL ON DATABASE fsm FROM PUBLIC;
SQL
psql -v ON_ERROR_STOP=1 -U postgres -d fsm <<'SQL'
REVOKE ALL ON SCHEMA public FROM PUBLIC;
ALTER SCHEMA public OWNER TO fsm;
SQL
