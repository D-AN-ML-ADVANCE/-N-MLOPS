"""Room lock and assignment access. Never commit the caller's transaction."""
from datetime import datetime, timezone

from fastapi import HTTPException
from sqlalchemy import update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from models.room_twin import Assignment, Room, RoomEvent, RoomState


def awaiting_desk(db, room_ids, start):
    """A completion hands the room back to reception until the next successful call."""
    if not room_ids:
        return set()
    from sqlalchemy import func
    latest = (db.query(func.max(RoomEvent.id)).filter(
        RoomEvent.room_id.in_(room_ids), RoomEvent.created_at >= start,
        RoomEvent.type.in_(('complete', 'call'))).group_by(RoomEvent.room_id))
    return {rid for rid, in db.query(RoomEvent.room_id).filter(
        RoomEvent.id.in_(latest), RoomEvent.type == 'complete')}


def utcnow() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def get_room_or_404(db: Session, room_id: int) -> Room:
    room = db.query(Room).filter(Room.id == room_id).first()
    if not room:
        raise HTTPException(status_code=404, detail="Room not found")
    return room


def active_assignment(db: Session, patient_id: int) -> Assignment | None:
    return (
        db.query(Assignment)
        .filter(Assignment.patient_id == patient_id, Assignment.status == "active")
        .order_by(Assignment.assigned_at.desc())
        .first()
    )


def bump_room_version(db: Session, room_id: int, expected_version: int | None = None) -> int:
    """CAS-increment room version.

    When expected_version is supplied, only bump if the stored version still
    equals it (UPDATE ... WHERE version=old); rowcount==0 means a concurrent
    writer already bumped -> caller treats as conflict. When None (non-CAS
    callers like shift/check-in/event/signal), take the RoomState row lock
    first (via lock_room_state) so the version read cannot go stale: under
    true concurrency bumps serialize instead of spuriously 409ing on a
    stale read-then-CAS. New state: created under the rooms-row lock.
    """
    if expected_version is None:
        state = lock_room_state(db, room_id)
        old = state.version
    else:
        state = db.query(RoomState).filter(RoomState.room_id == room_id).first()
        if state is None:
            state = lock_room_state(db, room_id)
        old = state.version
    target_old = old if expected_version is None else expected_version
    # Flush pending ORM changes (e.g. shift.checked_in_at set by caller)
    # BEFORE the core UPDATE: autoflush does not run before UPDATE, and
    # expiring would discard those unflushed changes.
    db.flush()
    result = db.execute(
        update(RoomState)
        .where(RoomState.room_id == room_id, RoomState.version == target_old)
        .values(version=target_old + 1, updated_at=utcnow())
    )
    # Expire only the RoomState instance we read (now stale after core UPDATE);
    # expire_all() would discard other pending session state.
    if state is not None:
        db.expire(state)
    if result.rowcount == 0:
        # Concurrent bump (or expected mismatch). Only CAS callers reach
        # this; the None path holds the row lock so its read is fresh.
        raise HTTPException(status_code=409, detail="Room version conflict (concurrent update).")
    return target_old + 1


def lock_room_state(db: Session, room_id: int) -> RoomState:
    """Serialize writers for one room within the current transaction.

    Postgres: SELECT ... FOR UPDATE takes the RoomState row lock.
    SQLite: ``with_for_update`` is a no-op (SQLite has a single writer lock);
    the CAS-with-expected in :func:`reserve_room_version` provides the
    serialization - a competing UPDATE blocks on busy_timeout and then fails
    its version predicate. Both dialects share this one code path.
    Ensures a RoomState row exists when the room itself exists.
    """
    state = (
        db.query(RoomState)
        .filter(RoomState.room_id == room_id)
        .with_for_update()
        .first()
    )
    if state is None:
        # Creation race: a concurrent tx may insert the same room_id row
        # between our SELECT and flush. Serialize creation on the parent
        # rooms row (always present), then re-check under its lock.
        room = db.query(Room).filter(Room.id == room_id).with_for_update().first()
        if room is not None:
            state = (
                db.query(RoomState)
                .filter(RoomState.room_id == room_id)
                .with_for_update()
                .first()
            )
        if state is None:
            # SQLite has no FOR UPDATE row lock, so the parent-row lock above
            # does not serialize creation: two writers can both reach the
            # INSERT and the loser hits the room_id UNIQUE. Savepoint-isolate
            # the insert; on conflict re-read the winner's committed row.
            try:
                with db.begin_nested():
                    state = RoomState(room_id=room_id, version=0)
                    db.add(state)
                    db.flush()
            except IntegrityError:
                db.expire_all()
                state = (
                    db.query(RoomState)
                    .filter(RoomState.room_id == room_id)
                    .first()
                )
                if state is None:
                    raise
    return state


def reserve_room_version(db: Session, room_id: int) -> int:
    """Serialize before checking invariants. Return the version BEFORE the bump.

    The bump belongs to the caller's transaction; rollback releases the
    reservation without consuming a version. Do not bump a second time.
    """
    return bump_room_version(db, room_id) - 1
