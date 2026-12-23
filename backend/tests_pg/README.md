# tests_pg — gated real-Postgres suite

Separate from the SQLite suite in `tests/`. Never runs the full suite on
Postgres; covers only the dialect-sensitive paths from
`docs/handoff/DEEP-RESEARCH-SYNTHESIS-2026-12-14.md` Lane 1:
`ensure_schema` (twice/concurrent), `create_all`+indexes (exist/drop/recreate),
FK violation, unique intake/idempotency with many NULLs, concurrent
room-version CAS (exactly one of two separate sessions wins), child-first
purge, and `/live`+`/health`+`/ready` on real PG (subprocess, because
`database.py` binds its engine from `DATABASE_URL` at import time).
Supplemental gap-fill cases live in `test_pg_regression_supplement.py`
(FOR UPDATE/NOWAIT, MVCC reader visibility, ILIKE, shift/day-window
boundaries, 3-duplicate cleanup tie-break, tx atomicity, FK delete
restriction, sequence gaps, VARCHAR length, '' idempotency key).

## Gate

Without `QL_TEST_POSTGRES_URL` (or a Postgres `DATABASE_URL`) every test is
**skipped with an explicit reason** — the suite refuses to run on the
SQLite fallback in `database.py`. With a PG URL but no `psycopg2` driver it
fails loudly. The `pg_engine` fixture asserts
`engine.dialect.name == "postgresql"` and that `psycopg2` imports.

## Run locally (disposable Docker Postgres)

```bash
cd backend
docker run --rm -d --name ql-pg-test -e POSTGRES_USER=test \
  -e POSTGRES_PASSWORD=test -e POSTGRES_DB=test -p 5433:5432 postgres:16-alpine
# wait until healthy: docker exec ql-pg-test pg_isready -U test

# if psycopg2 is missing on this box (see BACKEND-DB-DEPLOY-RESULTS):
#   python3 -m pip install --target /tmp/ql-psycopg2-test psycopg2-binary==2.9.10

QL_TEST_POSTGRES_URL=postgresql+psycopg2://test:test@127.0.0.1:5433/test \
PYTHONPATH=/tmp/ql-psycopg2-test:$PYTHONPATH \
python3 -m pytest tests_pg -q

docker rm -f ql-pg-test
```

Each test drop/create-all's the schema, so point this only at a disposable
test database. Do not point it at a shared/production database.

## CI

Separate `python-postgres` job in `.github/workflows/ci.yml` (postgres:16
service, backend-path gated like `python-test`, 10 min timeout, runs only
`tests_pg`). Wired into `ci-gate` (2026-12-14) with the same semantics as
the other path-gated jobs: `skipped` when backend paths did not change
passes the gate; `failure`/`cancelled` fails it. The job installs
`requirements-ci.txt` plus `requirements.txt` + `requirements-dev.txt`
(runtime packages are not in the hash-locked CI file alone).
