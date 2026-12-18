#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
if [[ -z "${DEMO_PASSWORD:-}" ]]; then
  read -rsp "Choose a new demo password (12+ characters): " DEMO_PASSWORD
  echo
fi
export DEMO_PASSWORD
psql -X -v ON_ERROR_STOP=1 -1 <<'SQL'
\getenv secret DEMO_PASSWORD
set local tempo.demo_password = :'secret';
\i seed.sql
SQL
