"""Lane 1 required Postgres cases (DEEP-RESEARCH-SYNTHESIS-2026-12-14).

Direct engine/session/helper tests against real Postgres: schema boot,
indexes, FK/unique semantics, purge, and the room-version CAS with two
independent sessions. The /live+/health+/ready case runs in a subprocess
because database.py binds its engine from DATABASE_URL at import time.
"""

import os
import subprocess
import sys
import textwrap
import threading
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
from sqlalchemy import inspect, text
from sqlalchemy.exc import IntegrityError

import database
import main
from models.patient import Patient
from models.room_twin import Assignment, ClinicalStep, Room, RoomEvent, RoomState
from rooms_api import _bump_room_version

BACKEND_DIR = Path(__file__).resolve().parent.parent


def _patient(**kw):
    defaults = dict(
        name="PG Test", age=30, phone="9000000010", department="general",
        token_number=1, status="waiting", priority="regular",
    )
    defaults.update(kw)
    return Patient(**defaults)


def _room(code="PG101"):
    return Room(code=code, name="PG Room", department_code="general", is_active=True)


# ---------------------------------------------------------------- ensure_schema

def test_ensure_schema_twice_and_concurrent(db_session, pg_engine):
    """Repeated + concurrent ensure_schema() must not crash boot (PG DDL
    is transactional; a duplicate-column race must be absorbed)."""
    main.ensure_schema()
    main.ensure_schema()

    # Simulate a pre-migration DB: drop a column, then race two callers.
    with pg_engine.begin() as conn:
        conn.execute(text("ALTER TABLE patients DROP COLUMN IF EXISTS visit_step"))
    errors = []

    def _run():
        try:
            main.ensure_schema()
        except Exception as exc:  # noqa: BLE001 - collected and asserted below
            errors.append(exc)

    threads = [threading.Thread(target=_run) for _ in range(2)]
    for t in threads:
        t.start()
    for t in threads:
        t.join(timeout=30)
    assert not errors, f"concurrent ensure_schema failed: {errors!r}"
    cols = {c["name"] for c in inspect(pg_engine).get_columns("patients")}
    assert {"created_at", "intake_key", "called_at", "visit_step"} <= cols
    main.ensure_schema()  # still idempotent afterwards


def test_create_all_and_indexes_exist_drop_recreate(db_session, pg_engine):
    inspector = inspect(pg_engine)
    tables = set(inspector.get_table_names())
    assert {"patients", "rooms", "assignments", "room_events", "clinical_steps"} <= tables

    idx = {t: {i["name"] for i in inspector.get_indexes(t)} for t in
           ("patients", "assignments", "room_events", "room_shifts", "room_states")}
    for expected in (
        "uq_patients_intake_key", "ix_patients_day_department",
    ):
        assert expected in idx["patients"], idx["patients"]
    assert "ix_assignments_room_status_time" in idx["assignments"]
    assert "ix_assignments_patient_status_time" in idx["assignments"]
    assert "ix_room_events_patient_key" in idx["room_events"]
    assert "ix_room_shifts_room_status_window" in idx["room_shifts"]

    # Drop one index on the live DB; ensure_indexes() must backfill it.
    with pg_engine.begin() as conn:
        conn.execute(text("DROP INDEX IF EXISTS ix_assignments_patient_status_time"))
    assert "ix_assignments_patient_status_time" not in {
        i["name"] for i in inspect(pg_engine).get_indexes("assignments")
    }
    database.ensure_indexes()
    assert "ix_assignments_patient_status_time" in {
        i["name"] for i in inspect(pg_engine).get_indexes("assignments")
    }
    database.ensure_indexes()  # re-run is a no-op, not an error


# ---------------------------------------------------------------- FK + unique

def test_fk_violation_rejected(db_session):
    db_session.add(Assignment(patient_id=999999, room_id=999999, status="active"))
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()

    # Orphan child of a real patient but missing room also rejected.
    patient = _patient(token_number=7)
    db_session.add(patient)
    db_session.commit()
    db_session.add(RoomEvent(patient_id=patient.id, room_id=424242, type="call"))
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()


def test_unique_intake_and_idempotency_many_nulls(db_session):
    # Many NULL intake_keys / idempotency_keys are valid on Postgres.
    rows = [_patient(token_number=i + 1, phone=f"900000002{i}", intake_key=None)
            for i in range(3)]
    db_session.add_all(rows)
    db_session.commit()

    room = _room()
    db_session.add(room)
    db_session.commit()
    a1 = Assignment(patient_id=rows[0].id, room_id=room.id, status="active")
    a2 = Assignment(patient_id=rows[1].id, room_id=room.id, status="closed",
                    idempotency_key=None)
    db_session.add_all([a1, a2])
    db_session.commit()

    # Duplicate non-NULL intake_key rejected.
    db_session.add(_patient(token_number=99, phone="9000000099", intake_key="intake-dup"))
    db_session.commit()
    db_session.add(_patient(token_number=100, phone="9000000100", intake_key="intake-dup"))
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()

    # Duplicate non-NULL idempotency_key rejected.
    db_session.add(Assignment(patient_id=rows[2].id, room_id=room.id, status="active",
                              idempotency_key="idem-1"))
    db_session.commit()
    db_session.add(Assignment(patient_id=rows[2].id, room_id=room.id, status="active",
                              idempotency_key="idem-1"))
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()


