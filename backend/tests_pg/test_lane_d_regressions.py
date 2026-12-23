"""Lane D (INTEGRATED-BACKEND-HANDOFF-2026-12-14): PG regression additions.

1. Dirty-DB partial-unique cleanup on real Postgres: drop the R2 partial
   unique index, plant two active assignments for one patient, run the app
   cleanup/ensure_indexes path, assert the newest stays active, older rows
   are closed (never deleted), and a second run changes nothing.
2. Conditional visit-event transition (DB-DEEP2 Lane 5): call
   ``record_visit_event`` directly with two independent PG sessions released
   by one barrier -- same waiting patient, two concurrent ``call`` events
   (distinct idempotency keys), plus a same-key replay pair. Exactly one
   wins; the loser gets 409 or an idempotent replay, the final patient
   status is consistent, and no duplicate RoomEvent is written for one key.
3. Index-definition mismatch reporting: probe-based on Lane C helpers in
   database.py (verify/check/doctor-style). Skips with an explicit reason
   until such a helper exists; never fakes a pass.
"""

import inspect as _inspect_mod
from datetime import timedelta

import pytest
from sqlalchemy import inspect, text
from sqlalchemy.exc import IntegrityError

import database
from models.patient import Patient
from models.room_twin import Assignment, Room

INDEX = "uq_assignments_one_active_per_patient"


def _seed_dirty(db_session, pg_engine, prefix="LD"):
    """Drop the R2 index and plant 2 active assignments for one patient."""
    with pg_engine.begin() as conn:
        conn.execute(text(f"DROP INDEX IF EXISTS {INDEX}"))
    patient = Patient(name="LaneD", age=40, phone="9000000070",
                      department="general", token_number=70,
                      status="waiting", priority="regular")
    rooms = [Room(code=f"{prefix}{i}", name=f"Room {prefix}{i}",
                  department_code="general", is_active=True) for i in (1, 2)]
    db_session.add_all([patient, *rooms])
    db_session.flush()
    base = db_session.query(Assignment.assigned_at).order_by(
        Assignment.assigned_at.desc()).first()
    from datetime import datetime, timezone
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    if base and base[0]:
        now = max(now, base[0] + timedelta(seconds=2))
    older = Assignment(patient_id=patient.id, room_id=rooms[0].id,
                       status="active", assigned_at=now - timedelta(minutes=5))
    newer = Assignment(patient_id=patient.id, room_id=rooms[1].id,
                       status="active", assigned_at=now)
    db_session.add_all([older, newer])
    db_session.commit()
    return patient.id, older.id, newer.id


def test_dirty_pg_partial_unique_cleanup_keeps_newest_idempotent(
        db_session, pg_engine):
    """Dirty historical DB (duplicate actives, index dropped): cleanup must
    keep the newest active, close older with reason/closed_at, delete
    nothing, restore the index, and be a no-op on the second run."""
    pid, older_id, newer_id = _seed_dirty(db_session, pg_engine)
    before = db_session.query(Assignment).filter_by(patient_id=pid).count()
    assert before == 2
    assert INDEX not in {
        i["name"] for i in inspect(pg_engine).get_indexes("assignments")}

    closed = database.cleanup_duplicate_active_assignments(bind=pg_engine)
    assert closed == 1
    database.ensure_indexes()

    db_session.expire_all()
    rows = {a.id: a for a in db_session.query(Assignment).filter_by(
        patient_id=pid).all()}
    assert set(rows) == {older_id, newer_id}  # nothing deleted
    assert rows[newer_id].status == "active"
    assert rows[older_id].status == "closed"
    assert rows[older_id].reason == "duplicate_active_cleanup"
    assert rows[older_id].closed_at is not None
    assert INDEX in {
        i["name"] for i in inspect(pg_engine).get_indexes("assignments")}

    # Index now enforces the invariant on PG.
    extra_patient_room = rows[newer_id].room_id
    db_session.add(Assignment(patient_id=pid, room_id=extra_patient_room,
                              status="active"))
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()

    # Second run: no change, nothing re-closed.
    assert database.cleanup_duplicate_active_assignments(bind=pg_engine) == 0
    database.ensure_indexes()
    db_session.expire_all()
    rows2 = {a.id: a for a in db_session.query(Assignment).filter_by(
        patient_id=pid).all()}
    assert rows2[newer_id].status == "active"
    assert rows2[older_id].status == "closed"


