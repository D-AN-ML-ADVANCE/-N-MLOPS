"""Supplemental Postgres regression cases (gap-fill beyond
test_postgres_requirements / test_stress_concurrency_dialect / Lane D).

Covers dialect behaviours the existing suite does not pin down:
row-lock (FOR UPDATE / NOWAIT) semantics, ILIKE vs ==, boundary
datetimes for shift/day windows, dirty-DB cleanup tie-breaks with
>2 duplicates, whole-transaction atomicity on a PG abort, FK
NO-ACTION delete restriction, sequence gaps after rollback, and
VARCHAR length enforcement (Postgres rejects, SQLite accepts).
"""

import threading
from datetime import datetime, timedelta

import pytest
from sqlalchemy import inspect, text
from sqlalchemy.exc import DataError, IntegrityError, OperationalError
from sqlalchemy.orm import sessionmaker

import database
from models.patient import Patient
from models.room_twin import Assignment, Room, RoomShift, RoomState

R2_INDEX = "uq_assignments_one_active_per_patient"


def _patient(**kw):
    d = dict(name="Supp", age=30, phone="9000000100", department="general",
             token_number=1, status="waiting", priority="regular")
    d.update(kw)
    return Patient(**d)


def _room(code="SUP101"):
    return Room(code=code, name="Supp Room", department_code="general", is_active=True)


# --------------------------------------------------------- row locking

def test_for_update_nowait_blocks_then_succeeds_after_commit(db_session, pg_engine):
    """PG SELECT ... FOR UPDATE NOWAIT: second tx fails fast (no hang)
    while the first holds the lock, and succeeds after first commits.
    This is the locking primitive _lock_room_state relies on - on
    SQLite with_for_update is a no-op, so only PG can regress this."""
    room = _room("SUPLOCK")
    db_session.add(room)
    db_session.flush()
    db_session.add(RoomState(room_id=room.id, version=1))
    db_session.commit()
    room_id = room.id

    maker = sessionmaker(bind=pg_engine, expire_on_commit=False)
    s1, s2 = maker(), maker()
    try:
        locked = (s1.query(RoomState)
                  .filter_by(room_id=room_id).with_for_update().one())
        locked.version = 2
        s1.flush()  # lock held until commit
        with pytest.raises(OperationalError):
            (s2.query(RoomState)
             .filter_by(room_id=room_id)
             .with_for_update(nowait=True).one())
            s2.commit()
        s2.rollback()
        s1.commit()
        # Lock released: nowait succeeds and sees the committed version.
        got = (s2.query(RoomState)
               .filter_by(room_id=room_id)
               .with_for_update(nowait=True).one())
        assert got.version == 2
        s2.rollback()
    finally:
        s1.close()
        s2.close()


def test_engine_is_real_pg_with_pre_ping_and_server_version(pg_engine):
    assert database.engine.dialect.name == "postgresql"
    assert database.engine.pool._pre_ping is True
    with pg_engine.connect() as conn:
        version = conn.execute(text("SELECT version()")).scalar()
        assert version.startswith("PostgreSQL")
        # Standard-conforming strings on: backslash in LIKE is literal-safe
        # only with ESCAPE; pin server setting the escape test depends on.
        scs = conn.execute(text("SHOW standard_conforming_strings")).scalar()
        assert scs.lower() == "on"


# --------------------------------------------------------- search semantics

def test_ilike_case_insensitive_but_eq_case_sensitive(db_session):
    db_session.add(_patient(name="Nguyen Van An", token_number=11))
    db_session.commit()
    assert db_session.query(Patient).filter(Patient.name == "NGUYEN VAN AN").count() == 0
    assert db_session.query(Patient).filter(Patient.name.ilike("nguyen van an")).count() == 1
    assert db_session.query(Patient).filter(Patient.name.ilike("NGUYEN%")).count() == 1
    assert db_session.query(Patient).filter(Patient.name.ilike("%van%")).count() == 1
    assert db_session.query(Patient).filter(Patient.name.ilike("tran%")).count() == 0


# --------------------------------------------------------- boundaries

