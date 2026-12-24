#!/bin/bash
set -euo pipefail

PGDATA=/var/lib/postgresql/data
PGBIN=/usr/lib/postgresql/17/bin
SECRET_FILE=/var/lib/teatime/secrets.env
SQL_DIR=/sql

mkdir -p /var/lib/teatime "$PGDATA"
chown postgres:postgres "$PGDATA"
chown postgres:postgres /var/lib/teatime

if [ ! -f "$SECRET_FILE" ]; then
  umask 077
  {
    echo "EGRESS_AUTH=$(node -e "process.stdout.write(require('crypto').randomBytes(24).toString('hex'))")"
    echo "EGRESS_SEAL_SECRET=$(node -e "process.stdout.write(require('crypto').randomBytes(32).toString('hex'))")"
    echo "POSTGRES_PASSWORD=$(node -e "process.stdout.write(require('crypto').randomBytes(24).toString('hex'))")"
  } > "$SECRET_FILE"
  chown postgres:postgres "$SECRET_FILE"
  chmod 600 "$SECRET_FILE"
  echo "Teatime stored new secrets in this data volume. Keep the volume. Replacing it makes saved school keys unreadable."
fi

load_if_empty() {
  local name="$1"
  if [ -n "${!name:-}" ]; then
    return
  fi
  local value
  value="$(grep "^${name}=" "$SECRET_FILE" | head -n 1 | cut -d= -f2-)"
  export "${name}=${value}"
}

load_if_empty EGRESS_AUTH
load_if_empty EGRESS_SEAL_SECRET
load_if_empty POSTGRES_PASSWORD

if [ ! -s "$PGDATA/PG_VERSION" ]; then
  pwfile="$(mktemp)"
  printf "%s" "$POSTGRES_PASSWORD" > "$pwfile"
  chown postgres:postgres "$pwfile"
  chmod 600 "$pwfile"
  su postgres -c "$PGBIN/initdb -D $PGDATA --username=teatime --pwfile=$pwfile --auth-local=trust --auth-host=scram-sha-256"
  rm -f "$pwfile"
fi

su postgres -c "$PGBIN/pg_ctl -D $PGDATA -w -o '-c listen_addresses=127.0.0.1' start"

export PGPASSWORD="$POSTGRES_PASSWORD"
until "$PGBIN/pg_isready" -h 127.0.0.1 -U teatime -d postgres >/dev/null 2>&1; do
  sleep 0.2
done

exists="$(psql -h 127.0.0.1 -U teatime -d postgres -tA -c "SELECT 1 FROM pg_database WHERE datname = 'teatime'")"
if [ "$exists" != "1" ]; then
  psql -h 127.0.0.1 -U teatime -d postgres -v ON_ERROR_STOP=1 -c "CREATE DATABASE teatime OWNER teatime"
fi

psql -h 127.0.0.1 -U teatime -d teatime -v ON_ERROR_STOP=1 -c \
  "CREATE TABLE IF NOT EXISTS schema_migrations (filename text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now());"

for file in $(ls "$SQL_DIR"/*.sql | sort); do
  base="$(basename "$file")"
  already="$(psql -h 127.0.0.1 -U teatime -d teatime -tA -c "SELECT 1 FROM schema_migrations WHERE filename = '${base}'")"
  if [ "$already" = "1" ]; then
    continue
  fi
  psql -h 127.0.0.1 -U teatime -d teatime -v ON_ERROR_STOP=1 -f "$file"
  psql -h 127.0.0.1 -U teatime -d teatime -v ON_ERROR_STOP=1 -c \
    "INSERT INTO schema_migrations (filename) VALUES ('${base}')"
  echo "Applied ${base}"
done

export DATABASE_URL="postgres://teatime:${POSTGRES_PASSWORD}@127.0.0.1:5432/teatime"
export EGRESS_ORIGIN="${EGRESS_ORIGIN:-http://127.0.0.1:3001}"
export BIND_HOST=127.0.0.1
export PORT=3001
export BILLING_ENABLED="${BILLING_ENABLED:-false}"
export APP_ORIGIN="${APP_ORIGIN:-http://localhost:3000}"
export NODE_ENV=production

node --experimental-strip-types /opt/teatime/egress/src/index.ts &
egress_pid=$!

gateway_pid=""
if [ "${DEPLOYMENT_MODE:-central}" != "local" ]; then
  node --experimental-strip-types /opt/teatime/share/gateway.ts &
  gateway_pid=$!
fi

cd /opt/teatime/web
if [ -f apps/web/server.js ]; then
  cd apps/web
fi
export HOSTNAME=0.0.0.0
export PORT=3000
node server.js &
web_pid=$!

reporter_pid=""
share_pid=""
tunnel_pid=""
if [ "${DEPLOYMENT_MODE:-}" = "local" ]; then
  node --experimental-strip-types /opt/teatime/reporter/index.ts &
  reporter_pid=$!
  node --experimental-strip-types /opt/teatime/share/local-runtime.ts &
  share_pid=$!
  node --experimental-strip-types /opt/teatime/share/tunnel-client.ts &
  tunnel_pid=$!
fi

stop_all() {
  if [ -n "${reporter_pid:-}" ]; then
    kill "$reporter_pid" >/dev/null 2>&1 || true
  fi
  if [ -n "${share_pid:-}" ]; then
    kill "$share_pid" >/dev/null 2>&1 || true
  fi
  if [ -n "${tunnel_pid:-}" ]; then
    kill "$tunnel_pid" >/dev/null 2>&1 || true
  fi
  if [ -n "${gateway_pid:-}" ]; then
    kill "$gateway_pid" >/dev/null 2>&1 || true
  fi
  kill "$web_pid" "$egress_pid" >/dev/null 2>&1 || true
  su postgres -c "$PGBIN/pg_ctl -D $PGDATA -w -m fast stop" >/dev/null 2>&1 || true
}

trap 'stop_all; exit 0' TERM INT

set +e
wait -n "$web_pid" "$egress_pid"
status=$?
set -e
stop_all
exit "$status"
