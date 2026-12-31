#!/usr/bin/env bash
# Run from the repository with a virtual environment containing backend requirements-dev.txt.
# Does not use the configured application DB. Tests_pg drops tables: keep this isolated.
set -euo pipefail
cd "$(dirname "$0")/../backend"
python_bin="${PYTHON:-python3}"
export POSTGRES_PASSWORD=$("$python_bin" -c 'import secrets;print(secrets.token_hex(24))')
cid=$(docker run --rm -d -e POSTGRES_PASSWORD -e POSTGRES_DB=ql_tmp -p 127.0.0.1::5432 postgres:16-alpine)
trap 'docker stop -t 2 "$cid" >/dev/null' EXIT
port=$(docker port "$cid" 5432/tcp|head -1|cut -d: -f2)
[[ "$port" =~ ^[0-9]+$ && -n "$POSTGRES_PASSWORD" ]] || exit 1
for i in {1..60}; do if docker exec "$cid" pg_isready -h 127.0.0.1 -U postgres >/dev/null;then break;fi;sleep .3;done
docker exec "$cid" psql -U postgres -Atc 'show server_version'
export DATABASE_URL="postgresql+psycopg2://postgres:$POSTGRES_PASSWORD@127.0.0.1:$port/ql_tmp" APP_ENV=test STAFF_MFA_STORE=env STAFF_MFA_JSON='' STAFF_MFA_REQUIRED=false STAFF_MFA_KEY='' RESEND_API_KEY='' RESEND_FROM='' TWILIO_AUTH_TOKEN='' TWILIO_ACCOUNT_SID='' TWILIO_VERIFY_SERVICE_SID='' OTP_DEBUG=false
case "$*" in
  suite) QL_TEST_POSTGRES_URL="$DATABASE_URL" "$python_bin" -m pytest tests_pg -q --tb=short ;;
  workers) QL_DISPOSABLE=YES "$python_bin" -u ../tests/staff-workers.py ;;
  *) echo 'Usage: bash tests/run-staff-workers.sh workers|suite' >&2; exit 2 ;;
esac