def test_shift_window_boundaries_open_inclusive_close_exclusive(db_session):
    """Mirrors rooms_api._active_shift: open_at <= now < close_at.
    An off-by-one at either boundary is invisible on SQLite fixtures
    that never hit the exact instants."""
    room = _room("SUPBND")
    db_session.add(room)
    db_session.flush()
    open_at = datetime(2026, 1, 2, 8, 0, 0)
    close_at = datetime(2026, 1, 2, 17, 0, 0)
    db_session.add(RoomShift(room_id=room.id, staff_name="Dr B",
                             open_at=open_at, close_at=close_at, status="open"))
    db_session.commit()

    def active(now):
        return (db_session.query(RoomShift)
                .filter(RoomShift.room_id == room.id,
                        RoomShift.status == "open",
                        RoomShift.open_at <= now,
                        RoomShift.close_at > now)
                .count())

    assert active(open_at - timedelta(seconds=1)) == 0
    assert active(open_at) == 1
    assert active(close_at - timedelta(seconds=1)) == 1
    assert active(close_at) == 0
    assert active(close_at + timedelta(days=30)) == 0


def test_day_window_filter_includes_midnight_excludes_next(db_session):
    midnight = datetime(2026, 3, 2, 0, 0, 0)
    rows = [
        _patient(token_number=1, phone="9000000111",
                 created_at=midnight - timedelta(seconds=1)),
        _patient(token_number=2, phone="9000000112", created_at=midnight),
        _patient(token_number=3, phone="9000000113",
                 created_at=midnight + timedelta(hours=23, minutes=59, seconds=59)),
        _patient(token_number=4, phone="9000000114",
                 created_at=midnight + timedelta(days=1)),
    ]
    db_session.add_all(rows)
    db_session.commit()
    got = (db_session.query(Patient)
           .filter(Patient.created_at >= midnight,
                   Patient.created_at < midnight + timedelta(days=1))
           .order_by(Patient.token_number).all())
    assert [p.token_number for p in got] == [2, 3]


# ---------------------------------------------- dirty cleanup tie-break

def test_cleanup_three_duplicates_same_timestamp_keeps_max_id(db_session, pg_engine):
    """Lane D covered 2 duplicates with distinct times. Here 3 actives
    share one assigned_at: ORDER BY assigned_at DESC, id DESC must keep
    the max id and close both others - never delete, idempotent."""
    with pg_engine.begin() as conn:
        conn.execute(text(f"DROP INDEX IF EXISTS {R2_INDEX}"))
    patient = _patient(token_number=21, phone="9000000121")
    rooms = [_room(f"SUPD{i}") for i in (1, 2, 3)]
    db_session.add_all([patient, *rooms])
    db_session.flush()
    ts = datetime(2026, 1, 1, 9, 0, 0)
    acts = [Assignment(patient_id=patient.id, room_id=r.id,
                       status="active", assigned_at=ts) for r in rooms]
    db_session.add_all(acts)
    db_session.commit()
    ids = [a.id for a in acts]
    assert ids == sorted(ids)

    assert database.cleanup_duplicate_active_assignments(bind=pg_engine) == 2
    database.ensure_indexes()
    db_session.expire_all()
    rows = {a.id: a for a in db_session.query(Assignment)
            .filter_by(patient_id=patient.id).all()}
    assert set(rows) == set(ids)  # nothing deleted
    assert rows[max(ids)].status == "active"
    for i in ids[:-1]:
        assert rows[i].status == "closed"
        assert rows[i].reason == "duplicate_active_cleanup"
        assert rows[i].closed_at is not None
    assert database.cleanup_duplicate_active_assignments(bind=pg_engine) == 0


# ---------------------------------------------- atomicity / FK / sequences

def test_aborted_tx_rolls_back_good_row_too(db_session):
    """One bad FK statement aborts the whole PG transaction: the good
    row flushed earlier in the same tx must not survive a rollback."""
    p = _patient(token_number=31, phone="9000000131")
    db_session.add(p)
    db_session.flush()
    db_session.add(Assignment(patient_id=999999, room_id=999999, status="active"))
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()
    assert db_session.query(Patient).filter_by(phone="9000000131").count() == 0


