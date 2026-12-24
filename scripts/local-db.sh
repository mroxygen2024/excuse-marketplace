#!/usr/bin/env bash
# Private PostgreSQL cluster for development, stored in ./.data (no sudo needed).
set -euo pipefail
cd "$(dirname "$0")/.."
PGBIN="${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin | sort -V | head -1)}"
PORT="${PGPORT_LOCAL:-5433}"
DIR="$PWD/.data/pg"
if [ "${1:-start}" = "stop" ]; then "$PGBIN/pg_ctl" -D "$DIR" stop; exit; fi
if [ ! -f "$DIR/PG_VERSION" ]; then
  mkdir -p .data
  (umask 077; head -c 24 /dev/urandom | od -An -tx1 | tr -d ' \n' > .data/pgpassword)
  "$PGBIN/initdb" -D "$DIR" -U excuse --auth=scram-sha-256 --pwfile=.data/pgpassword -E UTF8 >/dev/null
fi
"$PGBIN/pg_ctl" -D "$DIR" status >/dev/null || "$PGBIN/pg_ctl" -D "$DIR" -l .data/pg.log -o "-p $PORT -k /tmp -h 127.0.0.1" start
for db in excuse_dev excuse_test; do
  PGPASSWORD="$(cat .data/pgpassword)" "$PGBIN/createdb" -h 127.0.0.1 -p "$PORT" -U excuse "$db" 2>/dev/null || true
done
echo "DATABASE_URL=postgresql://excuse:<password in .data/pgpassword>@127.0.0.1:$PORT/excuse_dev"
