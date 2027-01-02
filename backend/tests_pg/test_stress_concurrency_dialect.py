"""Lane deep-verify: true threaded stress on separate Postgres sessions +
dialect edge cases not covered by test_postgres_requirements.py.

Existing CAS test interleaves two sessions sequentially in one thread; here
N threads with independent sessions are released by a Barrier so the CAS,
row-lock, partial-unique and unique races are genuinely concurrent.
"""

import threading
from datetime import datetime

import pytest
from sqlalchemy import inspect, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import sessionmaker

import database
import main
from models.patient import Patient
from models.room_twin import Assignment, Room, RoomEvent, RoomState
from rooms_api import _bump_room_version, _reserve_room_version

N = 8


def _patient(**kw):
    d = dict(name="Stress", age=30, phone="9000000010", department="general",
             token_number=1, status="waiting", priority="regular")
    d.update(kw)
    return Patient(**d)


def _room(code="ST101"):
    return Room(code=code, name="Stress Room", department_code="general", is_active=True)


def _setup_room_state(db_session, code, version):
    room = _room(code)
    db_session.add(room)
    db_session.flush()
    db_session.add(RoomState(room_id=room.id, version=version))
    db_session.commit()
    return room.id


def _run_barrier(fn):
    """Run fn(i, session) in N threads, each own session, barrier release."""
    barrier = threading.Barrier(N)
    results, errors = [], []
    lock = threading.Lock()

    def worker(i):
        maker = sessionmaker(bind=database.engine, expire_on_commit=False)
        s = maker()
        try:
            barrier.wait(timeout=15)
            r = fn(i, s)
            s.commit()
            with lock:
                results.append(r)
        except Exception as exc:  # noqa: BLE001 - classified by caller
            s.rollback()
            with lock:
                errors.append(exc)
        finally:
            s.close()

    threads = [threading.Thread(target=worker, args=(i,)) for i in range(N)]
    for t in threads:
        t.start()
    for t in threads:
        t.join(timeout=60)
    assert not any(t.is_alive() for t in threads), "worker thread hung"
    return results, errors


def _version(room_id):
    maker = sessionmaker(bind=database.engine, expire_on_commit=False)
    s = maker()
    try:
        return s.query(RoomState).filter_by(room_id=room_id).one().version
    finally:
        s.close()


# ------------------------------------------------------------- CAS stress

def test_cas_barrier_exactly_one_wins(db_session):
    room_id = _setup_room_state(db_session, "STCAS", 5)

    def fn(i, s):
        return _bump_room_version(s, room_id, expected_version=5)

    results, errors = _run_barrier(fn)
    assert results == [6], results
    assert len(errors) == N - 1
    assert all(getattr(e, "status_code", None) == 409 for e in errors), errors
    assert _version(room_id) == 6


def test_bump_none_barrier_all_succeed(db_session):
    """Non-CAS callers (check-in/event/signal) pass expected_version=None:
    under true concurrency every bump must succeed and advance the version
    exactly once per caller - not spuriously 409 on a stale read."""
    room_id = _setup_room_state(db_session, "STNONE", 5)

    def fn(i, s):
        return _bump_room_version(s, room_id, expected_version=None)

    results, errors = _run_barrier(fn)
    assert not errors, errors
    assert sorted(results) == list(range(6, 6 + N)), results
    assert _version(room_id) == 5 + N


def test_reserve_barrier_serializes_distinct_versions(db_session):
    room_id = _setup_room_state(db_session, "STRES", 5)

    def fn(i, s):
        return _reserve_room_version(s, room_id)

    results, errors = _run_barrier(fn)
    assert not errors, errors
    assert sorted(results) == list(range(5, 5 + N)), results
    assert _version(room_id) == 5 + N


def test_bump_none_creates_state_once_under_race(db_session):
    """Room with NO RoomState row: N concurrent first bumps must create
    exactly one state row (unique room_id) and all succeed."""
    room = _room("STNEW")
    db_session.add(room)
    db_session.commit()
    room_id = room.id

    def fn(i, s):
        return _bump_room_version(s, room_id, expected_version=None)

    results, errors = _run_barrier(fn)
    assert not errors, errors
    assert sorted(results) == list(range(1, 1 + N)), results
    assert _version(room_id) == N