# ---------------------------------------------------- conditional visit-event

def _seed_waiting_visit(db_session, *, token=71, code="LDVE"):
    """One waiting patient + room + RoomState + active assignment.

    RoomState is seeded explicitly so the ``call`` path's
    ``_reserve_room_version`` CAS (row lock + version bump) has a row to
    lock on PG instead of racing the create-if-missing path.
    """
    from models.room_twin import RoomState

    patient = Patient(name="LaneD VisitEvent", age=33, phone="9000000071",
                      department="general", token_number=token,
                      status="waiting", priority="regular")
    room = Room(code=code, name=f"Room {code}", department_code="general",
                is_active=True)
    db_session.add_all([patient, room])
    db_session.flush()
    db_session.add(RoomState(room_id=room.id, version=1))
    db_session.add(Assignment(patient_id=patient.id, room_id=room.id,
                              status="active"))
    db_session.commit()
    return patient.id, room.id


def _run_barrier2_pg(pg_engine, fn):
    """Run fn(session, i) in 2 threads, each with its OWN session from one
    maker, released simultaneously by a Barrier(2). Mirrors the SQLite
    suite's _run_barrier2 but binds to the real PG engine."""
    import threading

    from sqlalchemy.orm import sessionmaker

    maker = sessionmaker(bind=pg_engine, expire_on_commit=False)
    results, errors = [], []
    barrier = threading.Barrier(2)
    lock = threading.Lock()

    def _wrap(i):
        s = maker()
        try:
            barrier.wait(timeout=10)
            out = fn(s, i)
            with lock:
                results.append(out)
        except Exception as exc:  # noqa: BLE001 - collected and asserted by caller
            with lock:
                errors.append(exc)
        finally:
            s.close()

    threads = [threading.Thread(target=_wrap, args=(i,)) for i in range(2)]
    for t in threads:
        t.start()
    for t in threads:
        t.join(timeout=30)
    assert not any(t.is_alive() for t in threads), "barrier worker hung"
    return results, errors


def test_conditional_visit_event_transition_lost_race(db_session, pg_engine):
    """DB-DEEP2 Lane 5: two PG sessions call the SAME waiting patient at the
    same instant (distinct idempotency keys, so no replay shortcut).

    Lane A landed the conditional UPDATE inline in ``record_visit_event``
    (``UPDATE patients ... WHERE status IN ('waiting')``, rowcount 0 ->
    replay/409) with the call path serialized per-room by
    ``_reserve_room_version`` -- there is no named helper to probe, so this
    case calls the endpoint function directly. Exactly one call must win:
    the loser is rejected with 409 (never a bare 500/IntegrityError leak),
    the final status is ``called``, and exactly one ``call`` RoomEvent
    exists. A follow-up ``consult`` from ``waiting``-only guards must also
    be impossible once called-from-wrong-state is exercised below.
    """
    from fastapi import HTTPException

    import rooms_api
    from models.room_twin import RoomEvent
    from rooms_api import VisitEventCreate

    pid, _rid = _seed_waiting_visit(db_session)

    # Wrong-state guard first (sequential, deterministic): ``consult`` is
    # only allowed from called/consulting, never directly from waiting.
    # This must 409 and leave the patient untouched before the race.
    with pytest.raises(HTTPException) as excinfo:
        rooms_api.record_visit_event(
            pid, VisitEventCreate(type="consult"), db=db_session)
    assert excinfo.value.status_code == 409
    db_session.rollback()
    db_session.expire_all()
    assert db_session.query(Patient).filter_by(id=pid).one().status == "waiting"

    def _call(s, i):
        return rooms_api.record_visit_event(
            pid,
            VisitEventCreate(type="call",
                             idempotency_key=f"lane5-call-{i}"),
            db=s)

    results, errors = _run_barrier2_pg(pg_engine, _call)
    # Exactly one winner (clean return, status called); exactly one loser
    # (HTTPException 409 -- replay is impossible with distinct keys).
    assert len(results) == 1, (results, errors)
    assert results[0]["status"] == "called"
    assert len(errors) == 1, (results, errors)
    assert isinstance(errors[0], HTTPException), repr(errors[0])
    assert errors[0].status_code == 409, repr(errors[0])

    db_session.expire_all()
    stored = db_session.query(Patient).filter_by(id=pid).one()
    assert stored.status == "called"  # final status consistent, one transition
    events = (db_session.query(RoomEvent)
              .filter_by(patient_id=pid, type="call").all())
    assert len(events) == 1  # loser wrote no event


