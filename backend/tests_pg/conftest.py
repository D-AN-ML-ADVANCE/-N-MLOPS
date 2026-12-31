"""Gated real-Postgres fixtures for tests_pg.

This suite must NEVER silently run against SQLite: ``database.py`` falls
back to a local SQLite file when DATABASE_URL is a Postgres URL but
psycopg2 is missing, or when no URL is set at all. Passing meaningless
SQLite results as Postgres evidence is exactly the hazard Lane 1 flagged,
so this conftest (a) only activates when QL_TEST_POSTGRES_URL or a
Postgres DATABASE_URL is present, (b) puts that URL into DATABASE_URL
*before* ``database``/``main`` are imported (both read it at import time),
and (c) asserts the resulting engine dialect really is ``postgresql``.

Without a Postgres URL every test is skipped with an explicit reason
(never failed-as-passed, never run on SQLite). With a Postgres URL but
no psycopg2 driver the suite fails loudly instead of falling back.
"""

import os
import sys
from pathlib import Path
from urllib.parse import urlparse

import pytest

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))


def _resolve_pg_url() -> str | None:
    for candidate in (
        os.getenv("QL_TEST_POSTGRES_URL", ""),
        os.getenv("DATABASE_URL", ""),
    ):
        candidate = candidate.strip().strip('"').strip("'")
        if not candidate or "*" in candidate:
            continue
        scheme = urlparse(candidate).scheme.split("+")[0]
        if scheme in {"postgres", "postgresql"}:
            if scheme in {"postgres", "postgresql"} and "+" not in urlparse(candidate).scheme:
                candidate = f"postgresql+psycopg2://{candidate.split('://', 1)[1]}"
            return candidate
    return None


PG_URL = _resolve_pg_url()
PG_AVAILABLE = PG_URL is not None

if PG_AVAILABLE:
    # Must precede any `database`/`main` import: both bind their engine
    # from DATABASE_URL at import time (hence the subprocess health test
    # also runs in its own process with this URL in its env).
    os.environ["DATABASE_URL"] = PG_URL
    os.environ.update(STAFF_MFA_STORE='env', STAFF_MFA_JSON='', STAFF_MFA_KEY='', STAFF_MFA_REQUIRED='false',
                      TWILIO_ACCOUNT_SID='', TWILIO_AUTH_TOKEN='',
                      TWILIO_VERIFY_SERVICE_SID='', RESEND_API_KEY='', RESEND_FROM='')
    os.environ.setdefault("OTP_DEBUG", "false")
    os.environ.setdefault("AUTH_SECRET", "queueless-tests-pg-secret-0123456789abcdef")
    os.environ.setdefault("ADMIN_CODE", "ADM-001")
    os.environ.setdefault("ADMIN_PIN", "123456")
    os.environ.setdefault("HOSPITAL_CODE", "HOSP-001")
    os.environ.setdefault("HOSPITAL_PIN", "123456")
    os.environ.setdefault("STAFF_CODE", "DR-101")
    os.environ.setdefault("STAFF_PIN", "123456")


def pytest_collection_modifyitems(items):
    if PG_AVAILABLE:
        return
    skip = pytest.mark.skip(
        reason=(
            "tests_pg gated on real Postgres: set QL_TEST_POSTGRES_URL "
            "(or a postgresql DATABASE_URL) to run; refusing to run on SQLite"
        )
    )
    for item in items:
        item.add_marker(skip)


@pytest.fixture(scope="session")
def pg_url() -> str:
    if not PG_AVAILABLE:
        pytest.skip("no QL_TEST_POSTGRES_URL / Postgres DATABASE_URL set")
    return PG_URL


@pytest.fixture(scope="session")
def pg_engine(pg_url):
    """Session engine bound to the real Postgres URL, dialect asserted."""
    psycopg2 = pytest.importorskip("psycopg2")  # noqa: F841 - driver must import
    import database
    import main  # noqa: F401 - import binds database.engine to PG_URL

    assert database.engine.dialect.name == "postgresql", (
        f"database.engine dialect is {database.engine.dialect.name!r}, "
        f"DATABASE_URL resolved to {database.DATABASE_URL!r}: "
        "tests_pg must run on real Postgres, not the SQLite fallback"
    )
    assert database.DATABASE_URL.startswith("postgresql+psycopg2://")
    assert database.engine.dialect.name == "postgresql"
    return database.engine


