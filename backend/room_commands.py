"""Room and shift commands shared by the desk and the audited admin exception.

Each command owns its commit. Authorization, audit, version checks and the
write run on the same caller-supplied session. No HTTP route dependencies.
"""
import json
from collections.abc import Callable
from datetime import datetime

from fastapi import HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import func, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

import operations
import room_catalog
from domain.hospital_time import to_naive_utc as _to_naive_utc
from domain.queue_policy import normalize_service as _normalize_service
from models import Department, User
from models.room_twin import Room, RoomService, RoomShift, RoomState
from room_store import (
    bump_room_version as _bump_room_version, get_room_or_404 as _get_room_or_404,
    reserve_room_version as _reserve_room_version, utcnow as _utcnow,
)

CLINIC_ZONES = ("west", "main", "east")
CLINIC_CATEGORIES = ("kham", "canlam", "capcuu", "dichvu", "hanhchinh", "daotao")


class ShiftCreate(BaseModel):
    assigned_user_id: int | None = Field(None, gt=0, le=2147483647)
    room_id: int
    staff_name: str = Field(..., min_length=1, max_length=120)
    open_at: datetime
    close_at: datetime
    accepts_new: bool = True


def iso(value):
    return value.isoformat() if value is not None else None


def shift_out(shift: RoomShift) -> dict:
    return {
        "id": shift.id,
        "room_id": shift.room_id,
        "staff_name": shift.staff_name,
        "assigned_user_id": shift.assigned_user_id,
        "pending_user_id": shift.pending_user_id,
        "checked_in_by": shift.checked_in_by,
        "open_at": iso(shift.open_at),
        "close_at": iso(shift.close_at),
        "accepts_new": shift.accepts_new,
        "status": shift.status,
        "checked_in_at": iso(shift.checked_in_at),
        "last_signal_at": iso(shift.last_signal_at),
    }


def _manage_room(db, claims, action, target, department):
    scope = None
    if operations.enabled() and not (action == "shift.create" and claims.get("exception") is True):
        operations.require_department(db, claims, department)
        scope = operations.manager_scope(db, claims)
    operations.manage(db, claims, action, target, department_id=scope)


def locked_shift(db, shift_id):
    # SQLite has no SELECT FOR UPDATE. Acquire its writer lock before
    # reading ownership, including for retries and handover acceptance.
    if db.get_bind().dialect.name == "sqlite":
        db.execute(update(RoomShift).where(RoomShift.id == shift_id).values(status=RoomShift.status))
    shift = db.query(RoomShift).filter_by(id=shift_id).populate_existing().with_for_update().first()
    if not shift:
        raise HTTPException(404, "Shift not found")
    return shift


def _validate_assignee(db, user_id, room_id):
    if not user_id or room_id not in operations.shift_rooms(db, user_id):
        raise HTTPException(422, "Active staff with shift permission in this department required.")


def decision(room, shift, now, uid, permitted, action):
    if not permitted:
        return "CAPABILITY_DENIED"
    if not room.is_active:
        return "ROOM_INACTIVE"
    if not shift:
        return "NO_SHIFT"
    successor = shift.pending_user_id == uid and action == "check_in"
    if not successor and shift.assigned_user_id != uid:
        return "NOT_ASSIGNED"
    if shift.status != "open" or not shift.open_at <= now < shift.close_at:
        return "SHIFT_INACTIVE"
    if not successor and shift.checked_in_at and shift.checked_in_by != uid:
        return "ALREADY_CLAIMED"
    if action == "signal" and not shift.checked_in_at:
        return "CHECK_IN_REQUIRED"
    return "OK"


def authorize_shift(db, claims, room, shift, now, action):
    operations.require_cap(db, claims, "shift", room_id=room.id)
    uid = int(claims["sub"])
    reason = decision(room, shift, now, uid, claims["role"] == "staff", action)
    if reason != "OK":
        raise HTTPException(403 if reason in ("NOT_ASSIGNED", "CAPABILITY_DENIED", "ALREADY_CLAIMED") else 409, reason)
    return uid