# ---------------------------------------------------------------- CAS

def test_concurrent_cas_exactly_one_wins(db_session, pg_engine):
    """Two independent sessions CAS the same expected room version:
    exactly one wins, the other gets the 409 conflict. Deterministic:
    sessions are interleaved explicitly, no timing races."""
    from sqlalchemy.orm import sessionmaker

    room = _room("PGCAS")
    state = RoomState(room_id=None, version=5)  # room_id filled after flush
    db_session.add(room)
    db_session.flush()
    state.room_id = room.id
    db_session.add(state)
    db_session.commit()
    room_id = room.id

    maker = sessionmaker(bind=pg_engine, expire_on_commit=False)
    s1, s2 = maker(), maker()
    try:
        assert _bump_room_version(s1, room_id, expected_version=5) == 6
        s1.commit()
        # s2 started from the same expected version in its own transaction.
        with pytest.raises(Exception) as excinfo:
            _bump_room_version(s2, room_id, expected_version=5)
            s2.commit()
        assert getattr(excinfo.value, "status_code", None) == 409
        s2.rollback()
    finally:
        s1.close()
        s2.close()

    check = maker()
    try:
        stored = check.query(RoomState).filter_by(room_id=room_id).one()
        assert stored.version == 6  # bumped exactly once
    finally:
        check.close()


# ---------------------------------------------------------------- purge

def test_purge_child_first(db_session, pg_engine, monkeypatch):
    """Expired patient with events/steps/assignments purges child-first
    on real FK enforcement; a fresh patient survives."""
    monkeypatch.setenv("PATIENT_RETENTION_DAYS", "90")
    old = datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(days=120)
    expired = _patient(token_number=1, phone="9000000031", created_at=old)
    fresh = _patient(token_number=2, phone="9000000032")
    room = _room("PGPURGE")
    db_session.add_all([expired, fresh, room])
    db_session.flush()
    db_session.add_all([
        Assignment(patient_id=expired.id, room_id=room.id, status="active"),
        RoomEvent(patient_id=expired.id, room_id=room.id, type="call"),
        ClinicalStep(patient_id=expired.id, room_id=room.id, type="blood_test"),
    ])
    db_session.commit()
    expired_id, fresh_id = expired.id, fresh.id

    # purge_expired_visits() uses database.SessionLocal bound to PG_URL.
    assert main.purge_expired_visits() == 1

    from sqlalchemy.orm import sessionmaker
    check = sessionmaker(bind=pg_engine, expire_on_commit=False)()
    try:
        assert check.query(Patient).filter_by(id=expired_id).first() is None
        assert check.query(Patient).filter_by(id=fresh_id).first() is not None
        assert check.query(Assignment).filter_by(patient_id=expired_id).count() == 0
        assert check.query(RoomEvent).filter_by(patient_id=expired_id).count() == 0
        assert check.query(ClinicalStep).filter_by(patient_id=expired_id).count() == 0
    finally:
        check.close()


# ---------------------------------------------------------------- health (subprocess)

_HEALTH_SCRIPT = textwrap.dedent(
    """
    import os
    os.environ.setdefault("AUTH_SECRET", "queueless-tests-pg-secret-0123456789abcdef")
    os.environ.setdefault("OTP_DEBUG", "false")
    os.environ.setdefault("STAFF_CODE", "DR-101")
    os.environ.setdefault("STAFF_PIN", "123456")
    from fastapi.testclient import TestClient
    import main
    with TestClient(main.app, raise_server_exceptions=False) as client:
        for path in ("/live", "/health", "/ready"):
            r = client.get(path)
            print(path, r.status_code, r.text[:200])
            assert r.status_code == 200, (path, r.status_code, r.text)
    print("HEALTH_OK")
    """
)


def test_live_health_ready_on_real_pg(pg_url, pg_engine, db_session):
    """Subprocess because database.py/main bind the engine at import time
    from DATABASE_URL; the child gets the PG URL in its own env."""
    env = dict(os.environ)
    env["DATABASE_URL"] = pg_url
    env["PYTHONPATH"] = str(BACKEND_DIR) + os.pathsep + env.get("PYTHONPATH", "")
    proc = subprocess.run(
        [sys.executable, "-c", _HEALTH_SCRIPT],
        cwd=str(BACKEND_DIR), env=env, capture_output=True, text=True, timeout=120,
    )
    assert proc.returncode == 0, proc.stdout[-2000:] + proc.stderr[-2000:]
    assert "HEALTH_OK" in proc.stdout
    assert "/live 200" in proc.stdout and "/health 200" in proc.stdout