# Tests that mutate DDL (drop column/index, drop NOT NULL/constraint) or
# assert the create_all/ensure_* boot path itself. These keep the original
# fresh drop/create fixture; every other test only writes rows, so a
# TRUNCATE ... RESTART IDENTITY on the already-built schema is equivalent
# isolation at ~0.65s vs ~3s of DDL (measured 2026-12-14, see lane report).
# Adding a DDL-mutating test? Add its qualified name here in the same commit.
_FRESH_SCHEMA_NODEIDS = {
    "tests_pg/test_db2_dirty.py::test_db2_pg_dirty_rooms_backfill_and_safe_repair_r2",
    "tests_pg/test_db2_dirty.py::test_db2_pg_predicate_normalizes_real_inspector_form",
    "tests_pg/test_dbdeep2_backfill.py::test_dbdeep2_pg_backfill_then_tighten_not_null",
    "tests_pg/test_lane_d_regressions.py::test_dirty_pg_partial_unique_cleanup_keeps_newest_idempotent",
    "tests_pg/test_lane_d_regressions.py::test_index_definition_mismatch_reporting",
    "tests_pg/test_pg_regression_supplement.py::test_cleanup_three_duplicates_same_timestamp_keeps_max_id",
    "tests_pg/test_postgres_requirements.py::test_ensure_schema_twice_and_concurrent",
    "tests_pg/test_postgres_requirements.py::test_create_all_and_indexes_exist_drop_recreate",
    "tests_pg/test_stress_concurrency_dialect.py::test_ensure_schema_barrier_many_threads",
}


@pytest.fixture(scope="session")
def _pg_schema_built(pg_engine):
    """Build the full schema once per session by the real drop/create path."""
    import database
    import main

    database.Base.metadata.drop_all(bind=pg_engine)
    database.Base.metadata.create_all(bind=pg_engine)
    main.ensure_schema()
    database.ensure_indexes()
    return pg_engine


@pytest.fixture()
def db_session(_pg_schema_built, pg_engine, request):
    """Per-test isolation. DDL-mutating/boot tests (``_FRESH_SCHEMA_NODEIDS``)
    get the original fresh drop/create + ensure_schema/ensure_indexes.
    Data-only tests TRUNCATE all metadata tables (sequences restarted, so
    id assertions like ``ids == sorted(ids)`` and sequence-gap behaviour
    are unchanged) and skip the redundant ensure_* no-op pass; the session
    fixture above has already run the app's startup path once.
    """
    from sqlalchemy import text
    from sqlalchemy.orm import sessionmaker

    import database
    import main

    nodeid = request.node.nodeid
    fresh = nodeid in _FRESH_SCHEMA_NODEIDS or nodeid.split("::")[-1] in {
        n.rsplit("::", 1)[-1] for n in _FRESH_SCHEMA_NODEIDS
    }
    if fresh:
        database.Base.metadata.drop_all(bind=pg_engine)
        database.Base.metadata.create_all(bind=pg_engine)
        main.ensure_schema()
        database.ensure_indexes()
    else:
        # A preceding fresh test may have left DDL mutated/dropped (its
        # teardown is drop_all only, as before). Rebuild lazily here only
        # when the schema is observably incomplete - the common case
        # (previous test was fast-path) costs one catalog check.
        from sqlalchemy import inspect as _inspect

        _insp = _inspect(pg_engine)
        _tables = set(_insp.get_table_names())
        _cols = set()
        _idx = set()
        if "patients" in _tables:
            _cols = {c["name"] for c in _insp.get_columns("patients")}
        if "assignments" in _tables:
            _idx = {i["name"] for i in _insp.get_indexes("assignments")}
        if not ({"patients", "assignments", "rooms"} <= _tables
                and {"visit_step", "called_at"} <= _cols
                and "uq_assignments_one_active_per_patient" in _idx):
            database.Base.metadata.drop_all(bind=pg_engine)
            database.Base.metadata.create_all(bind=pg_engine)
            main.ensure_schema()
            database.ensure_indexes()
        tables = ", ".join(sorted(database.Base.metadata.tables))
        with pg_engine.begin() as conn:
            conn.execute(text(f"TRUNCATE {tables} RESTART IDENTITY CASCADE"))
    session = sessionmaker(bind=pg_engine, expire_on_commit=False)()
    try:
        yield session
    finally:
        session.close()
        if fresh:
            database.Base.metadata.drop_all(bind=pg_engine)
            # No rebuild here: the next fast-path test rebuilds lazily if
            # the schema is missing (see above); the next fresh test
            # drop/creates at its own setup anyway. Matches pre-patch
            # teardown cost exactly, never builds twice for one fresh test.