def test_delete_parent_with_child_assignment_restricted(db_session):
    """Assignments FKs have no ON DELETE CASCADE on Postgres: deleting
    a patient who still has assignments must fail, parent survives.
    (purge_expired_visits works precisely because it deletes
    children first - pin that contract.)"""
    patient, room = _patient(token_number=32, phone="9000000132"), _room("SUPDEL")
    db_session.add_all([patient, room])
    db_session.flush()
    db_session.add(Assignment(patient_id=patient.id, room_id=room.id, status="closed"))
    db_session.commit()
    pid = patient.id
    db_session.delete(patient)
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()
    assert db_session.query(Patient).filter_by(id=pid).count() == 1


def test_sequence_ids_monotonic_and_gap_ok_after_rollback(db_session):
    burned = _patient(token_number=33, phone="9000000133")
    db_session.add(burned)
    db_session.flush()
    burned_id = burned.id
    db_session.rollback()  # sequence value is consumed, not reused
    nxt = _patient(token_number=34, phone="9000000134")
    db_session.add(nxt)
    db_session.commit()
    assert nxt.id > burned_id


# --------------------------------------------------------- dialect limits

def test_varchar_length_enforced_on_pg(db_session):
    """Room.zone is String(20): Postgres raises DataError, SQLite
    silently stores 21 chars. Guards against shrugging off overflow."""
    db_session.add(Room(code="SUPLEN", name="Len", department_code="general",
                        zone="z" * 21, is_active=True))
    with pytest.raises(DataError):
        db_session.commit()
    db_session.rollback()
    assert db_session.query(Room).filter_by(code="SUPLEN").count() == 0


def test_large_unicode_text_roundtrip(db_session):
    blob = ("Nguyễn táo %_\\ " * 500)  # ~8.5k chars incl. LIKE wildcards
    p = _patient(token_number=35, phone="9000000135", symptoms=blob)
    db_session.add(p)
    db_session.commit()
    db_session.expire_all()
    assert db_session.query(Patient).filter_by(phone="9000000135").one().symptoms == blob


def test_empty_string_idempotency_key_is_non_null_unique(db_session):
    """'' != NULL on PG unique indexes: second '' key violates, while
    further NULL keys stay fine (mirrors the intake_key '' case)."""
    patient, room = _patient(token_number=36, phone="9000000136"), _room("SUPMTY")
    db_session.add_all([patient, room])
    db_session.commit()
    db_session.add(Assignment(patient_id=patient.id, room_id=room.id,
                              status="closed", idempotency_key=""))
    db_session.commit()
    db_session.add(Assignment(patient_id=patient.id, room_id=room.id,
                              status="closed", idempotency_key=""))
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()
    db_session.add(Assignment(patient_id=patient.id, room_id=room.id,
                              status="closed", idempotency_key=None))
    db_session.commit()
    assert db_session.query(Assignment).filter_by(
        patient_id=patient.id, idempotency_key=None).count() == 1


def test_concurrent_readers_do_not_block_writer_lock(db_session, pg_engine):
    """Plain SELECTs in another tx proceed while s1 holds FOR UPDATE;
    only the second FOR UPDATE blocks/fails. Pins MVCC visibility:
    the reader sees the last committed version, not the flushed one."""
    room = _room("SUPMVCC")
    db_session.add(room)
    db_session.flush()
    db_session.add(RoomState(room_id=room.id, version=7))
    db_session.commit()
    room_id = room.id

    maker = sessionmaker(bind=pg_engine, expire_on_commit=False)
    s1, s2 = maker(), maker()
    done = threading.Event()
    seen = {}

    def reader():
        try:
            seen["v"] = s2.query(RoomState).filter_by(room_id=room_id).one().version
        except Exception as exc:  # noqa: BLE001 - asserted below
            seen["err"] = exc
        finally:
            done.set()

    try:
        state = s1.query(RoomState).filter_by(room_id=room_id).with_for_update().one()
        state.version = 8
        s1.flush()
        t = threading.Thread(target=reader)
        t.start()
        assert done.wait(timeout=15), "plain SELECT blocked behind FOR UPDATE"
        t.join(timeout=15)
        assert "err" not in seen, seen
        assert seen["v"] == 7  # uncommitted 8 invisible to other tx
        s1.commit()
    finally:
        s1.close()
        s2.close()
    names = {i["name"] for i in inspect(pg_engine).get_indexes("assignments")}
    assert R2_INDEX in names