def create_room(payload, *, db: Session, claims: dict):
    if not operations.enabled() and isinstance(claims, dict) and claims["role"] != "admin":
        raise HTTPException(403, "Admin required.")
    code = payload.code.strip().upper()
    department = (payload.department_code or "").strip().lower() if operations.enabled() else _normalize_service(payload.department_code)
    _manage_room(db, claims, "room.create", code, department)
    if operations.enabled() and not db.query(Department.id).filter(
            func.lower(Department.code) == department, Department.is_active.is_(True)).first():
        raise HTTPException(422, 'An active department is required.')
    if room_catalog.enabled():
        entry = room_catalog.OPD.get(code)
        if not entry or department != entry[0] or [s.service_code.strip().lower() for s in payload.services] != [department]:
            raise HTTPException(422, 'Select the mapped OPD room and its matching department and service.')
        payload = payload.model_copy(update=dict(name=entry[1], name_vi=entry[1], name_en=entry[2],
                                                 zone='main', category='kham'))
    if not code or any(ord(c) < 32 or ord(c) == 127 for c in code):
        raise HTTPException(status_code=422, detail="Room code cannot be empty or contain control characters.")
    if not payload.name.strip() or any((ord(c) < 32 and c not in "\t") or ord(c) == 127 for c in payload.name):
        raise HTTPException(status_code=422, detail="Room name cannot be empty or contain control characters.")
    if db.query(Room).filter(Room.code == code).first():
        raise HTTPException(status_code=409, detail=f"Room code '{code}' already exists.")
    if payload.zone is not None and payload.zone not in CLINIC_ZONES:
        raise HTTPException(status_code=422, detail="zone must be one of west|main|east.")
    if payload.category is not None and payload.category not in CLINIC_CATEGORIES:
        raise HTTPException(status_code=422, detail="category is not a known clinic category.")
    room = Room(
        code=code,
        name=payload.name.strip(),
        name_vi=payload.name_vi.strip() if payload.name_vi and payload.name_vi.strip() else payload.name.strip(),
        name_en=payload.name_en.strip() if payload.name_en and payload.name_en.strip() else None,
        zone=payload.zone,
        category=payload.category,
        doctor_display=payload.doctor_display,
        hours_display=payload.hours_display,
        services_display=json.dumps(payload.services_display or [], ensure_ascii=False) if payload.services_display else None,
        department_code=department or None,
        map_x=payload.map_x,
        map_y=payload.map_y,
        is_active=True,
    )
    db.add(room)
    try:
        db.flush()
    except IntegrityError:
        # Concurrent create with same code won between check and flush.
        db.rollback()
        if db.query(Room).filter(Room.code == code).first():
            raise HTTPException(status_code=409, detail=f"Room code '{code}' already exists.")
        raise
    db.add(RoomState(room_id=room.id, version=0))
    # DB-DEEP2: dedupe payload.services by normalized code before insert
    # (first occurrence wins) so this write path can never create the
    # duplicates uq_room_services_room_service forbids. Seeded/legacy
    # duplicates are cleanup_duplicate_room_services territory, not here.
    _seen_service_codes = set()
    for svc in payload.services:
        _code = _normalize_service(svc.service_code)
        if not _code or _code in _seen_service_codes:
            continue
        _seen_service_codes.add(_code)
        db.add(
            RoomService(
                room_id=room.id,
                service_code=_code,
                avg_minutes=svc.avg_minutes,
            )
        )
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        if db.query(Room).filter(Room.code == code).first():
            raise HTTPException(status_code=409, detail=f"Room code '{code}' already exists.")
        raise
    db.refresh(room)
    return {
        "id": room.id,
        "code": room.code,
        "name": room.name,
        "department_code": room.department_code, "map_x": room.map_x, "map_y": room.map_y,
        "services": [
            {"service_code": s.service_code, "avg_minutes": s.avg_minutes} for s in room.services
        ],
    }


def create_shift(payload: ShiftCreate, *, db: Session, claims: dict,
                 clock: Callable[[], datetime] = _utcnow) -> dict:
    if not operations.enabled() and isinstance(claims, dict) and claims["role"] != "admin":
        raise HTTPException(403, "Admin required.")
    room = _get_room_or_404(db, payload.room_id)
    if not room.is_active:
        raise HTTPException(status_code=409, detail="Room is deactivated.")
    if room_catalog.enabled() and (not room_catalog.matches(room, room.department_code)
                                   or [s.service_code for s in room.services] != [room.department_code]):
        raise HTTPException(409, 'This room is not mapped to an outpatient department.')
    if not payload.staff_name.strip() or any((ord(c) < 32 and c not in "\t") or ord(c) == 127 for c in payload.staff_name):
        raise HTTPException(status_code=422, detail="staff_name cannot be empty or contain control characters.")
    open_at, close_at = _to_naive_utc(payload.open_at), _to_naive_utc(payload.close_at)
    if close_at <= open_at:
        raise HTTPException(status_code=422, detail="close_at must be after open_at.")
    # R1: serialize per room BEFORE the overlap check. Reserve (lock+CAS
    # bump) the RoomState row; a concurrent shift creator for this room now
    # blocks (PG row lock / SQLite writer lock) and, once we commit, sees
    # the committed shift in its overlap check. On overlap we rollback, so
    # the reserved bump is discarded and no version is consumed. SQLite has
    # no row lock, so the loser's CAS can fail spuriously instead of
    # blocking: retry the reserve a few times (re-reading the version each
    # attempt) - after retry the overlap check runs against committed state,
    # so a true overlap still yields the detailed 409, while a merely
    # concurrent non-overlapping shift succeeds.
    shift = None
    for _attempt in range(5):
        _manage_room(db, claims, "shift.create", str(room.id), room.department_code)
        if operations.enabled():
            _validate_assignee(db, payload.assigned_user_id, room.id)
        try:
            _reserve_room_version(db, room.id)
        except HTTPException:
            db.rollback()
            continue
        overlap = (
            db.query(RoomShift)
            .filter(
                RoomShift.room_id == room.id,
                RoomShift.status != "closed",
                RoomShift.open_at < close_at,
                RoomShift.close_at > open_at,
            )
            .first()
        )
        if overlap:
            db.rollback()
            raise HTTPException(
                status_code=409,
                detail=(
                    f"Room {room.code} already has shift #{overlap.id} "
                    f"({iso(overlap.open_at)} .. {iso(overlap.close_at)})."
                ),
            )
        shift = RoomShift(
            room_id=room.id,
            staff_name=db.get(User, payload.assigned_user_id).name if operations.enabled() else payload.staff_name.strip(),
            assigned_user_id=payload.assigned_user_id if operations.enabled() else None,
            open_at=open_at,
            close_at=close_at,
            accepts_new=payload.accepts_new,
            status="open",
            last_signal_at=None if operations.enabled() else clock(),
        )
        db.add(shift)
        db.flush()
        break
    if shift is None:
        raise HTTPException(status_code=409, detail="Room version conflict (concurrent update).")
    # The reserve above IS this call's version bump (net +1, as before R1):
    # committing persists it together with the new shift. No second bump.
    db.commit()
    db.refresh(shift)
    return shift_out(shift)