# ------------------------------------------------- unique / partial-unique

def test_partial_unique_one_active_race(db_session):
    patient = _patient(token_number=1)
    room = _room("STACT")
    db_session.add_all([patient, room])
    db_session.commit()
    pid, rid = patient.id, room.id

    def fn(i, s):
        s.add(Assignment(patient_id=pid, room_id=rid, status="active",
                         idempotency_key=f"race-{i}"))
        s.flush()
        return i

    results, errors = _run_barrier(fn)
    assert len(results) == 1, (results, errors)
    assert len(errors) == N - 1
    assert all(isinstance(e, IntegrityError) for e in errors), errors

    # Closed duplicates are unaffected by the partial index.
    maker = sessionmaker(bind=database.engine, expire_on_commit=False)
    s = maker()
    try:
        for i in range(5):
            s.add(Assignment(patient_id=pid, room_id=rid, status="closed"))
        s.commit()
        assert s.query(Assignment).filter_by(status="closed").count() == 5
        assert s.query(Assignment).filter_by(status="active").count() == 1
    finally:
        s.close()


def test_unique_intake_key_race_and_empty_string(db_session):
    def fn(i, s):
        s.add(_patient(token_number=i + 1, phone=f"900000007{i}", intake_key="race-key"))
        s.flush()
        return i

    results, errors = _run_barrier(fn)
    assert len(results) == 1, (results, errors)
    assert len(errors) == N - 1
    assert all(isinstance(e, IntegrityError) for e in errors), errors

    # '' is a non-NULL key on Postgres: second '' violates (unlike NULLs).
    db_session.add(_patient(token_number=90, phone="9000000090", intake_key=""))
    db_session.commit()
    db_session.add(_patient(token_number=91, phone="9000000091", intake_key=""))
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()  # session reusable after rollback
    db_session.add(_patient(token_number=92, phone="9000000092", intake_key=None))
    db_session.commit()


def test_many_null_idempotency_keys_concurrent(db_session):
    patient = _patient(token_number=3)
    room = _room("STNULL")
    db_session.add_all([patient, room])
    db_session.commit()
    pid, rid = patient.id, room.id

    def fn(i, s):
        p = _patient(token_number=100 + i, phone=f"900000008{i}", intake_key=None)
        s.add(p)
        s.flush()
        s.add(Assignment(patient_id=p.id, room_id=rid, status="closed",
                         idempotency_key=None))
        s.flush()
        return i

    results, errors = _run_barrier(fn)
    assert not errors, errors
    assert sorted(results) == list(range(N))


# ------------------------------------------------------- ensure_* races

def test_ensure_schema_barrier_many_threads(db_session, pg_engine):
    with pg_engine.begin() as conn:
        conn.execute(text("ALTER TABLE patients DROP COLUMN IF EXISTS visit_step"))
        conn.execute(text("ALTER TABLE patients DROP COLUMN IF EXISTS called_at"))
    barrier = threading.Barrier(N)
    errors = []

    def run():
        try:
            barrier.wait(timeout=15)
            main.ensure_schema()
        except Exception as exc:  # noqa: BLE001
            errors.append(exc)

    threads = [threading.Thread(target=run) for _ in range(N)]
    for t in threads:
        t.start()
    for t in threads:
        t.join(timeout=60)
    assert not errors, errors
    cols = {c["name"] for c in inspect(pg_engine).get_columns("patients")}
    assert {"visit_step", "called_at"} <= cols


