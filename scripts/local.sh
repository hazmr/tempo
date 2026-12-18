#!/usr/bin/env bash
# Route commands exclusively to this repository's loopback Supabase stack.
set -euo pipefail
cd "$(dirname "$0")/.."
status=$(node_modules/.bin/supabase status -o env)
field() { printf '%s\n' "$status" | sed -n "s/^$1=\"\(.*\)\"$/\1/p"; }
url=$(field API_URL)
key=$(field PUBLISHABLE_KEY)
if [[ -z "$key" ]]; then key=$(field ANON_KEY); fi
[[ "$url" == http://127.0.0.1:54321 && -n "$key" ]] || { echo 'Start the local Supabase stack first.' >&2; exit 1; }
case "$1" in
  seed|sql)
    export PGUSER=postgres PGDATABASE=postgres PGHOST=127.0.0.1 PGPORT=54322
    PGPASSWORD=$(field DB_URL | cut -d@ -f1 | cut -d: -f3)
    export PGPASSWORD
    if [[ "$1" == seed ]]; then exec bash supabase/seed.sh; fi
    exec psql -X -v ON_ERROR_STOP=1 -f supabase/check.sql ;;
  backend) export SUPABASE_URL="$url" SUPABASE_PUBLISHABLE_KEY="$key"; exec npm --prefix backend run dev ;;
  dashboard) export VITE_API_URL=http://localhost:3001 VITE_SUPABASE_URL="$url" VITE_SUPABASE_PUBLISHABLE_KEY="$key"; exec npm --prefix dashboard run dev ;;
  *) echo "Usage: $0 seed|sql|backend|dashboard"; exit 1 ;;
esac