def test_visit_event_same_idempotency_key_no_duplicate_event(
        db_session, pg_engine):
    """DB-DEEP2 Lane 5 (replay arm): SAME idempotency key raced from two PG
    sessions. Outcome must be one committed transition plus, for the loser
    session, either an idempotent replay return (same patient/status) or a
    409 -- never two RoomEvents for the key and never a leaked 500."""
    from fastapi import HTTPException

    import rooms_api
    from models.room_twin import RoomEvent
    from rooms_api import VisitEventCreate

    pid, _rid = _seed_waiting_visit(db_session, token=72, code="LDVE2")
    key = "lane5-same-key-call"

    def _call(s, _i):
        return rooms_api.record_visit_event(
            pid, VisitEventCreate(type="call", idempotency_key=key), db=s)

    results, errors = _run_barrier2_pg(pg_engine, _call)
    assert len(results) >= 1, (results, errors)
    assert all(r["status"] == "called" for r in results)
    assert all(isinstance(e, HTTPException) and e.status_code == 409
               for e in errors), errors
    # Winner + (replay | 409): every thread accounted for, no 500 leak.
    assert len(results) + len(errors) == 2

    db_session.expire_all()
    assert db_session.query(Patient).filter_by(id=pid).one().status == "called"
    keyed = (db_session.query(RoomEvent)
             .filter_by(patient_id=pid, idempotency_key=key).all())
    assert len(keyed) == 1  # no duplicate event for the same key


# ---------------------------------------------------- index mismatch (Lane C)

def _lane_c_helpers():
    found = []
    for mod_name in ("database",):
        mod = __import__(mod_name)
        for attr in dir(mod):
            low = attr.lower()
            if any(k in low for k in ("verify_index", "check_index",
                                       "index_mismatch", "critical_index",
                                       "schema_doctor", "doctor_check")):
                found.append((mod_name, attr, getattr(mod, attr)))
    return found


def test_index_definition_mismatch_reporting(db_session, pg_engine):
    """Lane C item: a same-name index with wrong columns/uniqueness/
    predicate must be reported, not silently trusted. Probe for the
    Lane C helper; skip with an explicit reason until it exists."""
    helpers = _lane_c_helpers()
    if not helpers:
        pytest.skip(
            "Lane C index-verification helper not present in database.py "
            "(no verify/check/doctor index helper found); enable this case "
            "when Lane C lands it")
    mod_name, attr, helper = helpers[0]
    # Plant a wrong same-name index on a disposable copy of the definition:
    # drop the correct one, create a non-unique index with the same name.
    with pg_engine.begin() as conn:
        conn.execute(text(f"DROP INDEX IF EXISTS {INDEX}"))
        conn.execute(text(
            f"CREATE INDEX {INDEX} ON assignments (room_id)"))
    # Helper must report the mismatch (return value or raised error naming
    # the index) rather than claiming the invariant exists.
    try:
        sig = _inspect_mod.signature(helper)
        kwargs = {"bind": pg_engine} if "bind" in sig.parameters else {}
        report = helper(**kwargs)
    except Exception as exc:
        assert INDEX in str(exc) or "mismatch" in str(exc).lower()
    else:
        text_report = str(report).lower()
        assert INDEX.lower() in text_report and (
            "mismatch" in text_report or "wrong" in text_report
            or "invalid" in text_report or "missing" in text_report
            or "False" in text_report), report
    with pg_engine.begin() as conn:
        conn.execute(text(f"DROP INDEX IF EXISTS {INDEX}"))
    database.ensure_indexes()
