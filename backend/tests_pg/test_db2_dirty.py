"""DB-2 gated PG regressions: dirty old DB on real Postgres.

Skipped explicitly without QL_TEST_POSTGRES_URL (see conftest); never SQLite.
Covers: rooms column backfill via ensure_missing_columns, wrong same-name
indexes (intake wrong-column stays mismatch; R2 wrong-definition on correct
columns is cleanup-then-safe-repaired), non-canonical status casing in
doctor_report, and predicate normalization against the real PG inspector.
"""

from unittest import mock

import pytest
from sqlalchemy import inspect, text

import database


def test_db2_pg_dirty_rooms_backfill_and_safe_repair_r2(db_session, pg_engine):
    assert pg_engine.dialect.name == "postgresql"
    # Plant old rooms shape: drop twin cols ensure_schema(main) would miss.
    with pg_engine.begin() as conn:
        # Simulate a pre-DB4 DB: casing variants cannot be planted while
        # the vocab check exists; a genuinely old DB would not have it.
        conn.execute(text("ALTER TABLE assignments DROP CONSTRAINT IF EXISTS ck_assignments_status_vocab"))
        for col in ("map_x", "map_y", "is_active", "created_at"):
            conn.execute(text(f"ALTER TABLE rooms DROP COLUMN IF EXISTS {col}"))
        conn.execute(text("DROP INDEX IF EXISTS uq_assignments_one_active_per_patient"))
        conn.execute(text(
            "CREATE INDEX uq_assignments_one_active_per_patient ON assignments(patient_id)"
        ))  # wrong: non-unique, no predicate; right column
        conn.execute(text(
            "CREATE INDEX uq_patients_intake_key_wrong ON patients(phone)"))
        conn.execute(text("DROP INDEX IF EXISTS uq_patients_intake_key"))
        conn.execute(text("CREATE INDEX uq_patients_intake_key ON patients(phone)"))
        # DB-DEEP2 L3: priority/created_at are NOT NULL in current metadata;
        # supply them so this INSERT fails only for its intended reasons.
        conn.execute(text(
            "INSERT INTO patients (name, age, phone, department, token_number, status, priority, created_at) "
            "VALUES ('DB2', 40, '9000000080', 'general', 80, 'waiting', 'regular', '2026-01-01 09:00:00'),"
            "       ('DB2B', 41, '9000000081', 'general', 81, 'waiting', 'regular', '2026-01-01 09:00:00')"))
        conn.execute(text(
            "INSERT INTO rooms (id, code, name, department_code) "
            "VALUES (9001, 'DB2R1', 'DB2 Room', 'general') ON CONFLICT (id) DO NOTHING"))
        conn.execute(text(
            "INSERT INTO assignments (patient_id, room_id, status, assigned_at) "
            "SELECT p.id, 9001, 'active', '2026-01-01 09:00:00' FROM patients p WHERE p.phone='9000000080'"))
        conn.execute(text(
            "INSERT INTO assignments (patient_id, room_id, status, assigned_at) "
            "SELECT p.id, 9001, 'Active', '2026-01-01 10:00:00' FROM patients p WHERE p.phone='9000000080'"))

    with mock.patch.object(database, "engine", pg_engine):
        database.ensure_indexes()
        database.ensure_indexes()  # idempotent

    room_cols = {c["name"] for c in inspect(pg_engine).get_columns("rooms")}
    assert {"map_x", "map_y", "is_active", "created_at"} <= room_cols
    assert pg_engine.connect().execute(
        text("SELECT COUNT(*) FROM rooms WHERE is_active IS NULL")).scalar() == 0

    crit = database.verify_critical_indexes(bind=pg_engine)
    # R2: correct column + cleanup makes data satisfy invariant -> repaired ok.
    assert crit["uq_assignments_one_active_per_patient"]["status"] == "ok", crit
    # intake squatter on wrong column: must remain mismatch, never dropped.
    assert crit["uq_patients_intake_key"]["status"] == "mismatch"
    live = {i["name"]: i for i in inspect(pg_engine).get_indexes("patients")}
    assert live["uq_patients_intake_key"]["column_names"] == ["phone"]

    doc = database.doctor_report(bind=pg_engine)
    assert doc["noncanonical_active_statuses"] == [{"status": "Active", "count": 1}]
    # Note: the vocab check is intentionally NOT restored here -- the
    # db_session fixture drop_all/create_all per test rebuilds schema, and
    # this case documents pre-check DB behaviour. On a DB WITH the check,
    # new casing-variant rows are rejected at insert (covered by DB-4 tests).
    assert {"room_id": 9001} in doc["rooms_missing_room_state"]
    assert doc["null_created_at_patients"] == 0


def test_db2_pg_predicate_normalizes_real_inspector_form(db_session, pg_engine):
    live = next(
        i for i in inspect(pg_engine).get_indexes("assignments")
        if i["name"] == "uq_assignments_one_active_per_patient"
    )
    crit = database.verify_critical_indexes(bind=pg_engine)
    assert crit["uq_assignments_one_active_per_patient"] == {"status": "ok", "problems": []}, (
        crit, live)
