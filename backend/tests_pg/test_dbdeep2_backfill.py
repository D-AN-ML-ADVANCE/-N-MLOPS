"""DB-DEEP2 Lane 3 gated PG: dirty legacy NULLs -> backfill -> SET NOT NULL.

Skipped explicitly without QL_TEST_POSTGRES_URL (see conftest); never SQLite.
"""

from unittest import mock

import pytest
from sqlalchemy import inspect, text

import database


def test_dbdeep2_pg_backfill_then_tighten_not_null(db_session, pg_engine):
    assert pg_engine.dialect.name == "postgresql"
    # Simulate a pre-DEEP2 DB: drop the NOT NULLs the new metadata adds.
    with pg_engine.begin() as conn:
        for table, col in (
            ("patients", "status"), ("patients", "priority"),
            ("patients", "created_at"), ("departments", "is_active"),
            ("users", "is_active"), ("doctors", "is_available"),
            ("opd_schedules", "is_active"), ("rooms", "is_active"),
        ):
            conn.execute(text(
                f"ALTER TABLE {table} ALTER COLUMN {col} DROP NOT NULL"))
        conn.execute(text(
            "INSERT INTO patients (name,age,phone,department,token_number,status,priority,created_at)"
            " VALUES ('Deep2',40,'9000000095','general',95,NULL,NULL,NULL)"))
        conn.execute(text(
            "INSERT INTO departments (code,name,is_active)"
            " VALUES ('deep2dept','Deep2 Dept',NULL) ON CONFLICT (code) DO NOTHING"))
        conn.execute(text(
            "INSERT INTO users (employee_code,pin_hash,role,name,is_active)"
            " VALUES ('DEEP2-1','h','admin','Deep2',NULL)"
            " ON CONFLICT (employee_code) DO NOTHING"))
        did = conn.execute(text(
            "SELECT id FROM departments WHERE code='deep2dept'")).scalar()
        conn.execute(text(
            "INSERT INTO doctors (name,room_number,is_available,department_id)"
            " VALUES ('Deep2 Doc','Room D2',NULL,:did)"), {"did": did})
        conn.execute(text(
            "INSERT INTO opd_schedules (department_id,doctor_id,timing,is_active)"
            " SELECT :did, id, '9 AM - 5 PM', NULL FROM doctors WHERE name='Deep2 Doc'",
        ), {"did": did})
        conn.execute(text(
            "INSERT INTO rooms (id,code,name,is_active)"
            " VALUES (9002,'D2R1','Deep2 Room',NULL) ON CONFLICT (id) DO NOTHING"))
        # Orphan staff assignment (no users row 999999) + a valid one.
        # Drop the new FK first: on a genuinely old DB it would not exist.
        conn.execute(text(
            "ALTER TABLE room_staff_assignments DROP CONSTRAINT IF EXISTS "
            "room_staff_assignments_user_id_fkey"))
        uid = conn.execute(text(
            "SELECT id FROM users WHERE employee_code='DEEP2-1'")).scalar()
        conn.execute(text(
            "INSERT INTO room_staff_assignments (room_id,user_id,created_at)"
            " VALUES (9002,999999,'2026-01-01 09:00:00')"))
        conn.execute(text(
            "INSERT INTO room_staff_assignments (room_id,user_id,created_at)"
            " VALUES (9002,:uid,'2026-01-01 09:00:00')"), {"uid": uid})

    doc = database.doctor_report(bind=pg_engine)
    assert doc["null_counts"]["patients.status"] == 1
    assert doc["null_counts"]["patients.priority"] == 1
    assert doc["null_counts"]["patients.created_at"] == 1
    assert doc["null_counts"]["departments.is_active"] >= 1
    assert doc["orphan_room_staff_assignments"] == [
        {"id": doc["orphan_room_staff_assignments"][0]["id"], "user_id": 999999}]
    assert {"room_id": 9002} in doc["rooms_missing_room_state"]

    changed = database.backfill_null_markers(bind=pg_engine)
    assert changed["patients.status"] == 1
    assert changed["patients.priority"] == 1
    assert changed["patients.created_at"] == 1
    assert database.backfill_null_markers(bind=pg_engine) == {}  # idempotent

    with mock.patch.object(database, "engine", pg_engine):
        database.ensure_indexes()
        database.ensure_indexes()  # tighten is idempotent too

    cols = {c["name"]: c for c in inspect(pg_engine).get_columns("patients")}
    assert cols["status"]["nullable"] is False
    assert cols["priority"]["nullable"] is False
    assert cols["created_at"]["nullable"] is False
    dept_cols = {c["name"]: c for c in inspect(pg_engine).get_columns("departments")}
    assert dept_cols["is_active"]["nullable"] is False

    doc2 = database.doctor_report(bind=pg_engine)
    assert doc2["null_counts"] == {}
    assert doc2["null_created_at_patients"] == 0
    # Orphan is REPORTED, never auto-deleted/backfilled.
    assert doc2["orphan_room_staff_assignments"][0]["user_id"] == 999999

    # Re-tightening on an already-tight schema is a no-op status, not an error.
    again = database.tighten_not_null_columns(bind=pg_engine)
    assert again["patients.status"] == "already_not_null"