def handover_shift(shift_id: int, payload, *, db: Session, claims: dict,
                 clock: Callable[[], datetime] = _utcnow) -> dict:
    if not operations.enabled():
        raise HTTPException(404, "Not enabled")
    shift = locked_shift(db, shift_id)
    room = _get_room_or_404(db, shift.room_id)
    _manage_room(db, claims, "shift.handover", str(shift.id), room.department_code)
    if not room.is_active or shift.status != "open" or shift.close_at <= clock():
        raise HTTPException(409, "SHIFT_INACTIVE")
    if payload.assigned_user_id is not None:
        _validate_assignee(db, payload.assigned_user_id, room.id)
        if payload.assigned_user_id == shift.assigned_user_id:
            raise HTTPException(409, "Already assigned.")
    shift.pending_user_id = payload.assigned_user_id
    shift.accepts_new = False
    _bump_room_version(db, room.id)
    db.commit()
    return shift_out(shift)


def check_in_shift(shift_id: int, *, db: Session, claims: dict,
                 clock: Callable[[], datetime] = _utcnow) -> dict:
    if operations.enabled():
        shift = locked_shift(db, shift_id)
        room = _get_room_or_404(db, shift.room_id)
        now = clock()
        uid = authorize_shift(db, claims, room, shift, now, "check_in")
        if shift.pending_user_id == uid:
            shift.assigned_user_id = uid
            shift.staff_name = db.get(User, uid).name
            shift.pending_user_id = None
            shift.accepts_new = True
        elif shift.checked_in_at is not None:
            return shift_out(shift)
        shift.checked_in_by = uid
        shift.checked_in_at = shift.last_signal_at = now
        operations.audit(db, claims, "shift.check_in", str(shift.id))
        _bump_room_version(db, room.id)
        db.commit()
        return shift_out(shift)
    shift = db.query(RoomShift).filter(RoomShift.id == shift_id).first()
    if not shift:
        raise HTTPException(status_code=404, detail="Shift not found")
    if shift.checked_in_at is not None:
        # Lane A: already checked in -> idempotent no-op ack, no extra bump.
        return shift_out(shift)
    _room = db.query(Room).filter(Room.id == shift.room_id).first()
    if _room is not None and not _room.is_active:
        raise HTTPException(status_code=409, detail="Room is deactivated.")
    now = clock()
    if shift.status != "open" or not (shift.open_at <= now < shift.close_at):
        raise HTTPException(status_code=409, detail="Shift is not currently open.")
    # Race fix (race-test lane): conditional UPDATE only while still
    # unchecked. Concurrent losers' UPDATE matches 0 rows (rowcount==0)
    # instead of overwriting the winner's checked_in_at with a fresh
    # timestamp (each loser also bumped RoomState). Loser rolls back its
    # bump, re-reads the winner's committed shift, and acks it. The room
    # version bump below happens only on the winning transaction, so a
    # concurrent check-in burst nets exactly +1 version.
    _cas = db.execute(
        update(RoomShift)
        .where(RoomShift.id == shift.id, RoomShift.checked_in_at.is_(None),
               RoomShift.status == "open", RoomShift.open_at <= now, RoomShift.close_at > now)
        .values(checked_in_at=now, last_signal_at=now)
    )
    if _cas.rowcount == 0:
        db.rollback()
        _fresh = db.query(RoomShift).filter(RoomShift.id == shift_id).first()
        if _fresh is not None and _fresh.checked_in_at is not None:
            return shift_out(_fresh)
        raise HTTPException(status_code=409, detail="Check-in conflict (concurrent update).")
    db.expire(shift)
    try:
        _bump_room_version(db, shift.room_id)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Check-in conflict (concurrent update).")
    db.refresh(shift)
    return shift_out(shift)