def test_ensure_indexes_barrier_concurrent(db_session, pg_engine):
    with pg_engine.begin() as conn:
        conn.execute(text("DROP INDEX IF EXISTS ix_assignments_patient_status_time"))
    barrier = threading.Barrier(4)
    errors = []

    def run():
        try:
            barrier.wait(timeout=15)
            database.ensure_indexes()
        except Exception as exc:  # noqa: BLE001
            errors.append(exc)

    threads = [threading.Thread(target=run) for _ in range(4)]
    for t in threads:
        t.start()
    for t in threads:
        t.join(timeout=60)
    assert not errors, errors
    assert "ix_assignments_patient_status_time" in {
        i["name"] for i in inspect(pg_engine).get_indexes("assignments")
    }


# ------------------------------------------------------- dialect edges

def test_pg_partial_index_definition(db_session, pg_engine):
    with pg_engine.connect() as conn:
        rows = conn.execute(text(
            "SELECT indexname, indexdef FROM pg_indexes WHERE tablename='assignments'"
        )).mappings().all()
    by_name = {r["indexname"]: r["indexdef"] for r in rows}
    d = by_name[database.R2_ACTIVE_INDEX_NAME]
    assert "UNIQUE" in d.upper()
    # PG renders the predicate with casts: ((status)::text = 'active'::text)
    assert "'active'" in d and "status" in d


def test_pg_types_unicode_leading_zero_and_naive_datetime(db_session):
    p = _patient(name="Nguyễn Văn Ăn %_\\", phone="0900123456",
                 created_at=datetime(2026, 1, 2, 3, 4, 5))
    room = _room("STTY")
    room.is_active = False
    room.map_x = 12.5
    db_session.add_all([p, room])
    db_session.commit()
    db_session.expire_all()

    got = db_session.query(Patient).filter_by(phone="0900123456").one()
    assert got.name == "Nguyễn Văn Ăn %_\\"
    assert got.created_at == datetime(2026, 1, 2, 3, 4, 5)  # naive, no tz shift
    assert db_session.query(Room).filter_by(code="STTY").one().is_active is False
    # LIKE prefix (import_demo_data pattern) works; '_' is a wildcard though.
    assert db_session.query(Patient).filter(Patient.phone.like("0900%")).count() == 1
    assert db_session.query(Patient).filter(Patient.phone.like("090012345_")).count() == 1


def test_pg_case_sensitive_unique_and_exact_lookup(db_session):
    """Postgres VARCHAR unique is case-sensitive (unlike e.g. MySQL ci):
    'STCS' and 'stcs' coexist, and == lookup does not fold case."""
    db_session.add_all([_room("STCS"), _room("stcs")])
    db_session.commit()
    assert db_session.query(Room).filter(Room.code == "STCS").count() == 1
    assert db_session.query(Room).filter(Room.code == "stcs").count() == 1
    db_session.add(_room("STCS"))
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()


def test_pg_failed_tx_requires_rollback_before_reuse(db_session):
    db_session.add(Assignment(patient_id=999999, room_id=999999, status="active"))
    with pytest.raises(IntegrityError):
        db_session.commit()
    # Any further statement before rollback hits PendingRollbackError on PG.
    with pytest.raises(Exception) as ei:
        db_session.query(Patient).count()
    assert "PendingRollback" in type(ei.value).__name__ or "rollback" in str(ei.value).lower()
    db_session.rollback()
    assert db_session.query(Patient).count() == 0


def test_pg_room_events_many_null_keys_and_nullable_room(db_session):
    p = _patient(token_number=5)
    db_session.add(p)
    db_session.commit()
    for _ in range(5):
        db_session.add(RoomEvent(patient_id=p.id, room_id=None, type="call",
                                 idempotency_key=None))
    db_session.commit()
    assert db_session.query(RoomEvent).filter_by(patient_id=p.id).count() == 5
    db_session.add(RoomEvent(patient_id=p.id, room_id=None, type="call",
                             idempotency_key="ev-1"))
    db_session.commit()
    db_session.add(RoomEvent(patient_id=p.id, room_id=None, type="call",
                             idempotency_key="ev-1"))
    db_session.commit()  # RoomEvent key index is non-unique: both allowed
    assert db_session.query(RoomEvent).filter_by(patient_id=p.id).count() == 7
