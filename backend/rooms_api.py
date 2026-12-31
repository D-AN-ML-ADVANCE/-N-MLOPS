"""Reception dispatch API (branch `dieuphoi`): rooms, shifts, assignments.

Additive router mounted at /rooms. The legacy department-scoped endpoints in
main.py are untouched; this module implements the coordination spec:
reception intake (UC01), twin-based room suggestion with estimated wait W
(UC02), per-room call handling (UC03), transfer of waiting visits (UC04),
room shifts (UC05), load snapshot (UC08) and the patient journey (UC07).

Day-scoping helpers intentionally mirror main.py (hospital day in ICT) and
are kept local to avoid a circular import.
"""

import care
import asyncio
import base64
import hashlib
import hmac
import logging
import os
import secrets
import statistics
import json
import time
from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from starlette.responses import StreamingResponse
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import Float, case, cast, func, text, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload as _selectinload

from auth import decode_token, _active_employee, _secret_is_valid, claims_may_access, require_patient_or_role, require_role
from database import get_db
from database import _HOSPITAL_TZ as HOSPITAL_TIMEZONE, ict_day_of as _ict_day_of_created, is_token_unique_violation as _is_token_violation, phone_intake_lock as _phone_intake_lock
from models.department import Department
from models.patient import Patient
from models.user import User
import operations
from phone_numbers import PatientPhone, email_only, mailbox_owner
from pydantic import EmailStr, model_validator
from models.room_twin import Assignment, ClinicalStep, Room, RoomEvent, RoomService, RoomShift, RoomStaffAssignment, RoomState

router = APIRouter(prefix="/rooms", tags=["rooms"])

ACTIVE_STATUSES = ("waiting", "called", "consulting")
AWAITING = "awaiting_assignment"
PRIORITY_ORDER = {"emergency": 1, "elderly": 2, "pregnant": 2, "follow_up": 3, "regular": 4}
DEFAULT_AVG_MINUTES = 8.0  # mirrors AVERAGE_CONSULTATION_TIME in main.py
STAFF = ("staff", "admin")

logger = logging.getLogger(__name__)

# Live-map read model for the clinic 2D/3D views (see docs/research-swarm).
# Additive only: existing staff endpoints below keep their exact shapes.
_APP_ENV = os.getenv("APP_ENV", "dev").strip().lower()
LIVE_OPEN_POSITIONS = ("ready", "busy", "called")

SSE_MAX_FRAMES = 120
# Body/Query caps on the twin read paths (see MAX_SERVICE_LEN below, defined
# with the other twin constants). `frames` is validated by FastAPI
# Query(ge=0, le=SSE_MAX_FRAMES) at the edge, so a negative/huge value is a
# 422 before any stream is opened.
def _bounded_service(service: str) -> str:
    """Normalize + length-cap a `service` value (422 when oversized/control)."""
    if service is not None and len(service) > 50:
        raise HTTPException(status_code=422, detail="service is too long.")
    if service is not None and any((ord(c) < 32 and c not in "\t\n") or ord(c) == 127 for c in service):
        raise HTTPException(status_code=422, detail="service contains control characters.")
    return _normalize_service(service)


def _utcnow() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)

SERVICE_ALIASES = {"cardio":"cardiology","cardiac":"cardiology","ortho":"orthopedics","orthopaedics":"orthopedics","gp":"general","paeds":"pediatrics","peds":"pediatrics","paediatrics":"pediatrics","neuro":"neurology"}
def _normalize_service(service) -> str:
    s=str(service or "").strip().lower()
    return SERVICE_ALIASES.get(s,s)
SIGNAL_CADENCE_NORMAL=15
SIGNAL_CADENCE_URGENT=45
SIGNAL_FRESH_SECONDS=45
# Minimum gap between two signal bumps for one room. Signals are a liveness
# heartbeat (cadence 15s/45s above), never a per-second write: a tighter
# repeat is acknowledged from the stored timestamp without touching the row
# or the room version (which every assignment CAS depends on).
SIGNAL_MIN_INTERVAL_SECONDS = 10.0
# Floor-plan bounds for the 2D/3D maps (mirror FLOOR_W/FLOOR_H in
# frontend/lib/clinic2d-data.ts). Coordinates outside the plan are rejected
# so a bad/admin-typo value cannot strand a room off-map in the twin views
# or poison distance math downstream; expand both sides together.
MAP_MAX_X = 1200.0
MAP_MAX_Y = 856.0
# Upper bound for the free-form `service` query on snapshot/stream/
# transfer-suggestions. Service codes are short slugs (validated <=50 chars
# on write); a longer value is a client bug/attack, not a lookup.
MAX_SERVICE_LEN = 50
# QR payloads issued by _qr_encode are a few hundred bytes; cap verification
# input so an authenticated-but-hostile caller cannot make the server HMAC /
# base64-decode arbitrarily large blobs on every call.
MAX_QR_PAYLOAD_LEN = 4096
MAX_QR_SIGNATURE_LEN = 128
# Canonical priority vocabulary (mirrors schemas.patient.Priority).
ALLOWED_PRIORITIES = frozenset(PRIORITY_ORDER)
# QR secret discipline mirrors auth.py: use AUTH_SECRET only when it is
# long enough (>=16) and not a known placeholder; otherwise fall back to a
# single ephemeral per-process secret (generated once at import). No fixed
# fallback string is ever used, so QR signatures cannot be forged cross-process.
_MIN_SECRET_LEN = 16
_PLACEHOLDER_SECRETS = {"change-me-to-a-long-random-string", "change-me", "changeme", "secret"}
_configured_qr_secret = os.getenv("AUTH_SECRET", "").strip()
if len(_configured_qr_secret) >= 2 and _configured_qr_secret[0] == _configured_qr_secret[-1] and _configured_qr_secret[0] in "\"'":
    _configured_qr_secret = _configured_qr_secret[1:-1].strip()
_QR_SECRET = (
    _configured_qr_secret
    if _secret_is_valid(_configured_qr_secret)
    else secrets.token_hex(32)
)
def _qr_secret() -> str:
    return _QR_SECRET
def _qr_sign(payload_str: str) -> str:
    return hmac.new(_qr_secret().encode(), payload_str.encode(), hashlib.sha256).hexdigest()
def _qr_encode(patient):
    obj={"visit_id":patient.id,"patient_id":patient.id,"token_number":patient.token_number,"token":patient.token_number,"phone":patient.phone,"department":patient.department,"service":patient.department,"status":patient.status}
    obj["created_at"] = _iso(patient.created_at)
    raw=json.dumps(obj,sort_keys=True,separators=(",",":")).encode()
    payload=base64.urlsafe_b64encode(raw).decode().rstrip("=")
    return payload,_qr_sign(payload)


def _today_start_utc() -> datetime:
    local_now = datetime.now(HOSPITAL_TIMEZONE)
    local_midnight = local_now.replace(hour=0, minute=0, second=0, microsecond=0)
    return local_midnight.astimezone(timezone.utc).replace(tzinfo=None)


def _to_naive_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value
    return value.astimezone(timezone.utc).replace(tzinfo=None)


def _iso(value):
    return value.isoformat() if value is not None else None


def _bump_room_version(db: Session, room_id: int, expected_version: int | None = None) -> int:
    """CAS-increment room version.

    When expected_version is supplied, only bump if the stored version still
    equals it (UPDATE ... WHERE version=old); rowcount==0 means a concurrent
    writer already bumped -> caller treats as conflict. When None (non-CAS
    callers like shift/check-in/event/signal), take the RoomState row lock
    first (via _lock_room_state) so the version read cannot go stale: under
    true concurrency bumps serialize instead of spuriously 409ing on a
    stale read-then-CAS. New state: created under the rooms-row lock.
    """
    if expected_version is None:
        state = _lock_room_state(db, room_id)
        old = state.version
    else:
        state = db.query(RoomState).filter(RoomState.room_id == room_id).first()
        if state is None:
            state = _lock_room_state(db, room_id)
        old = state.version
    target_old = old if expected_version is None else expected_version
    # Flush pending ORM changes (e.g. shift.checked_in_at set by caller)
    # BEFORE the core UPDATE: autoflush does not run before UPDATE, and
    # expiring would discard those unflushed changes.
    db.flush()
    result = db.execute(
        update(RoomState)
        .where(RoomState.room_id == room_id, RoomState.version == target_old)
        .values(version=target_old + 1, updated_at=_utcnow())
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


def _lock_room_state(db: Session, room_id: int) -> RoomState:
    """Serialize writers for one room within the current transaction.

    Postgres: SELECT ... FOR UPDATE takes the RoomState row lock.
    SQLite: ``with_for_update`` is a no-op (SQLite has a single writer lock);
    the CAS-with-expected in :func:`_reserve_room_version` provides the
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


def _reserve_room_version(db: Session, room_id: int) -> int:
    """Lock the room's RoomState row and CAS-bump it; return the expected
    (pre-bump) version callers must pass to ``_bump_room_version``.

    Acquiring the row lock *and* advancing the version in the same UPDATE is
    the per-room serialization point: another transaction doing the same can
    only proceed once the first commits (Postgres row lock / SQLite write
    lock), after which its pre-read expected version is stale and its CAS
    fails with 409. Call this BEFORE any check the lock must protect
    (e.g. shift overlap check), and add the protected row only after it.
    On failure the caller MUST rollback (the bump is rolled back too, so a
    rejected overlapping shift does not consume a version).
    """
    state = _lock_room_state(db, room_id)
    old = state.version
    db.flush()
    result = db.execute(
        update(RoomState)
        .where(RoomState.room_id == room_id, RoomState.version == old)
        .values(version=old + 1, updated_at=_utcnow())
    )
    db.expire(state)
    if result.rowcount == 0:
        raise HTTPException(status_code=409, detail="Room version conflict (concurrent update).")
    return old


def _conditional_transition(db: Session, patient_id, allowed, new_status, **values) -> bool:
    """Conditional patient status transition (Lane A CAS).

    UPDATE ... WHERE id AND status IN (allowed); rowcount 0 means the
    prior-status guard no longer matches (lost race / already moved on),
    so return False instead of overwriting. Caller owns the transaction:
    on False it rolls back and replays (idempotency hit) or raises 409.
    ``values`` carries extra column writes (called_at, ...); status and
    visit_step default to ``new_status``. ``patient_id`` may be an id or
    a Patient instance. ``allowed`` may be a single status or iterable.
    """
    pid = getattr(patient_id, "id", patient_id)
    prior = (allowed,) if isinstance(allowed, str) else tuple(allowed)
    vals = {"status": new_status, "visit_step": new_status, **values}
    vals.setdefault("status", new_status)
    vals.setdefault("visit_step", new_status)
    result = db.execute(
        update(Patient)
        .where(Patient.id == pid, Patient.status.in_(prior), care.at_reception())
        .values(**vals)
    )
    return result.rowcount != 0


def _seen_event(db: Session, patient_id: int, key: str | None):
    """Existing RoomEvent for this patient+idempotency_key, else None."""
    if not key:
        return None
    return (
        db.query(RoomEvent)
        .filter(RoomEvent.patient_id == patient_id,
                RoomEvent.idempotency_key == key.strip())
        .first()
    )


def _replay_assignment_by_key(db: Session, key: str | None, patient_id=None, room_id=None):
    if not key:
        return None
    existing = db.query(Assignment).filter(Assignment.idempotency_key == key).first()
    if existing and (existing.patient_id != patient_id or existing.room_id != room_id):
        raise HTTPException(409, 'Assignment request changed.')
    return existing


def _room_version(db: Session, room_id: int) -> int:
    state = db.query(RoomState).filter(RoomState.room_id == room_id).first()
    return state.version if state else 0


def _active_shift(db: Session, room_id: int, now: datetime) -> RoomShift | None:
    return (
        db.query(RoomShift)
        .filter(
            RoomShift.room_id == room_id,
            RoomShift.status == "open",
            RoomShift.open_at <= now,
            RoomShift.close_at > now,
        )
        .order_by(RoomShift.open_at.desc())
        .first()
    )


def _room_service_fetch(db: Session, room_id: int, service_code: str):
    """Single RoomService fetch per room returning (has_service, avg_minutes).

    Lane A hot path: replaces the two separate fetches in the old
    _has_service/_service_minutes pair (which queried RoomService twice).
    has_service is True when a service row matches after normalization,
    even if its avg_minutes is NULL; avg is that row's avg_minutes.
    """
    _t = _normalize_service(service_code)
    for svc in db.query(RoomService).filter(RoomService.room_id == room_id).all():
        if _normalize_service(svc.service_code) == _t:
            return True, svc.avg_minutes
    return False, None


def _service_minutes(db: Session, room_id: int, service_code: str) -> float | None:
    return _room_service_fetch(db, room_id, service_code)[1]


def _has_service(db: Session, room_id: int, service_code: str) -> bool:
    return _room_service_fetch(db, room_id, service_code)[0]


def _active_assignment(db: Session, patient_id: int) -> Assignment | None:
    return (
        db.query(Assignment)
        .filter(Assignment.patient_id == patient_id, Assignment.status == "active")
        .order_by(Assignment.assigned_at.desc())
        .first()
    )


def _room_patients(db: Session, room_id: int) -> list[Patient]:
    # Lane DEEP2-4: ONE JOIN query (was: assignment patient_ids, then a
    # second Patient IN query - two round-trips per room).
    return (
        db.query(Patient)
        .join(Assignment, Assignment.patient_id == Patient.id)
        .filter(Assignment.room_id == room_id, Assignment.status == "active")
        .all()
    )


def _summary_context(db: Session, room_ids: list[int], now: datetime) -> dict:
    """Lane DEEP2-4: batched per-room inputs for _room_summary, fetched with
    a constant number of IN queries regardless of room count:
    active shifts, room services, active patients (by room), last-assigned
    timestamps, and room versions. _room_summary(ctx=...) then adds zero
    queries per room (snapshot/live went 5-6 queries/room -> constant)."""
    ctx: dict = {
        "shifts": {}, "services": {}, "patients": {}, "versions": {},
        "last_assigned": {}, "active_assigned": {},
    }
    if not room_ids:
        return ctx
    # Active shift per room: latest open window containing now (same winner
    # as _active_shift's ORDER BY open_at DESC per room): fetch candidates
    # ordered, keep first per room.
    for sh in (
        db.query(RoomShift)
        .filter(RoomShift.room_id.in_(room_ids), RoomShift.status == "open",
                RoomShift.open_at <= now, RoomShift.close_at > now)
        .order_by(RoomShift.open_at.desc())
        .all()
    ):
        ctx["shifts"].setdefault(sh.room_id, sh)
    for svc in db.query(RoomService).filter(RoomService.room_id.in_(room_ids)).all():
        ctx["services"].setdefault(svc.room_id, []).append(svc)
    # Active assignments + their patients in ONE columns-only join
    # (was two full-ORM queries hydrating every Assignment/Patient row;
    # at 200k visits that materialization dominated _summary_context).
    # Semantics preserved exactly (pinned by test_realistic_rooms_perf2):
    # rows ordered assigned_at DESC, one entry per active assignment
    # (duplicate actives for one patient stay duplicated in
    # patients_by_room), last_assigned = max assigned_at per room.
    # Only the Patient fields _room_summary reads are fetched
    # (status/consulted_at/token_number + id); ctx entries are plain
    # namespaces, not ORM objects.
    from types import SimpleNamespace
    for a_rid, a_at, a_pid, p_status, p_token, p_consulted in (
        db.query(Assignment.room_id, Assignment.assigned_at, Assignment.patient_id,
                 Patient.status, Patient.token_number, Patient.consulted_at)
        .join(Patient, Assignment.patient_id == Patient.id)
        .filter(Assignment.room_id.in_(room_ids), Assignment.status == "active")
        .order_by(Assignment.assigned_at.desc())
        .all()
    ):
        ctx["active_assigned"].setdefault(a_rid, []).append(
            SimpleNamespace(room_id=a_rid, patient_id=a_pid, assigned_at=a_at)
        )
        prev = ctx["last_assigned"].get(a_rid)
        if prev is None or a_at > prev:
            ctx["last_assigned"][a_rid] = a_at
        if a_pid not in ctx["patients"]:
            ctx["patients"][a_pid] = SimpleNamespace(
                id=a_pid, status=p_status, token_number=p_token, consulted_at=p_consulted
            )
    # Map patients -> rooms from the active assignments fetched above.
    by_room: dict[int, list] = {}
    for rid, alist in ctx["active_assigned"].items():
        by_room[rid] = [ctx["patients"][a.patient_id] for a in alist if a.patient_id in ctx["patients"]]
    ctx["verified_shifts"] = operations.valid_duty_ids(db, ctx["shifts"].values())
    ctx["patients_by_room"] = by_room
    for st in db.query(RoomState).filter(RoomState.room_id.in_(room_ids)).all():
        ctx["versions"][st.room_id] = st.version
    return ctx


def _room_eligible(db: Session, room: Room, service_code: str, now: datetime):
    """Lane DEEP2-4 lightweight eligibility for assignment/transfer paths:
    only shift + service fetch (2 queries), NO median/durations/patients
    computation. Returns (eligible, summary_dict_or_None, shift). On
    ineligible the caller still needs the summary detail for its 409
    message - it calls _room_summary itself in that branch only."""
    shift = _active_shift(db, room.id, now)
    has_service, _avg = _room_service_fetch(db, room.id, service_code)
    eligible = bool(
        room.is_active and shift is not None and has_service and shift.accepts_new
        and shift.id in operations.valid_duty_ids(db, [shift])
    )
    return eligible, shift


def _room_summary(db: Session, room: Room, service_code: str, now: datetime, durations_by_room: dict | None = None, ctx: dict | None = None) -> dict:
    """Eligibility + estimated wait W for one room (spec section 7).

    W = remaining time of the visit holding the room position (full expected
    duration if called, time left if consulting) + expected duration of every
    waiting visit ahead in this room. Called visits are NOT counted as waiting.
    """
    if ctx is not None:
        shift = ctx["shifts"].get(room.id)
        _t = _normalize_service(service_code)
        has_service, _svc_avg = False, None
        for _svc in ctx["services"].get(room.id, []):
            if _normalize_service(_svc.service_code) == _t:
                has_service, _svc_avg = True, _svc.avg_minutes
                break
    else:
        shift = _active_shift(db, room.id, now)
        has_service, _svc_avg = _room_service_fetch(db, room.id, service_code)
    configured_avg = _svc_avg or DEFAULT_AVG_MINUTES
    durations=[]
    median = None
    if durations_by_room is not None:
        # Pre-aggregated in SQL (see _durations_by_room): {room_id: median|None}.
        median = durations_by_room.get(room.id)
    else:
        for pat in db.query(Patient).filter(Patient.department==service_code, Patient.completed_at.isnot(None), Patient.consulted_at.isnot(None)).all():
            if db.query(Assignment).filter(Assignment.patient_id==pat.id, Assignment.room_id==room.id).first():
                d=(pat.completed_at-pat.consulted_at).total_seconds()/60.0
                if d>0: durations.append(d)
        median = statistics.median(durations) if durations else None
    if median is None:
        median = configured_avg
    avg=median

    patients = ctx["patients_by_room"].get(room.id, []) if ctx is not None else _room_patients(db, room.id)
    waiting = [p for p in patients if p.status == "waiting"]
    called = [p for p in patients if p.status == "called"]
    consulting = [p for p in patients if p.status == "consulting"]

    remaining = 0.0
    if consulting:
        current = consulting[0]
        if current.consulted_at is not None:
            elapsed = (now - current.consulted_at).total_seconds() / 60.0
            remaining = max(0.0, avg - elapsed)
        else:
            remaining = avg
    elif called:
        remaining = avg

    verified = ctx["verified_shifts"] if ctx is not None else operations.valid_duty_ids(db, [shift])
    confirmed = shift is not None and shift.id in verified
    eligible = (
        room.is_active
        and shift is not None
        and has_service
        and shift.accepts_new
        and confirmed
    )

    if shift is None:
        position = "closed"
    elif not shift.accepts_new:
        position = "paused"
    elif not confirmed:
        position = "unconfirmed"
    elif consulting:
        position = "busy"
    elif called:
        position = "called"
    else:
        position = "ready"

    if ctx is not None:
        last_assigned = ctx["last_assigned"].get(room.id)
    else:
        last_assigned = None
        active_rows = (
            db.query(Assignment)
            .filter(Assignment.room_id == room.id, Assignment.status == "active")
            .order_by(Assignment.assigned_at.desc())
            .all()
        )
        if active_rows:
            last_assigned = active_rows[0].assigned_at

    return {
        "room_id": room.id,
        "code": room.code,
        "name": room.name,
        "department_code": room.department_code,
        "eligible": eligible,
        "position_status": position,
        "has_active_shift": shift is not None,
        "shift_id": shift.id if shift else None,
        "accepts_new": shift.accepts_new if shift else False,
        "staff_checked_in": confirmed,
        "supports_service": has_service,
        "waiting_count": len(waiting),
        "called_token": called[0].token_number if called else None,
        "consulting_token": consulting[0].token_number if consulting else None,
        "avg_minutes": avg,
        "estimated_wait_minutes": round(remaining + len(waiting) * avg, 1),
        "room_version": (ctx["versions"].get(room.id, 0) if ctx is not None else _room_version(db, room.id)),
        "last_assigned_at": _iso(last_assigned),
        "map_x": getattr(room,"map_x",None), "map_y": getattr(room,"map_y",None),
        "median_consult_minutes": median, "configured_avg_minutes": configured_avg,
        "last_signal_at": _iso(shift.last_signal_at) if shift and shift.last_signal_at else None,
        "signal_age_seconds": ((now-shift.last_signal_at).total_seconds() if shift and shift.last_signal_at else None),
        "signal_fresh": bool(shift and shift.last_signal_at and -SIGNAL_FRESH_SECONDS <= (now-shift.last_signal_at).total_seconds()<=SIGNAL_FRESH_SECONDS),
        "cadence_seconds": (SIGNAL_CADENCE_URGENT if (position in ("called","busy") or bool(called or consulting)) else SIGNAL_CADENCE_NORMAL),
        "_last_assigned_ts": last_assigned.timestamp() if last_assigned else 0.0,
    }


def _durations_by_room(db: Session, service_code: str | None = None) -> dict:
    """Median consult duration (minutes) per room, aggregated in SQL.

    Returns {room_id: median_minutes} for rooms with at least one valid
    duration; rooms absent from the dict fall back to the configured
    avg in _room_summary (same as the old empty-list case). Semantics
    preserved exactly (pinned by test_realistic_rooms_perf): JOIN
    assignments->patients, both timestamps NOT NULL, duration>0,
    optional department filter, statistics.median (odd: middle row;
    even: mean of the two middle rows). One row per room is pulled
    instead of every duration row (173.5k rows at 200k visits).
    """
    seconds = func.extract("epoch", Patient.completed_at - Patient.consulted_at)
    if db.get_bind().dialect.name == "postgresql":
        agg = func.percentile_cont(0.5).within_group(seconds / 60.0)
        q = (
            db.query(Assignment.room_id, agg)
            .join(Patient, Assignment.patient_id == Patient.id)
            .filter(
                Patient.completed_at.isnot(None),
                Patient.consulted_at.isnot(None),
                (Patient.completed_at - Patient.consulted_at) > timedelta(0),
            )
        )
        if service_code is not None:
            q = q.filter(Patient.department == service_code)
        return {rid: float(med) for rid, med in q.group_by(Assignment.room_id).all() if med is not None}
    # SQLite (tests/dev): no percentile_cont; middle-row(s) via window
    # functions, same median definition. extract(epoch) is unsupported,
    # so epoch seconds via strftime('%s') (exact integer seconds, unlike
    # julianday float drift) divided by 60 gives minutes.
    minutes = (cast(func.strftime("%s", Patient.completed_at), Float) - cast(func.strftime("%s", Patient.consulted_at), Float)) / 60.0
    base = (
        db.query(Assignment.room_id.label("room_id"), minutes.label("d"))
        .join(Patient, Assignment.patient_id == Patient.id)
        .filter(
            Patient.completed_at.isnot(None),
            Patient.consulted_at.isnot(None),
            minutes > 0,
        )
    )
    if service_code is not None:
        base = base.filter(Patient.department == service_code)
    ranked = base.subquery()
    rn = func.row_number().over(partition_by=ranked.c.room_id, order_by=ranked.c.d)
    n = func.count().over(partition_by=ranked.c.room_id)
    middle = (
        db.query(ranked.c.room_id, ranked.c.d, rn.label("rn"), n.label("n"))
        .subquery()
    )
    rows = db.query(middle.c.room_id, func.avg(middle.c.d)).filter(
        ((middle.c.n % 2 == 1) & (middle.c.rn == (middle.c.n + 1) / 2))
        | ((middle.c.n % 2 == 0) & middle.c.rn.in_([middle.c.n / 2, middle.c.n / 2 + 1]))
    ).group_by(middle.c.room_id).all()
    return {rid: float(med) for rid, med in rows if med is not None}


def _snapshot_payload(db: Session, service_code: str, now: datetime, claims=None) -> dict:
    rooms = db.query(Room).filter(Room.is_active == True).all()  # noqa: E712
    durations_by_room = _durations_by_room(db, _normalize_service(service_code))
    ctx = _summary_context(db, [r.id for r in rooms], now)
    summaries = [_room_summary(db, room, service_code, now, durations_by_room, ctx=ctx) for room in rooms]
    # Load counts remain visible for coordination; called tokens do not.
    # Error snapshots without an authenticated viewer fail closed as well.
    if operations.enabled():
        scope = None
        if claims and claims['role'] == 'staff':
            operations.require_any(db, claims, 'queue', 'doctor', 'clinical', 'dispatch', 'intake', 'shift')
            scope = operations.department_code(db, claims)
        foreign = set()
        if scope:
            foreign = {rid for rid, in db.query(Assignment.room_id).join(Patient, Patient.id == Assignment.patient_id).filter(
                Assignment.status == 'active', Patient.status.in_(('called','consulting')),
                func.lower(func.trim(func.coalesce(Patient.department, ''))) != scope)}
        for summary in summaries:
            if not scope or (summary['department_code'] or '').strip().lower() != scope or summary['room_id'] in foreign:
                summary['called_token'] = summary['consulting_token'] = None
    eligible = [s for s in summaries if s["eligible"]]
    eligible.sort(
        key=lambda s: (
            s["estimated_wait_minutes"],
            s["waiting_count"],
            s["_last_assigned_ts"],
        )
    )
    ineligible = [s for s in summaries if not s["eligible"]]
    for s in summaries:
        s.pop("_last_assigned_ts", None)
    return {
        "service": service_code,
        "generated_at": _iso(now),
        "recommended_room_code": eligible[0]["code"] if eligible else None,
        "eligible_rooms": eligible,
        "rooms": eligible + ineligible,
    }


def _transfer_suggestions_payload(db: Session, service_code: str, now: datetime, department=None) -> dict:
    """Advisory only: suggest moving waiting visits to a less loaded room.

    Reuses _room_summary (eligibility + estimated wait W). Only eligible
    rooms can be source or target. The best target is the first eligible,
    different room with a strictly lower estimated wait, ordered exactly
    like _snapshot_payload: wait asc, waiting asc, oldest last_assigned.
    Never mutates assignments.
    """
    rooms = db.query(Room).filter(Room.is_active.is_(True))
    if department is not None:
        rooms = rooms.filter(func.lower(func.trim(Room.department_code)) == department)
    rooms = rooms.all()
    durations_by_room = _durations_by_room(db, _normalize_service(service_code))
    ctx = _summary_context(db, [r.id for r in rooms], now)
    summaries = [_room_summary(db, room, service_code, now, durations_by_room, ctx=ctx) for room in rooms]
    eligible = [s for s in summaries if s["eligible"]]
    eligible.sort(
        key=lambda s: (
            s["estimated_wait_minutes"],
            s["waiting_count"],
            s["_last_assigned_ts"],
        )
    )
    suggestions = []
    for source in eligible:
        if source["waiting_count"] <= 0:
            continue
        target = next(
            (
                s
                for s in eligible
                if s["code"] != source["code"]
                and s["estimated_wait_minutes"] < source["estimated_wait_minutes"]
            ),
            None,
        )
        if target is None:
            continue
        saved = round(
            source["estimated_wait_minutes"] - target["estimated_wait_minutes"], 1
        )
        suggestions.append(
            {
                "source_room_code": source["code"],
                "target_room_code": target["code"],
                "source_waiting_count": source["waiting_count"],
                "target_waiting_count": target["waiting_count"],
                "source_estimated_wait_minutes": source["estimated_wait_minutes"],
                "target_estimated_wait_minutes": target["estimated_wait_minutes"],
                "saved_minutes": saved,
            }
        )
    # Largest saving first so the most useful suggestion leads the list.
    suggestions.sort(
        key=lambda s: (-s["saved_minutes"], -s["source_estimated_wait_minutes"])
    )
    return {
        "service": service_code,
        "generated_at": _iso(now),
        "suggestions": suggestions,
    }


def _visit_out(patient: Patient, assignment: Assignment | None = None, room: Room | None = None) -> dict:
    return {
        "id": patient.id,
        "patient_id": patient.id,
        "name": patient.name,
        "phone": patient.phone,
        "service": patient.department,
        "token_number": patient.token_number,
        "status": patient.status,
        "priority": patient.priority,
        "symptoms": patient.symptoms,
        "created_at": _iso(patient.created_at),
        "called_at": _iso(patient.called_at),
        "consulted_at": _iso(patient.consulted_at),
        "completed_at": _iso(patient.completed_at),
        "room_id": room.id if room else (assignment.room_id if assignment else None),
        "room_code": room.code if room else None,
        "assignment_id": assignment.id if assignment else None,
        "visit_step": getattr(patient,"visit_step",None) or patient.status,
    }


def _shift_out(shift: RoomShift) -> dict:
    return {
        "id": shift.id,
        "room_id": shift.room_id,
        "staff_name": shift.staff_name,
        "assigned_user_id": shift.assigned_user_id,
        "pending_user_id": shift.pending_user_id,
        "checked_in_by": shift.checked_in_by,
        "open_at": _iso(shift.open_at),
        "close_at": _iso(shift.close_at),
        "accepts_new": shift.accepts_new,
        "status": shift.status,
        "checked_in_at": _iso(shift.checked_in_at),
        "last_signal_at": _iso(shift.last_signal_at),
    }


def _assignment_out(assignment: Assignment, db: Session, patient: Patient | None = None) -> dict:
    room = db.query(Room).filter(Room.id == assignment.room_id).first()
    return {
        "id": assignment.id,
        "assignment_id": assignment.id,
        "patient_id": assignment.patient_id,
        "token_number": patient.token_number if patient else None,
        "room_id": assignment.room_id,
        "room_code": room.code if room else None,
        "shift_id": assignment.shift_id,
        "status": assignment.status,
        "reason": assignment.reason,
        "assigned_at": _iso(assignment.assigned_at),
        "closed_at": _iso(assignment.closed_at),
        "room_version": _room_version(db, assignment.room_id),
    }


def _conflict_with_snapshot(message: str, db: Session, service_code: str, now: datetime) -> HTTPException:
    return HTTPException(
        status_code=409,
        detail={"message": message, "snapshot": _snapshot_payload(db, service_code, now)},
    )


def _get_patient_or_404(db: Session, patient_id: int) -> Patient:
    # Route ids beyond SQLite int64 overflow the driver (500) before the
    # query can miss; no real row can carry such an id, so 404 directly.
    if not isinstance(patient_id, int) or isinstance(patient_id, bool) or not (-2**63 <= patient_id < 2**63):
        raise HTTPException(status_code=404, detail="Patient not found")
    patient = db.query(Patient).filter(Patient.id == patient_id).first()
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found")
    return patient


def _get_room_or_404(db: Session, room_id: int) -> Room:
    room = db.query(Room).filter(Room.id == room_id).first()
    if not room:
        raise HTTPException(status_code=404, detail="Room not found")
    return room


# ---------------------------------------------------------------------------
# Rooms (UC09, minimal)
# ---------------------------------------------------------------------------

def _has_control(v):
    return isinstance(v, str) and any((ord(c) < 32 and c not in "\t\n") or ord(c) == 127 for c in v)


def _reject_control(v):
    if _has_control(v) or (isinstance(v, list) and any(_has_control(x) for x in v)):
        raise ValueError("control characters are not allowed")
    return v


class RoomServiceIn(BaseModel):
    service_code: str = Field(..., min_length=1, max_length=50)
    avg_minutes: float | None = Field(default=None, gt=0, le=240)

    _ctrl_service_code = field_validator("service_code", mode="before")(lambda cls, v: _reject_control(v))


CLINIC_ZONES = ("west", "main", "east")
CLINIC_CATEGORIES = ("kham", "canlam", "capcuu", "dichvu", "hanhchinh", "daotao")


class RoomCreate(BaseModel):
    code: str = Field(..., min_length=1, max_length=20)
    name: str = Field(..., min_length=1, max_length=120)
    name_vi: str | None = Field(default=None, max_length=120)
    name_en: str | None = Field(default=None, max_length=120)
    zone: str | None = Field(default=None, max_length=20)
    category: str | None = Field(default=None, max_length=20)
    doctor_display: str | None = Field(default=None, max_length=120)
    hours_display: str | None = Field(default=None, max_length=120)
    services_display: list[str] = Field(default_factory=list, max_length=50)
    department_code: str | None = Field(default=None, max_length=50)
    services: list[RoomServiceIn] = Field(default_factory=list, max_length=50)
    map_x: float | None = Field(default=None, ge=0, le=MAP_MAX_X)
    map_y: float | None = Field(default=None, ge=0, le=MAP_MAX_Y)

    _ctrl_display = field_validator("name_vi", "name_en", "doctor_display", "hours_display", "department_code", "services_display", mode="before")(lambda cls, v: _reject_control(v))


def _manager_rooms(db, claims, query):
    if operations.manager_scope(db, claims) is not None:
        query = query.filter(func.lower(func.trim(Room.department_code)) == operations.department_code(db, claims))
    return query


def _manage_room(db, claims, action, target, department):
    scope = None
    if operations.enabled() and not (action == "shift.create" and claims.get("exception") is True):
        operations.require_department(db, claims, department)
        scope = operations.manager_scope(db, claims)
    operations.manage(db, claims, action, target, department_id=scope)


@router.post("", status_code=201)
def create_room(payload: RoomCreate, db: Session = Depends(get_db),
                 claims: dict = Depends(require_role("admin", "hospital"))):
    if not operations.enabled() and isinstance(claims, dict) and claims["role"] != "admin":
        raise HTTPException(403, "Admin required.")
    code = payload.code.strip().upper()
    department = (payload.department_code or "").strip().lower() if operations.enabled() else _normalize_service(payload.department_code)
    _manage_room(db, claims, "room.create", code, department)
    if operations.enabled() and not db.query(Department.id).filter(
            func.lower(Department.code) == department, Department.is_active.is_(True)).first():
        raise HTTPException(422, 'An active department is required.')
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


@router.get("")
def list_rooms(db: Session = Depends(get_db), claims: dict = Depends(require_role(*STAFF, "hospital"))):
    if isinstance(claims, dict) and claims["role"] == "hospital" and not operations.enabled():
        raise HTTPException(403, "Staff or admin required.")
    # Lane DEEP2-4: selectinload services in ONE extra query (was room.services
    # lazy-load per room).
    rooms = db.query(Room).options(_selectinload(Room.services)).filter(Room.is_active.is_(True))
    if operations.enabled() and claims["role"] == "hospital":
        rooms = _manager_rooms(db, claims, rooms)
    return [
        {
            "id": room.id,
            "code": room.code,
            "name": room.name,
            "department_code": room.department_code, "map_x": getattr(room,"map_x",None), "map_y": getattr(room,"map_y",None),
            "services": [
                {"service_code": s.service_code, "avg_minutes": s.avg_minutes}
                for s in room.services
            ],
        }
        for room in rooms
    ]


# ---------------------------------------------------------------------------
# Shifts (UC05 / roadmap UC01)
# ---------------------------------------------------------------------------

class ShiftCreate(BaseModel):
    assigned_user_id: int | None = Field(None, gt=0, le=2147483647)
    room_id: int
    staff_name: str = Field(..., min_length=1, max_length=120)
    open_at: datetime
    close_at: datetime
    accepts_new: bool = True


@router.post("/shifts", status_code=201)
def create_shift(payload: ShiftCreate, db: Session = Depends(get_db),
                 claims: dict = Depends(require_role("admin", "hospital"))):
    if not operations.enabled() and isinstance(claims, dict) and claims["role"] != "admin":
        raise HTTPException(403, "Admin required.")
    room = _get_room_or_404(db, payload.room_id)
    if not room.is_active:
        raise HTTPException(status_code=409, detail="Room is deactivated.")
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
    overlap = None
    shift = None
    for _attempt in range(5):
        _manage_room(db, claims, "shift.create", str(room.id), room.department_code)
        if operations.enabled():
            _validate_assignee(db, payload.assigned_user_id, room.id)
        try:
            expected_version = _reserve_room_version(db, room.id)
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
                    f"({_iso(overlap.open_at)} .. {_iso(overlap.close_at)})."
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
            last_signal_at=None if operations.enabled() else _utcnow(),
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
    return _shift_out(shift)


def _locked_shift(db, shift_id):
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


def _decision(room, shift, now, uid, permitted, action):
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


def _actions(room, shift, now, uid, permitted):
    result = {}
    for action in ("check_in", "signal"):
        reason = _decision(room, shift, now, uid, permitted, action)
        result[action] = {"allowed": reason == "OK", "reason_code": reason}
    return result


def _authorize_shift(db, claims, room, shift, now, action):
    operations.require_cap(db, claims, "shift", room_id=room.id)
    uid = int(claims["sub"])
    reason = _decision(room, shift, now, uid, claims["role"] == "staff", action)
    if reason != "OK":
        raise HTTPException(403 if reason in ("NOT_ASSIGNED", "CAPABILITY_DENIED", "ALREADY_CLAIMED") else 409, reason)
    return uid


def _shift_inventory(db, claims, mine):
    if not operations.enabled():
        raise HTTPException(404, "Not enabled")
    uid = int(claims["sub"])
    now = _utcnow()
    query = db.query(RoomShift, Room).join(Room, Room.id == RoomShift.room_id).filter(
        RoomShift.status == "open", RoomShift.close_at > now)
    allowed = set()
    if mine:
        allowed = operations.shift_rooms(db, uid)
        query = query.filter((RoomShift.assigned_user_id == uid) | (RoomShift.pending_user_id == uid))
    else:
        query = _manager_rooms(db, claims, query)
    return {"shifts": [dict(_shift_out(s), room_code=r.code, room_name=r.name,
                            actions=_actions(r, s, now, uid, r.id in allowed))
                       for s, r in query.order_by(RoomShift.open_at, RoomShift.id)]}


@router.get("/shifts/mine")
def my_shifts(db: Session = Depends(get_db), claims: dict = Depends(require_role("staff"))):
    return _shift_inventory(db, claims, True)


@router.get("/shifts")
def managed_shifts(db: Session = Depends(get_db), claims: dict = Depends(require_role("hospital"))):
    return _shift_inventory(db, claims, False)


class HandoverIn(BaseModel):
    assigned_user_id: int | None = Field(..., gt=0, le=2147483647)


@router.post("/shifts/{shift_id}/handover")
def handover_shift(shift_id: int, payload: HandoverIn, db: Session = Depends(get_db),
                   claims: dict = Depends(require_role("hospital"))):
    if not operations.enabled():
        raise HTTPException(404, "Not enabled")
    shift = _locked_shift(db, shift_id)
    room = _get_room_or_404(db, shift.room_id)
    _manage_room(db, claims, "shift.handover", str(shift.id), room.department_code)
    if not room.is_active or shift.status != "open" or shift.close_at <= _utcnow():
        raise HTTPException(409, "SHIFT_INACTIVE")
    if payload.assigned_user_id is not None:
        _validate_assignee(db, payload.assigned_user_id, room.id)
        if payload.assigned_user_id == shift.assigned_user_id:
            raise HTTPException(409, "Already assigned.")
    shift.pending_user_id = payload.assigned_user_id
    shift.accepts_new = False
    _bump_room_version(db, room.id)
    db.commit()
    return _shift_out(shift)


@router.post("/shifts/{shift_id}/check-in")
def check_in_shift(shift_id: int, db: Session = Depends(get_db), claims: dict = Depends(require_role(*STAFF))):
    if operations.enabled():
        shift = _locked_shift(db, shift_id)
        room = _get_room_or_404(db, shift.room_id)
        now = _utcnow()
        uid = _authorize_shift(db, claims, room, shift, now, "check_in")
        if shift.pending_user_id == uid:
            shift.assigned_user_id = uid
            shift.staff_name = db.get(User, uid).name
            shift.pending_user_id = None
            shift.accepts_new = True
        elif shift.checked_in_at is not None:
            return _shift_out(shift)
        shift.checked_in_by = uid
        shift.checked_in_at = shift.last_signal_at = now
        operations.audit(db, claims, "shift.check_in", str(shift.id))
        _bump_room_version(db, room.id)
        db.commit()
        return _shift_out(shift)
    shift = db.query(RoomShift).filter(RoomShift.id == shift_id).first()
    if not shift:
        raise HTTPException(status_code=404, detail="Shift not found")
    if shift.checked_in_at is not None:
        # Lane A: already checked in -> idempotent no-op ack, no extra bump.
        return _shift_out(shift)
    _room = db.query(Room).filter(Room.id == shift.room_id).first()
    if _room is not None and not _room.is_active:
        raise HTTPException(status_code=409, detail="Room is deactivated.")
    now = _utcnow()
    # Race fix (race-test lane): conditional UPDATE only while still
    # unchecked. Concurrent losers' UPDATE matches 0 rows (rowcount==0)
    # instead of overwriting the winner's checked_in_at with a fresh
    # timestamp (each loser also bumped RoomState). Loser rolls back its
    # bump, re-reads the winner's committed shift, and acks it. The room
    # version bump below happens only on the winning transaction, so a
    # concurrent check-in burst nets exactly +1 version.
    _cas = db.execute(
        update(RoomShift)
        .where(RoomShift.id == shift.id, RoomShift.checked_in_at.is_(None))
        .values(checked_in_at=now, last_signal_at=now)
    )
    if _cas.rowcount == 0:
        db.rollback()
        _fresh = db.query(RoomShift).filter(RoomShift.id == shift_id).first()
        if _fresh is not None and _fresh.checked_in_at is not None:
            return _shift_out(_fresh)
        raise HTTPException(status_code=409, detail="Check-in conflict (concurrent update).")
    db.expire(shift)
    try:
        _bump_room_version(db, shift.room_id)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Check-in conflict (concurrent update).")
    db.refresh(shift)
    return _shift_out(shift)


# ---------------------------------------------------------------------------
# Snapshot (UC02 / UC08)
# ---------------------------------------------------------------------------

@router.get("/snapshot", dependencies=[Depends(require_role("staff", "admin", "hospital"))])
def get_snapshot(service: str = Query(..., max_length=MAX_SERVICE_LEN), db: Session = Depends(get_db),
                 claims: dict = Depends(require_role('staff','admin','hospital'))):
    return _snapshot_payload(db, _bounded_service(service), _utcnow(), claims)


def _catalog_services_display(room: Room) -> list:
    raw = getattr(room, "services_display", None)
    if not raw:
        return []
    try:
        parsed = json.loads(raw)
    except (ValueError, TypeError):
        return []
    return parsed if isinstance(parsed, list) else []


def _live_room_row(db: Session, room: Room, now: datetime, durations_by_room: dict | None = None, ctx: dict | None = None) -> dict:
    """Aggregate-only live row for clinic maps: no patient-level fields.

    Lane A: durations are passed precomputed globally by get_rooms_live, so
    _room_summary never falls back to its per-room durations loop.
    Lane DEEP2-4: ctx (batched summary inputs) is passed too, and
    service_codes come from ctx services instead of lazy-loading
    room.services per room.
    """
    summary = _room_summary(db, room, room.department_code or "", now, durations_by_room, ctx=ctx)
    position = summary["position_status"]
    return {
        "code": room.code,
        "room_id": room.id,
        "name": room.name,
        "department_code": room.department_code,
        "name_vi": getattr(room, "name_vi", None) or room.name,
        "name_en": getattr(room, "name_en", None),
        "zone": getattr(room, "zone", None),
        "category": getattr(room, "category", None),
        "doctor_display": getattr(room, "doctor_display", None),
        "hours_display": getattr(room, "hours_display", None),
        "services_display": _catalog_services_display(room),
        "service_codes": ([s.service_code for s in ctx["services"].get(room.id, [])] if ctx is not None else [s.service_code for s in room.services]),
        "open": position in LIVE_OPEN_POSITIONS,
        "position_status": position,
        "queue_now": summary["waiting_count"] + (1 if summary["called_token"] is not None else 0),
        "wait_mins": (round(summary["estimated_wait_minutes"]) if position in LIVE_OPEN_POSITIONS else None),
        "room_version": summary["room_version"],
        "map_x": getattr(room, "map_x", None),
        "map_y": getattr(room, "map_y", None),
    }


@router.get("/live", dependencies=[Depends(require_role("staff", "admin", "hospital"))])
def get_rooms_live(db: Session = Depends(get_db)):
    """Service-less aggregate snapshot keyed by room code for clinic maps."""
    now = _utcnow()
    rooms = db.query(Room).filter(Room.is_active == True).all()  # noqa: E712
    durations_by_room = _durations_by_room(db)  # global, once for all rooms
    ctx = _summary_context(db, [r.id for r in rooms], now)
    return {
        "generated_at": _iso(now),
        "rooms": [_live_room_row(db, room, now, durations_by_room, ctx=ctx) for room in rooms],
    }


@router.get("/transfer-suggestions", dependencies=[Depends(require_role(*STAFF))])
def get_transfer_suggestions(service: str = Query(..., max_length=MAX_SERVICE_LEN), db: Session = Depends(get_db), claims: dict = Depends(require_role(*STAFF))):
    operations.require_any(db, claims, "dispatch")
    dept = operations.department_code(db, claims) if operations.enabled() else None
    return _transfer_suggestions_payload(db, _bounded_service(service), _utcnow(), dept)


def _needs_room(db):
    # Online tickets join the department queue directly. Keep that status until
    # an actual placement wins; a room queue also uses 'waiting'.
    active = db.query(Assignment.id).filter(
        Assignment.patient_id == Patient.id, Assignment.status == 'active'
    ).exists()
    return (Patient.status.in_((AWAITING, 'waiting')) & care.at_reception()
            & (Patient.created_at >= _today_start_utc()) & ~active)


@router.get("/awaiting", dependencies=[Depends(require_role(*STAFF))])
def list_awaiting(
    limit: int | None = Query(None, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    claims: dict = Depends(require_role(*STAFF)),
):
    operations.require_any(db, claims, "intake", "dispatch")
    # BUILD10 pagination (coordinator-approved BUILD9 proposal):
    # no limit -> today's plain list byte-identical (no count query).
    # With limit -> SQL ORDER BY created_at,token,id + LIMIT/OFFSET;
    # dict {awaiting, awaiting_total} only when truly truncated
    # (same pattern as /patients BUILD7/8 and journey events_total).
    if limit is not None and not isinstance(limit, int):
        limit = None  # direct-call Query sentinel unwrap (BUILD4 pattern)
    q = (
        db.query(Patient)
        .filter(_needs_room(db))
        .order_by(Patient.created_at.asc(), Patient.token_number.asc(), Patient.id.asc())
    )
    if operations.enabled():
        q = q.filter(func.lower(func.trim(Patient.department)) == operations.department_code(db, claims))
    if limit is None:
        return [_visit_out(p) for p in q]
    total = q.count()
    page = q.limit(limit).offset(offset).all()
    out = [_visit_out(p) for p in page]
    if total > offset + len(out) or offset > 0:
        return {"awaiting": out, "awaiting_total": total}
    return out


@router.get('/dispatch-board')
def dispatch_board(service: str = Query(..., max_length=MAX_SERVICE_LEN),
                   db: Session = Depends(get_db), claims: dict = Depends(require_role(*STAFF))):
    """One authenticated refresh for live room load and transferable tickets, not N requests."""
    operations.require_any(db, claims, 'dispatch')
    scope = operations.department_code(db, claims) if operations.enabled() else None
    snapshot = _snapshot_payload(db, _bounded_service(service), _utcnow(), claims)
    if scope:
        rooms = [r for r in snapshot['rooms'] if (r['department_code'] or '').strip().lower() == scope]
        snapshot['rooms'] = rooms
        snapshot['eligible_rooms'] = [r for r in rooms if r['eligible']]
        snapshot['recommended_room_code'] = next((r['code'] for r in rooms if r['eligible']), None)
    ids = [r['room_id'] for r in snapshot['rooms']]
    queues = {rid: [] for rid in ids}
    if ids:
        rows = (db.query(Patient, Assignment).join(Assignment, Assignment.patient_id == Patient.id)
                .filter(Assignment.status == 'active', Assignment.room_id.in_(ids),
                        Patient.status == 'waiting', care.at_reception(), Patient.created_at >= _today_start_utc()))
        if scope:
            rows = rows.filter(func.lower(func.trim(Patient.department)) == scope)
        for p, a in rows.order_by(Patient.created_at, Patient.id):
            queues[a.room_id].append(dict(id=p.id, patient_id=p.id, name=p.name, service=p.department,
                token_number=p.token_number, status=p.status, assignment_id=a.id, room_id=a.room_id))
    return {'snapshot': snapshot, 'queues': queues}


@router.get("/{room_id}/queue", dependencies=[Depends(require_role(*STAFF))])
def room_queue(room_id: int, db: Session = Depends(get_db), claims: dict = Depends(require_role(*STAFF))):
    operations.require_any(db, claims, "queue", "doctor", "clinical", "dispatch")
    room = _get_room_or_404(db, room_id)
    operations.require_department(db, claims, room.department_code)
    # Lane DEEP2-4: SQL-side priority ordering (emergency<elderly/
    # pregnant<follow_up<regular<other, then token) + JOIN patients and
    # their active assignment in ONE query (was: patients JOIN (1) +
    # Python sort + separate Assignment query re-fetching the same rows).
    _prio = case(
        (Patient.priority == "emergency", 1),
        (Patient.priority.in_(("elderly", "pregnant")), 2),
        (Patient.priority == "follow_up", 3),
        else_=4,
    )
    rows = (
        db.query(Patient, Assignment)
        .join(Assignment, Assignment.patient_id == Patient.id)
        .filter(
            Assignment.room_id == room_id,
            Assignment.status == "active",
            Patient.status.in_(ACTIVE_STATUSES),
        )
        .order_by(_prio.asc(), Patient.token_number.asc())
        .all()
    )
    if operations.enabled():
        scope = operations.department_code(db, claims)
        rows = [(p, a) for p, a in rows if (p.department or '').strip().lower() == scope]
    return [_visit_out(p, a) for p, a in rows]


# ---------------------------------------------------------------------------
# Reception intake (UC01)
# ---------------------------------------------------------------------------

class VisitCreate(BaseModel):
    additional_member: bool = Field(default=False, strict=True)
    name: str = Field(..., min_length=1, max_length=120)
    age: int
    phone: PatientPhone | None = None
    email: EmailStr | None = None

    @model_validator(mode='after')
    def resolve_owner(self):
        if email_only():
            if self.phone is not None or not self.email:
                raise ValueError('Use email only')
            self.phone = mailbox_owner(self.email)
            self.email = None
        elif not self.phone or self.email is not None:
            raise ValueError('Invalid account identifier')
        return self

    service: str = Field(..., min_length=1, max_length=50)
    priority: Literal["emergency", "elderly", "pregnant", "follow_up", "regular"] | None = Field(default="regular")
    symptoms: str | None = Field(default=None, max_length=1000)
    idempotency_key: str = Field(..., min_length=1, max_length=128)

    _ctrl_visit = field_validator("name", "symptoms", "idempotency_key", "service", mode="before")(lambda cls, v: _reject_control(v))


@router.post("/visits")
def create_reception_visit(payload: VisitCreate, db: Session = Depends(get_db), claims: dict = Depends(require_role(*STAFF))):
    if operations.enabled():
        operations.require_cap(db, claims, 'intake')
        operations.require_department(db, claims, _bounded_service(payload.service))
        if payload.priority not in (None, 'regular'):
            operations.require_cap(db, claims, 'priority')
    if payload.priority not in (None, "regular") and claims["role"] != "staff":
        raise HTTPException(403, "Priority assessment requires clinical staff.")
    # Unified phone lock: serialize idempotency check + active-visit check
    # + token allocation + insert per phone (PG advisory xact lock +
    # process lock; see database.phone_intake_lock). Without it, two
    # diff-key intakes for one phone both pass the active check (TOCTOU).
    for attempt in range(12):
        with _phone_intake_lock(db, payload.phone):
            result = _create_reception_visit_locked(payload, db)
            if result is not None:
                return result
        time.sleep(0.02 * (attempt + 1))
    raise HTTPException(status_code=409, detail="Token allocation is contended; please retry.")


def _create_reception_visit_locked(payload: VisitCreate, db: Session = Depends(get_db)):
    from schemas.patient import check_family_intake, member_name

    def replay(row):
        if operations.enabled() and row.department != _bounded_service(payload.service):
            raise HTTPException(409, 'Intake request changed.')
        if row.phone != payload.phone or member_name(row.name) != member_name(payload.name) or row.age != payload.age:
            raise HTTPException(409, "Intake key already used for another patient.")
        return _visit_out(row)

    key = payload.idempotency_key.strip()
    existing = db.query(Patient).filter(Patient.intake_key == key).first()
    if existing:
        return replay(existing)

    name = payload.name.strip()
    if not name:
        raise HTTPException(status_code=422, detail="Patient name cannot be empty.")
    if not 1 <= payload.age <= 120:
        raise HTTPException(status_code=422, detail="Age must be between 1 and 120.")
    service = _bounded_service(payload.service)
    # Priority is additionally Literal-validated at the schema edge; this
    # normalizes case/whitespace defensively before it is persisted.
    priority = (payload.priority or "regular").strip().lower()
    if priority not in ALLOWED_PRIORITIES:
        raise HTTPException(status_code=422, detail=f"Unknown priority '{priority}'.")
    known_service = next((s for s in db.query(RoomService).all() if _normalize_service(s.service_code)==service),None) or next((d for d in db.query(Department).all() if _normalize_service(d.code)==service),None)
    if known_service is None:
        raise HTTPException(status_code=422, detail=f"Unknown service '{service}'.")

    today_start = _today_start_utc()
    created_now = _utcnow()
    token_day = _ict_day_of_created(created_now)
    visits = db.query(Patient).filter(
        Patient.phone == payload.phone,
        Patient.status.in_(ACTIVE_STATUSES + (AWAITING,)),
        Patient.created_at >= today_start,
        Patient.created_at < today_start + timedelta(days=1),
    ).all()
    check_family_intake(visits, name, payload.age, payload.additional_member)
    last = (
        db.query(Patient)
        .filter(Patient.department == service, Patient.created_at >= today_start)
        .order_by(Patient.token_number.desc())
        .first()
    )
    patient = Patient(
        name=name,
        age=payload.age,
        phone=payload.phone,
        department=service,
        token_number=care.next_number(db, service, today_start, last.token_number if last else 0),
        token_day=token_day,
        status=AWAITING,
        symptoms=(payload.symptoms or "").strip() or None,
        priority=priority,
        created_at=created_now,
        intake_key=key, visit_step="awaiting_assignment",
    )
    db.add(patient)
    try:
        db.commit()
    except IntegrityError as _exc:
        db.rollback()
        existing2 = db.query(Patient).filter(Patient.intake_key == key).first()
        if existing2:
            return replay(existing2)
        if _is_token_violation(_exc):
            return None
        raise
    db.refresh(patient)
    return _visit_out(patient)


# ---------------------------------------------------------------------------
# Assignments and transfer (UC02 / UC04)
# ---------------------------------------------------------------------------

class AssignmentCreate(BaseModel):
    patient_id: int
    room_id: int
    expected_room_version: int
    idempotency_key: str = Field(..., min_length=1, max_length=128)

    _ctrl_key = field_validator("idempotency_key", mode="before")(lambda cls, v: _reject_control(v))


@router.post("/assignments", dependencies=[Depends(require_role(*STAFF))])
def create_assignment(payload: AssignmentCreate, db: Session = Depends(get_db),
        claims: dict = Depends(require_role(*STAFF))):
    if operations.enabled():
        operations.require_cap(db, claims, 'dispatch', room_id=payload.room_id)
        operations.visit_scope(db, claims, _get_patient_or_404(db, payload.patient_id), 'dispatch')
    key = payload.idempotency_key.strip()
    existing = (
        db.query(Assignment).filter(Assignment.idempotency_key == key).first()
    )
    if existing:
        if (existing.patient_id != payload.patient_id or existing.room_id != payload.room_id):
            raise HTTPException(409, 'Assignment request changed.')
        return _assignment_out(existing, db, _get_patient_or_404(db, existing.patient_id))

    patient = _get_patient_or_404(db, payload.patient_id)
    if (patient.status not in (AWAITING, 'waiting') or patient.visit_step == care.HOLD
            or _to_naive_utc(patient.created_at) < _today_start_utc()
            or _active_assignment(db, patient.id) is not None):
        raise HTTPException(
            status_code=409,
            detail=(
                f"Visit #{patient.token_number} is '{patient.status}', not awaiting "
                "assignment. Use the transfer endpoint to move a waiting visit."
            ),
        )
    room = _get_room_or_404(db, payload.room_id)
    now = _utcnow()
    # Lane DEEP2-4: eligibility-only check (shift+service, 2 queries); full
    # summary (median/waits/patients) computed ONLY for the 409 detail.
    _eligible, _shift = _room_eligible(db, room, patient.department, now)
    if not _eligible:
        summary = _room_summary(db, room, patient.department, now)
        raise HTTPException(
            status_code=409,
            detail={
                "message": f"Room {room.code} cannot accept this visit now.",
                "room": {k: v for k, v in summary.items() if not k.startswith("_")},
            },
        )
    if _room_version(db, room.id) != payload.expected_room_version:
        raise _conflict_with_snapshot(
            f"Room {room.code} changed since you looked. Review the fresh snapshot.",
            db,
            patient.department,
            now,
        )

    shift = _active_shift(db, room.id, now)
    assignment = Assignment(
        patient_id=patient.id,
        room_id=room.id,
        shift_id=shift.id if shift else None,
        status="active",
        idempotency_key=key,
        assigned_at=now,
    )
    # Claim the patient before staging the INSERT: autoflush must not make
    # our own pending assignment satisfy the active-assignment exclusion.
    try:
        cas = db.execute(
            update(Patient)
            .where(Patient.id == patient.id, _needs_room(db), Patient.department == patient.department,
                   Patient.token_number == patient.token_number)
            .values(status="waiting")
            .execution_options(synchronize_session=False)
        )
    except IntegrityError:
        # A lost claim must not generate a second assignment.
        db.rollback()
        existing2 = _replay_assignment_by_key(db, key, payload.patient_id, payload.room_id)
        if existing2:
            return _assignment_out(existing2, db, _get_patient_or_404(db, existing2.patient_id))
        raise _conflict_with_snapshot(
            "Visit already has an active room assignment.",
            db, patient.department, now,
        )
    if cas.rowcount == 0:
        db.rollback()
        existing2 = _replay_assignment_by_key(db, key, payload.patient_id, payload.room_id)
        if existing2:
            return _assignment_out(existing2, db, _get_patient_or_404(db, existing2.patient_id))
        raise HTTPException(status_code=409, detail=f"Visit #{patient.token_number} is no longer awaiting assignment.")
    db.add(assignment)
    try:
        _bump_room_version(db, room.id, expected_version=payload.expected_room_version)
    except HTTPException:
        db.rollback()
        raise _conflict_with_snapshot(
            f"Room {room.code} changed since you looked. Review the fresh snapshot.",
            db, patient.department, now,
        )
    except IntegrityError:
        # Lane A: bump's internal flush can hit R2/idempotency unique -
        # treat exactly like the commit-path IntegrityError below.
        db.rollback()
        existing2 = _replay_assignment_by_key(db, key, payload.patient_id, payload.room_id)
        if existing2:
            return _assignment_out(existing2, db, _get_patient_or_404(db, existing2.patient_id))
        raise _conflict_with_snapshot(
            "Visit already has an active room assignment.",
            db, patient.department, now,
        )
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        existing2 = _replay_assignment_by_key(db, key, payload.patient_id, payload.room_id)
        if existing2:
            return _assignment_out(existing2, db, _get_patient_or_404(db, existing2.patient_id))
        # R2: a concurrent active assignment for this patient won (partial
        # unique index). Replay-or-409 semantics: no key match -> snapshot 409.
        raise _conflict_with_snapshot(
            "Visit already has an active room assignment.",
            db, patient.department, now,
        )
    db.refresh(assignment)
    db.refresh(patient)
    return _assignment_out(assignment, db, patient)


class TransferCreate(BaseModel):
    patient_id: int
    to_room_id: int
    expected_assignment_id: int | None = Field(default=None, gt=0)
    expected_from_version: int
    expected_to_version: int
    reason: str | None = Field(default=None, max_length=500)
    idempotency_key: str | None = Field(default=None, max_length=128)

    _ctrl_reason = field_validator("reason", "idempotency_key", mode="before")(lambda cls, v: _reject_control(v))


@router.post("/assignments/transfer", dependencies=[Depends(require_role(*STAFF))])
def transfer_visit(payload: TransferCreate, db: Session = Depends(get_db),
        claims: dict = Depends(require_role(*STAFF))):
    if operations.enabled():
        operations.require_cap(db, claims, 'dispatch', room_id=payload.to_room_id)
        operations.visit_scope(db, claims, _get_patient_or_404(db, payload.patient_id), 'dispatch')
    if payload.idempotency_key:
        existing = (
            db.query(Assignment)
            .filter(Assignment.idempotency_key == payload.idempotency_key.strip())
            .first()
        )
        if existing:
            if (existing.patient_id != payload.patient_id or existing.room_id != payload.to_room_id):
                raise HTTPException(409, 'Transfer request changed.')
            return _assignment_out(
                existing, db, _get_patient_or_404(db, existing.patient_id)
            )

    patient = _get_patient_or_404(db, payload.patient_id)
    current = _active_assignment(db, patient.id)
    if current is None:
        raise HTTPException(
            status_code=409, detail="Visit has no active room assignment to transfer."
        )
    if payload.expected_assignment_id is not None and current.id != payload.expected_assignment_id:
        raise HTTPException(409, 'Room assignment changed. Refresh and select the visit again.')
    if patient.status != "waiting":
        raise HTTPException(
            status_code=409,
            detail=f"Only waiting visits can transfer; this visit is '{patient.status}'.",
        )
    target = _get_room_or_404(db, payload.to_room_id)
    if target.id == current.room_id:
        raise HTTPException(status_code=422, detail="Visit is already in that room.")

    now = _utcnow()
    _eligible, _shift = _room_eligible(db, target, patient.department, now)
    if not _eligible:
        summary = _room_summary(db, target, patient.department, now)
        raise HTTPException(
            status_code=409,
            detail={
                "message": f"Room {target.code} cannot accept this visit now.",
                "room": {k: v for k, v in summary.items() if not k.startswith("_")},
            },
        )
    if (
        _room_version(db, current.room_id) != payload.expected_from_version
        or _room_version(db, target.id) != payload.expected_to_version
    ):
        raise _conflict_with_snapshot(
            "A room changed since you looked. Review the fresh snapshot.",
            db,
            patient.department,
            now,
        )

    source = _get_room_or_404(db, current.room_id)
    operations.require_department(db, claims, source.department_code)
    shift = _active_shift(db, target.id, now)
    # Lane A: lock both RoomStates in increasing room_id order BEFORE the
    # flush, so the whole flush+bump+commit region below is serialized
    # against opposite-direction transfers and R2 conflicts surface inside
    # the integrity region (replay/409), never as a bare 500.
    for _rid in sorted({source.id, target.id}):
        _lock_room_state(db, _rid)
    # Re-read the active assignment UNDER the room locks: a concurrent
    # transfer may have committed between the unlocked read above and
    # here, moving the visit to a third room. Without this re-check the
    # loser closes a stale row, inserts its own active row, and both
    # transfers succeed as a chain (A->B then B->C) despite both carrying
    # the pre-race expected_from_version for A. If the active row changed,
    # treat as a version conflict (payload expectations are stale).
    # NOTE: the re-read must run with populate_existing -- the session may
    # already hold the (now-stale) active row in its identity map from the
    # unlocked read above, and a plain expire() of that instance does not
    # stop _active_assignment's filtered query from returning the cached
    # object without re-reading committed columns when the winner's row
    # was inserted in a separate transaction (PG read-committed: the row
    # the query matches is the winner's new active row, but identity-map
    # caching can hand back the stale instance). populate_existing forces
    # a fresh read of the matched row.
    db.expire(current)
    _fresh_current = (
        db.query(Assignment)
        .filter(Assignment.patient_id == patient.id,
                Assignment.status == "active")
        .order_by(Assignment.assigned_at.desc())
        .populate_existing()
        .first()
    )
    if _fresh_current is None or _fresh_current.id != current.id:
        db.rollback()
        raise _conflict_with_snapshot(
            "A room changed since you looked. Review the fresh snapshot.",
            db, patient.department, now,
        )
    db.refresh(patient, with_for_update=True)
    if patient.status != 'waiting' or patient.visit_step == care.HOLD:
        raise HTTPException(409, 'Visit is no longer waiting for transfer.')
    current = _fresh_current
    current.status = "closed"
    current.closed_at = now
    assignment = Assignment(
        patient_id=patient.id,
        room_id=target.id,
        shift_id=shift.id if shift else None,
        status="active",
        reason=(payload.reason or "").strip() or None,
        idempotency_key=payload.idempotency_key.strip() if payload.idempotency_key else None,
        assigned_at=now,
    )
    db.add(assignment)
    _tkey = payload.idempotency_key.strip() if payload.idempotency_key else None

    def _transfer_replay_or_409():
        existing2 = _replay_assignment_by_key(db, _tkey, payload.patient_id, payload.to_room_id)
        if existing2:
            result2 = _assignment_out(existing2, db, _get_patient_or_404(db, existing2.patient_id))
            result2["from_room_code"] = source.code
            return result2
        raise _conflict_with_snapshot(
            "Visit already has an active room assignment.",
            db, patient.department, now,
        )

    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        return _transfer_replay_or_409()
    # CAS patient must still be waiting; rowcount 0 -> conflict snapshot
    cas = db.execute(
        update(Patient)
        .where(Patient.id == patient.id, Patient.status == "waiting")
        .values(status="waiting")
    )
    if cas.rowcount == 0:
        db.rollback()
        raise _conflict_with_snapshot(
            "A room changed since you looked. Review the fresh snapshot.",
            db, patient.department, now,
        )
    try:
        _bump_room_version(db, source.id, expected_version=payload.expected_from_version)
        _bump_room_version(db, target.id, expected_version=payload.expected_to_version)
    except HTTPException:
        db.rollback()
        raise _conflict_with_snapshot(
            "A room changed since you looked. Review the fresh snapshot.",
            db, patient.department, now,
        )
    except IntegrityError:
        db.rollback()
        return _transfer_replay_or_409()
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        return _transfer_replay_or_409()
    db.refresh(assignment)
    db.refresh(patient)
    result = _assignment_out(assignment, db, patient)
    result["from_room_code"] = source.code
    return result


# ---------------------------------------------------------------------------
# Room events (UC03)
# ---------------------------------------------------------------------------

class VisitEventCreate(BaseModel):
    type: Literal["call", "consult", "complete", "skip", "cancel", "absent"]
    room_id: int | None = None
    idempotency_key: str | None = Field(default=None, max_length=128)

    _ctrl_key = field_validator("idempotency_key", mode="before")(lambda cls, v: _reject_control(v))


@router.post("/visits/{patient_id}/events", dependencies=[Depends(require_role(*STAFF))])
def record_visit_event(patient_id: int, payload: VisitEventCreate, db: Session = Depends(get_db),
        claims: dict = Depends(require_role(*STAFF))):
    patient = _get_patient_or_404(db, patient_id)
    assignment = _active_assignment(db, patient.id)
    if operations.enabled():
        action = 'doctor' if payload.type in ('consult', 'complete') else 'queue'
        operations.visit_scope(db, claims, patient, action)
        if assignment:
            operations.require_room_duty(db, claims, assignment.room_id)

    if payload.idempotency_key:
        seen = (
            db.query(RoomEvent)
            .filter(
                RoomEvent.patient_id == patient.id,
                RoomEvent.idempotency_key == payload.idempotency_key.strip(),
            )
            .first()
        )
        if seen:
            room = db.query(Room).filter(Room.id == seen.room_id).first() if seen.room_id else None
            return _visit_out(patient, assignment, room)

    if assignment is None and payload.type == "cancel":
        # Reception can cancel a visit that is still awaiting assignment:
        # no room holds it yet, so there is no assignment to close.
        # Race fix (assign-vs-cancel): this branch used to decide "no
        # assignment" from the stale read at the top of record_visit_event
        # and CAS awaiting->cancelled without re-checking. If
        # create_assignment committed in between (patient waiting + ACTIVE
        # assignment), the cancel still won and left an orphan active
        # assignment holding a room for a cancelled visit. The shared
        # serialization point with create_assignment is the patient status
        # CAS (assign: awaiting->waiting, here: awaiting->cancelled) --
        # exactly one can win. Semantics chosen: the operation whose CAS
        # commits first wins; the loser gets 409/replay. So restrict the
        # CAS to AWAITING only (a visit already assigned is 'waiting' and
        # its cancel belongs to the assignment branch below), and after a
        # successful CAS re-check for an active assignment under its room's
        # RoomState lock -- the same lock transfer/event paths use, and
        # which create_assignment's version bump serializes on -- closing
        # it in this transaction if one somehow exists. If assign committed
        # first, the CAS fails (status 'waiting') -> rollback -> 409, and
        # the active assignment survives with a waiting patient; if cancel
        # wins, no active assignment can survive beside it.
        _cas_ok = _conditional_transition(
            db, patient.id,
            (AWAITING,), "cancelled",
        )
        if not _cas_ok:
            db.rollback()
            _seen = _seen_event(db, patient.id, payload.idempotency_key)
            if _seen:
                return _visit_out(patient, None, None)
            _fresh = _get_patient_or_404(db, patient.id)
            raise HTTPException(
                status_code=409, detail=f"Cannot cancel a visit in status '{_fresh.status}'."
            )
        # Defensive re-check under the target room's lock: with the CAS
        # above this should find nothing, but never commit a cancelled
        # visit alongside an active assignment.
        _fresh_asg = _active_assignment(db, patient.id)
        if _fresh_asg is not None:
            _lock_room_state(db, _fresh_asg.room_id)
            _fresh_asg = (
                db.query(Assignment)
                .filter(Assignment.patient_id == patient.id,
                        Assignment.status == "active")
                .order_by(Assignment.assigned_at.desc())
                .populate_existing()
                .first()
            )
            if _fresh_asg is not None:
                db.execute(
                    update(Assignment)
                    .where(Assignment.id == _fresh_asg.id,
                           Assignment.status == "active")
                    .values(status="closed", closed_at=_utcnow())
                )
        db.add(
            RoomEvent(
                room_id=None,
                patient_id=patient.id,
                assignment_id=None,
                type="cancel",
                idempotency_key=payload.idempotency_key.strip() if payload.idempotency_key else None,
                created_at=_utcnow(),
            )
        )
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            _seen = _seen_event(db, patient.id, payload.idempotency_key)
            if _seen:
                return _visit_out(_get_patient_or_404(db, patient.id), None, None)
            raise HTTPException(status_code=409, detail="Visit event conflict (concurrent update).")
        db.refresh(patient)
        return _visit_out(patient, None, None)

    if assignment is None:
        raise HTTPException(
            status_code=409, detail="Visit has no active room assignment in reception flow."
        )
    if payload.room_id is not None and payload.room_id != assignment.room_id:
        room = _get_room_or_404(db, assignment.room_id)
        raise HTTPException(
            status_code=409,
            detail=f"Visit #{patient.token_number} belongs to room {room.code}, not room {payload.room_id}.",
        )

    now = _utcnow()
    # Race fix (transfer-vs-cancel): serialize close-assignment events
    # against transfer_visit, which locks both RoomStates (sorted room_ids)
    # before moving the active row. Without this, a transfer committing
    # between our unlocked assignment read and the CAS below keeps the
    # patient 'waiting', so the CAS still passes; the close-assignment
    # UPDATE then hits the already-closed old row (rowcount 0, previously
    # unchecked) and both operations report ok, leaving an orphan active
    # assignment in the transfer target. Locking only this room first
    # makes the re-read observe any committed transfer (moved assignment
    # -> 409); a single-room lock cannot invert transfer's sorted pair.
    _lock_room_state(db, assignment.room_id)
    db.expire(assignment)
    # Race fix (legacy-complete x rooms-complete double-200): the
    # terminal guards below read patient.status/consulted_at, but the
    # identity-map instance was loaded unlocked at entry. A legacy
    # transition committed in another transaction (which also closes
    # this assignment) is invisible until re-read: CAS at :1800 then
    # fails correctly, but only after the stale guard let the event
    # through -- and on SQLite the CAS loser can still reach the
    # close/commit path in some interleavings. Expire + populate_existing
    # re-read here (same pattern as transfer :1478) so every guard below
    # sees the committed status; the fresh-assignment check next then
    # also 409s when legacy already closed the row.
    db.expire(patient)
    patient = (
        db.query(Patient)
        .filter(Patient.id == patient.id)
        .populate_existing()
        .first()
        or patient
    )
    _fresh_asg = (
        db.query(Assignment)
        .filter(Assignment.patient_id == patient.id,
                Assignment.status == "active")
        .order_by(Assignment.assigned_at.desc())
        .populate_existing()
        .first()
    )
    if _fresh_asg is None or _fresh_asg.id != assignment.id:
        _stale_room_id = assignment.room_id
        db.rollback()
        if _seen_event(db, patient.id, payload.idempotency_key):
            _fresh = _get_patient_or_404(db, patient.id)
            _room = db.query(Room).filter(Room.id == _stale_room_id).first()
            return _visit_out(_fresh, _active_assignment(db, _fresh.id), _room)
        raise HTTPException(
            status_code=409,
            detail="Visit assignment changed concurrently (concurrent update).",
        )
    assignment = _fresh_asg
    # Lane A: status transition via conditional UPDATE (allowed prior
    # statuses in WHERE). rowcount==0 -> idempotency replay or 409 with the
    # SAME messages as the old read-then-write branches. Assignment closing
    # is a conditional UPDATE too (only while still active).
    _close_assignment = payload.type in ("complete", "cancel", "absent", "skip")
    _reserved = False  # call branch already bumped via _reserve_room_version
    if payload.type == "call":
        if patient.status != "waiting":
            # Race fix (race-test lane): with the same idempotency_key a
            # concurrent winner may have committed between our load and
            # here (SQLite reserve serializes so losers reliably land on
            # this line). Replay the seen event instead of 409ing a retry
            # of the winner's own call event.
            if _seen_event(db, patient.id, payload.idempotency_key):
                _fresh = _get_patient_or_404(db, patient.id)
                _fresh_asg = _active_assignment(db, _fresh.id)
                _room = db.query(Room).filter(Room.id == assignment.room_id).first()
                return _visit_out(_fresh, _fresh_asg, _room)
            raise HTTPException(
                status_code=409, detail=f"Cannot call a visit in status '{patient.status}'."
            )
        # Holder check AFTER reserving this room's version (lock + CAS
        # bump in-txn), so two concurrent calls for different patients
        # serialize per room on BOTH dialects: the loser's reserve CAS
        # fails (SQLite) or blocks then sees the committed holder (PG).
        # The reserve IS this call path's bump - see _reserved flag below.
        try:
            _reserve_room_version(db, assignment.room_id)
            _reserved = True
        except HTTPException:
            db.rollback()
            # Race fix (race-test lane): same-key loser of the reserve CAS
            # (SQLite path) must replay the winner's committed event, not
            # 409 - mirrors the early-guard replay above.
            if _seen_event(db, patient.id, payload.idempotency_key):
                _fresh = _get_patient_or_404(db, patient.id)
                _fresh_asg = _active_assignment(db, _fresh.id)
                _room = db.query(Room).filter(Room.id == assignment.room_id).first()
                return _visit_out(_fresh, _fresh_asg, _room)
            _fresh = _get_patient_or_404(db, patient.id)
            raise HTTPException(status_code=409, detail=f"Cannot call a visit in status '{_fresh.status}'.")
        holder = next(
            (p for p in _room_patients(db, assignment.room_id)
             if p.id != patient.id and p.status in ("called", "consulting")),
            None,
        )
        if holder is not None:
            db.rollback()
            raise HTTPException(
                status_code=409,
                detail=(
                    f"Room is holding token #{holder.token_number} ({holder.status}). "
                    "Complete or skip that visit first."
                ),
            )
        _allowed, _new_status, _vals = ("waiting",), "called", {"called_at": now}
    elif payload.type == "consult":
        if patient.status not in ("called", "consulting"):
            raise HTTPException(
                status_code=409, detail=f"Cannot start consultation from '{patient.status}'."
            )
        _allowed, _new_status = ("called", "consulting"), "consulting"
        _vals = {} if patient.consulted_at is not None else {"consulted_at": now}
    elif payload.type == "complete":
        if claims.get('role') != 'staff':
            operations.deny()
        if patient.status != "consulting":
            raise HTTPException(
                status_code=409, detail=f"Cannot complete a visit in status '{patient.status}'."
            )
        _pending=db.query(ClinicalStep).filter(ClinicalStep.patient_id==patient.id, ClinicalStep.status=="pending").all()
        if _pending:
            raise HTTPException(status_code=409, detail={"message":"Clinical steps pending: complete them before completing visit.","pending_step_ids":[s.id for s in _pending]})
        _allowed, _new_status, _vals = ("consulting",), "completed", {"completed_at": now}
        if operations.enabled():
            operations.audit(db, claims, 'visit.complete', patient.id, f'room:{assignment.room_id};assignment:{assignment.id}')
    elif payload.type == "cancel":
        if patient.status not in ("waiting","called","consulting","awaiting_assignment"):
            raise HTTPException(status_code=409, detail=f"Cannot cancel a visit in status '{patient.status}'.")
        _allowed, _new_status, _vals = ("waiting","called","consulting","awaiting_assignment"), "cancelled", {}
    elif payload.type == "absent":
        if patient.status not in ("waiting","called","consulting"):
            raise HTTPException(status_code=409, detail=f"Cannot mark absent a visit in status '{patient.status}'.")
        _allowed, _new_status, _vals = ("waiting","called","consulting"), "absent", {}
    else:  # skip
        if patient.status not in ("waiting", "called", "consulting"):
            raise HTTPException(
                status_code=409, detail=f"Cannot skip a visit in status '{patient.status}'."
            )
        _allowed, _new_status, _vals = ("waiting","called","consulting"), "skipped", {}

    # _vals holds only the extra column writes for this transition;
    # _conditional_transition adds status/visit_step itself.
    _cas_ok = _conditional_transition(db, patient.id, _allowed, _new_status, **_vals)
    if _cas_ok and payload.type in ('cancel', 'skip', 'absent'):
        from aftercare import has_plan
        if has_plan(db, patient.id):
            db.rollback()
            raise HTTPException(409, 'Finish the planned visit instead.')
    if not _cas_ok:
        db.rollback()
        # Replay if this exact event already landed, else 409 (fresh status).
        if _seen_event(db, patient.id, payload.idempotency_key):
            _fresh = _get_patient_or_404(db, patient.id)
            _fresh_asg = _active_assignment(db, _fresh.id)
            _room = db.query(Room).filter(Room.id == assignment.room_id).first()
            return _visit_out(_fresh, _fresh_asg, _room)
        _fresh = _get_patient_or_404(db, patient.id)
        _msgs = {
            "call": f"Cannot call a visit in status '{_fresh.status}'.",
            "consult": f"Cannot start consultation from '{_fresh.status}'.",
            "complete": f"Cannot complete a visit in status '{_fresh.status}'.",
            "cancel": f"Cannot cancel a visit in status '{_fresh.status}'.",
            "absent": f"Cannot mark absent a visit in status '{_fresh.status}'.",
            "skip": f"Cannot skip a visit in status '{_fresh.status}'.",
        }
        raise HTTPException(status_code=409, detail=_msgs.get(payload.type, f"Cannot {payload.type} a visit in status '{_fresh.status}'."))
    if _close_assignment:
        _closed = db.execute(
            update(Assignment)
            .where(Assignment.id == assignment.id, Assignment.status == "active")
            .values(status="closed", closed_at=now)
        )
        if _closed.rowcount == 0:
            # A concurrent transfer already closed this row and opened a new
            # active one (possible on SQLite, which has no SELECT FOR UPDATE
            # row lock). Never commit a terminal event against the stale
            # assignment: rollback and replay-or-409 like the CAS branches.
            _stale_room_id = assignment.room_id
            db.rollback()
            if _seen_event(db, patient.id, payload.idempotency_key):
                _fresh = _get_patient_or_404(db, patient.id)
                _room = db.query(Room).filter(Room.id == _stale_room_id).first()
                return _visit_out(_fresh, _active_assignment(db, _fresh.id), _room)
            raise HTTPException(status_code=409, detail="Visit event conflict (concurrent update).")
    db.add(
        RoomEvent(
            room_id=assignment.room_id,
            patient_id=patient.id,
            assignment_id=assignment.id,
            type=payload.type,
            idempotency_key=payload.idempotency_key.strip() if payload.idempotency_key else None,
            created_at=now,
        )
    )
    try:
        if not _reserved:
            _bump_room_version(db, assignment.room_id)
        db.commit()
    except HTTPException:
        # Lost the version CAS after our status CAS landed in-txn: rollback
        # everything and replay-or-409 (never surface a bare bump 409 here).
        db.rollback()
        if _seen_event(db, patient.id, payload.idempotency_key):
            _fresh = _get_patient_or_404(db, patient.id)
            _fresh_asg = _active_assignment(db, _fresh.id)
            _room = db.query(Room).filter(Room.id == assignment.room_id).first()
            return _visit_out(_fresh, _fresh_asg, _room)
        raise HTTPException(status_code=409, detail="Visit event conflict (concurrent update).")
    except IntegrityError:
        db.rollback()
        if _seen_event(db, patient.id, payload.idempotency_key):
            _fresh = _get_patient_or_404(db, patient.id)
            _fresh_asg = _active_assignment(db, _fresh.id)
            _room = db.query(Room).filter(Room.id == assignment.room_id).first()
            return _visit_out(_fresh, _fresh_asg, _room)
        raise HTTPException(status_code=409, detail="Visit event conflict (concurrent update).")
    db.expire(patient)
    db.refresh(patient)
    if _close_assignment:
        db.expire(assignment)
    room = _get_room_or_404(db, assignment.room_id)
    return _visit_out(patient, assignment, room)


# ---------------------------------------------------------------------------
# Patient journey (UC07, thin)
# ---------------------------------------------------------------------------

@router.get(
    "/visits/{patient_id}/journey",
    dependencies=[Depends(require_patient_or_role("staff", "admin"))],
)
def get_journey(
    patient_id: int,
    events_limit: int | None = Query(None, ge=0, le=5000),
    claims: dict = Depends(require_patient_or_role("staff", "admin")),
    db: Session = Depends(get_db),
):
    # Direct (non-HTTP) callers bypass FastAPI validation and would see
    # the Query(...) sentinel as the default; treat any non-int default
    # as "not provided" (HTTP path always arrives already validated).
    if not isinstance(events_limit, int) or isinstance(events_limit, bool):
        events_limit = None
    if not 0 < patient_id <= 2147483647:
        raise HTTPException(404, 'Patient not found')
    history = db.query(Patient, care.Handoff).outerjoin(care.Handoff, (
        (care.Handoff.patient_id == Patient.id) & (care.Handoff.created_at >= Patient.created_at)
    )).filter(Patient.id == patient_id).order_by(care.Handoff.id).all()
    if not history:
        raise HTTPException(404, 'Patient not found')
    patient = history[0][0]
    operations.visit_scope(db, claims, patient)
    if not claims_may_access(claims, patient):
        raise HTTPException(status_code=403, detail="This record belongs to a different patient.")

    assignments = (
        db.query(Assignment)
        .filter(Assignment.patient_id == patient.id)
        .order_by(Assignment.assigned_at.asc())
        .all()
    )
    events_total = None
    if events_limit is None:
        events = (
            db.query(RoomEvent)
            .filter(RoomEvent.patient_id == patient.id)
            .order_by(RoomEvent.created_at.asc())
            .all()
        )
    else:
        # Coordinator-approved BUILD3 proposal: prefix cut of the
        # existing oldest-first order (NOT newest-first), id tiebreak
        # so the cut is stable when timestamps tie at the boundary.
        # events_total only when the limit actually truncates.
        events_total = db.query(RoomEvent).filter(RoomEvent.patient_id == patient.id).count()
        events = (
            db.query(RoomEvent)
            .filter(RoomEvent.patient_id == patient.id)
            .order_by(RoomEvent.created_at.asc(), RoomEvent.id.asc())
            .limit(events_limit)
            .all()
        )
        if events_total <= len(events):
            events_total = None
    # One Room query for assignments + events (+ active) instead of per-row.
    _room_ids = {a.room_id for a in assignments}
    _room_ids.update(e.room_id for e in events if e.room_id)
    # active assignment room added after events query below via same dict
    _rooms_by_id = (
        {r.id: r for r in db.query(Room).filter(Room.id.in_(_room_ids)).all()}
        if _room_ids else {}
    )
    assignment_rows = []
    for assignment in assignments:
        room = _rooms_by_id.get(assignment.room_id)
        assignment_rows.append(
            {
                "room_code": room.code if room else None,
                "room_name": room.name if room else None,
                "status": assignment.status,
                "reason": assignment.reason,
                "assigned_at": _iso(assignment.assigned_at),
                "closed_at": _iso(assignment.closed_at),
            }
        )
    event_rows = []
    for event in events:
        room = _rooms_by_id.get(event.room_id) if event.room_id else None
        event_rows.append(
            {"type": event.type, "room_code": room.code if room else None, "at": _iso(event.created_at)}
        )

    # Lane DEEP2-4: active assignment reuses the already-fetched list
    # (ordered assigned_at asc; R2 guarantees <=1 active after cleanup,
    # take the newest active if legacy dupes remain) - no extra query.
    active = None
    for _a in assignments:
        if _a.status == "active":
            active = _a
    active_room = _rooms_by_id.get(active.room_id) if active else None
    if active and active_room is None:
        active_room = db.query(Room).filter(Room.id == active.room_id).first()
    current_room_code = active_room.code if active_room else None

    care_data = care.journey_steps(patient, [h for _, h in history if h is not None])
    if care_data.get('care_target'):
        current_room_code = care_data['care_target'].upper()
        next_step = f'Go to {current_room_code}. Return to the referring department when results are ready.'
    elif patient.status == AWAITING:
        next_step = "Your visit is waiting for a room assignment at reception."
    elif patient.status == "waiting":
        next_step = f"Please go to {current_room_code}." if current_room_code else "Please wait."
    elif patient.status == "called":
        next_step = f"You have been called at {current_room_code}." if current_room_code else "You have been called."
    elif patient.status == "consulting":
        next_step = "Your consultation is in progress."
    elif patient.status == "completed":
        next_step = "Your visit is completed."
    else:
        next_step = f"Your visit is {patient.status}; please see reception if needed."

    payload = {
        "visit": _visit_out(patient, active, active_room),
        "current_room_code": current_room_code,
        "assignments": assignment_rows,
        "events": event_rows,
        "next_step": next_step,
        **care_data,
    }
    if events_total is not None:
        payload["events_total"] = events_total
    return payload



# --- Batch B/C endpoints ---
@router.get("/permission-matrix")
def permission_matrix(db: Session = Depends(get_db), claims: dict = Depends(require_role(*STAFF))):
    # Lane A: one IN query for all rooms' staff assignments, grouped in
    # Python (was N+1 with a bare except swallowing real DB errors).
    # Guard only for a pre-migration DB missing the table.
    from sqlalchemy import inspect as _inspect

    rooms = db.query(Room).all()
    room_ids = [r.id for r in rooms]
    assigns_by_room: dict[int, list] = {}
    if room_ids and "room_staff_assignments" in set(_inspect(db.get_bind()).get_table_names()):
        for a in db.query(RoomStaffAssignment).filter(RoomStaffAssignment.room_id.in_(room_ids)).all():
            assigns_by_room.setdefault(a.room_id, []).append(a)
    rows = []
    if operations.enabled():
        uid = int(claims["sub"])
        allowed = operations.shift_rooms(db, uid)
        now = _utcnow()
        shifts = {}
        for shift in db.query(RoomShift).filter(RoomShift.status == "open", RoomShift.open_at <= now,
                                                RoomShift.close_at > now).order_by(RoomShift.open_at.desc()):
            shifts.setdefault(shift.room_id, shift)
    for room in rooms:
        assigns = assigns_by_room.get(room.id, [])
        rows.append({"room_id":room.id,"room_code":room.code,"code":room.code,
            "assignments":[{"id":a.id,"staff_name":a.staff_name,"employee_code":a.employee_code,"role":a.role,"user_id":a.user_id} for a in assigns],
            "roles":{"admin":True,"hospital":True,"staff": True,"patient":False}})
        if operations.enabled():
            rows[-1]["actions"] = _actions(room, shifts.get(room.id), now, uid, room.id in allowed)
            rows[-1]["roles"]["staff"] = any(a["allowed"] for a in rows[-1]["actions"].values())
            if claims["role"] == "staff":
                rows[-1]["assignments"] = [a for a in rows[-1]["assignments"] if a["user_id"] == uid]
    return {"rooms": rows, "matrix": rows, "rows": rows, "roles": ["admin", "hospital", "staff", "patient"],
            "roles_are_catalogue": True}

@router.post("/seed-demo", dependencies=[Depends(require_role("admin"))])
def seed_demo(db: Session = Depends(get_db)):
    if operations.enabled() or _APP_ENV == "production":
        raise HTTPException(status_code=403, detail="Demo seeding is disabled in production.")
    now=_utcnow()
    seeded=[]
    for code,svc,x,y in [("P101","general",10.0,10.0),("P102","general",20.0,10.0),("P103","orthopedics",30.0,10.0)]:
        room=db.query(Room).filter(Room.code==code).first()
        if room is None:
            # Per-room savepoint: a concurrent seeder inserting the same code
            # must not poison this transaction (and must not 500).
            try:
                with db.begin_nested():
                    room=Room(code=code,name=f"Room {code}",department_code=svc,map_x=x,map_y=y,is_active=True)
                    db.add(room); db.flush(); db.add(RoomState(room_id=room.id,version=0))
                    db.add(RoomService(room_id=room.id,service_code=svc,avg_minutes=6.0))
                    db.flush()
            except IntegrityError:
                room=db.query(Room).filter(Room.code==code).first()
                if room is None:
                    raise
        if room is not None and not db.query(RoomService).filter(RoomService.room_id==room.id, RoomService.service_code==svc).first():
            # Savepoint so a concurrent service insert cannot poison the seed.
            try:
                with db.begin_nested():
                    db.add(RoomService(room_id=room.id,service_code=svc,avg_minutes=6.0))
                    db.flush()
            except IntegrityError:
                pass
        seeded.append({"id":room.id,"code":room.code})
    try:
        db.commit()
    except IntegrityError:
        # Last-resort race at commit: re-read committed winners idempotently.
        db.rollback()
        seeded=[{"id":r.id,"code":r.code} for r in db.query(Room).filter(Room.code.in_(["P101","P102","P103"])).order_by(Room.code.asc()).all()]
    return {"seeded":seeded,"rooms":seeded,"codes":[s["code"] for s in seeded]}

def _require_room_scope(db: Session, claims: dict, room_id: int) -> None:
    """Narrow staff room-scope (signal only this round).

    admin always passes. staff: blocked 403 only if the user (claims sub =
    User.id as str, see main.staff_login) already has ANY RoomStaffAssignment
    but none for this room. No assignments at all for the user -> pass (legacy).
    Match by user_id int if parseable, else employee_code fallback via sub.
    """
    role = (claims or {}).get("role")
    if role == "admin":
        return
    if role != "staff":
        return
    sub = (claims or {}).get("sub")
    user_id = None
    try:
        user_id = int(sub) if sub is not None else None
    except (TypeError, ValueError):
        user_id = None
    q = db.query(RoomStaffAssignment)
    if user_id is not None:
        mine = q.filter(RoomStaffAssignment.user_id == user_id).all()
    else:
        mine = q.filter(RoomStaffAssignment.employee_code == str(sub)).all() if sub else []
    if not mine:
        return
    if any(a.room_id == room_id for a in mine):
        return
    raise HTTPException(status_code=403, detail="Staff is not assigned to this room.")


@router.post("/{room_id}/signal", dependencies=[Depends(require_role(*STAFF))])
def room_signal(room_id: int, db: Session = Depends(get_db), claims: dict = Depends(require_role(*STAFF))):
    if not operations.enabled():
        _require_room_scope(db, claims, room_id)
    room=_get_room_or_404(db,room_id); now=_utcnow()
    shift = _active_shift(db, room.id, now)
    if operations.enabled():
        if shift:
            shift = _locked_shift(db, shift.id)
        now = _utcnow()
        _authorize_shift(db, claims, room, shift, now, "signal")
    if not room.is_active:
        return {"room_id":room.id,"code":room.code,"last_signal_at":None,"signal_age_seconds":None,"signal_fresh":False,"cadence_seconds":SIGNAL_CADENCE_NORMAL,"shift_id":None}
    if shift is None:
        _holders=[p for p in _room_patients(db,room.id) if p.status in ("called","consulting")]
        _cad=SIGNAL_CADENCE_URGENT if _holders else SIGNAL_CADENCE_NORMAL
        # No open shift: recording a signal must not fabricate staff presence.
        # The room stays closed/unconfirmed in the snapshot until a real
        # shift is opened and checked in.
        return {"room_id":room.id,"code":room.code,"last_signal_at":None,"signal_age_seconds":None,"signal_fresh":False,"cadence_seconds":_cad,"shift_id":None}
    # Signal-throttle: a repeat inside SIGNAL_MIN_INTERVAL_SECONDS is a
    # no-op ack from the stored timestamp (no write, no version bump), so
    # a looping/buggy client cannot churn RoomState versions and break
    # every in-flight assignment CAS for this room.
    if shift.last_signal_at is not None:
        age = (now - shift.last_signal_at).total_seconds()
        if age < SIGNAL_MIN_INTERVAL_SECONDS:
            holders=[p for p in _room_patients(db,room.id) if p.status in ("called","consulting")]
            cadence=SIGNAL_CADENCE_URGENT if holders else SIGNAL_CADENCE_NORMAL
            return {"room_id":room.id,"code":room.code,"last_signal_at":_iso(shift.last_signal_at),"signal_age_seconds":age,"signal_fresh":True,"cadence_seconds":cadence,"shift_id":shift.id}
    shift.last_signal_at=now
    if operations.enabled():
        operations.audit(db, claims, "shift.signal", str(shift.id))
    try:
        _bump_room_version(db,room.id); db.commit()
    except (HTTPException, IntegrityError):
        # Lane A: heartbeat lost the bump CAS (or hit an integrity race) -
        # rollback and ack fresh from stored state; never 409/500 a signal.
        db.rollback()
        if operations.enabled():
            raise HTTPException(409, "Signal conflict.")
        _fresh = db.query(RoomShift).filter(RoomShift.id == shift.id).first()
        _stored = _fresh.last_signal_at if _fresh else None
        holders=[p for p in _room_patients(db,room.id) if p.status in ("called","consulting")]
        cadence=SIGNAL_CADENCE_URGENT if holders else SIGNAL_CADENCE_NORMAL
        _age = (now - _stored).total_seconds() if _stored else 0.0
        return {"room_id":room.id,"code":room.code,"last_signal_at":_iso(_stored or now),"signal_age_seconds":_age,"signal_fresh":True,"cadence_seconds":cadence,"shift_id":shift.id}
    holders=[p for p in _room_patients(db,room.id) if p.status in ("called","consulting")]
    cadence=SIGNAL_CADENCE_URGENT if holders else SIGNAL_CADENCE_NORMAL
    return {"room_id":room.id,"code":room.code,"last_signal_at":_iso(now),"signal_age_seconds":0.0,"signal_fresh":True,"cadence_seconds":cadence,"shift_id":shift.id}

@router.get("/visits/{patient_id}/qr", dependencies=[Depends(require_role(*STAFF))])
def visit_qr(patient_id: int, db: Session = Depends(get_db),
        claims: dict = Depends(require_role(*STAFF))):
    patient=_get_patient_or_404(db,patient_id)
    operations.visit_scope(db, claims, patient, "intake")
    payload,signature=_qr_encode(patient)
    return {"visit_id":patient.id,"patient_id":patient.id,"payload":payload,"signature":signature,"token_number":patient.token_number,"phone":patient.phone,"service":patient.department}

from auth import require_patient_token
from fastapi.responses import JSONResponse

_TICKET_SECONDS = 120


def _ticket_live(patient):
    return (patient is not None and patient.status in ACTIVE_STATUSES + (AWAITING,)
            and patient.created_at is not None
            and _today_start_utc() <= _to_naive_utc(patient.created_at)
            <= datetime.now(timezone.utc).replace(tzinfo=None))


def _ticket_signature(payload, patient):
    # Keep ownership and row identity in the MAC input only, never in the QR.
    binding = json.dumps([payload, patient.phone, patient.created_at.isoformat()])
    key = hmac.digest(_qr_secret().encode(), b'patient-ticket-v1', 'sha256')
    return hmac.digest(key, binding.encode(), 'sha256').hex()


@router.get('/visits/{patient_id}/map-access')
def visit_map_access(patient_id: int, claims: dict = Depends(require_patient_token),
                     db: Session = Depends(get_db)):
    headers = {'Cache-Control': 'no-store'}
    patient = db.get(Patient, patient_id) if 0 < patient_id <= 2147483647 else None
    if not claims_may_access(claims, patient):
        raise HTTPException(404, 'Visit unavailable', headers=headers)

    code = None
    if _ticket_live(patient):
        if patient.status in ('called', 'consulting') and patient.visit_step != care.HOLD:
            assignment = _active_assignment(db, patient.id)
            room = db.get(Room, assignment.room_id) if assignment else None
            code = room.code if room else None
        elif patient.status == AWAITING and patient.visit_step == care.HOLD:
            step = (db.query(care.Handoff).filter_by(patient_id=patient.id)
                    .order_by(care.Handoff.id.desc()).first())
            if step and step.returned_at is None and step.target in care.FUNCTIONS:
                code = step.target.upper()
    return JSONResponse({'patient_id': patient.id, 'room_code': code,
                         'token_number': patient.token_number, 'status': patient.status},
                        headers=headers)


@router.get('/visits/{patient_id}/ticket')
def visit_ticket(patient_id: int, claims: dict = Depends(require_patient_token),
                 db: Session = Depends(get_db)):
    patient = db.get(Patient, patient_id) if 0 < patient_id <= 2147483647 else None
    if not claims_may_access(claims, patient) or not _ticket_live(patient):
        raise HTTPException(404, 'Ticket unavailable', headers={'Cache-Control': 'no-store'})
    expiry = int(time.time()) + _TICKET_SECONDS
    payload = f't1.{patient_id}.{expiry}.{secrets.token_hex(12)}'
    return JSONResponse({'payload': payload, 'signature': _ticket_signature(payload, patient),
                         'expires_in': _TICKET_SECONDS}, headers={'Cache-Control': 'no-store'})


@router.get('/my-transfers')
def my_transfers(claims: dict = Depends(require_patient_token), db: Session = Depends(get_db)):
    """A handoff closes the old assignment at the exact start of the new one.
    Derive alerts from that atomic write, never a second notification queue.
    """
    from sqlalchemy.orm import aliased
    previous, source = aliased(Assignment), aliased(Room)
    rows = (db.query(Assignment.id, Patient.id, Patient.token_number, source.code, Room.code)
            .select_from(Patient).join(Assignment, Assignment.patient_id == Patient.id)
            .join(Room, Room.id == Assignment.room_id)
            .join(previous, (previous.patient_id == Patient.id) &
                  (previous.closed_at == Assignment.assigned_at) & (previous.id < Assignment.id))
            .join(source, source.id == previous.room_id)
            .filter(Patient.phone == claims['phone'], Patient.created_at >= _today_start_utc(),
                    Patient.status.in_(('waiting', 'called')), Assignment.status == 'active',
                    previous.status == 'closed', previous.room_id != Assignment.room_id)
            .order_by(Assignment.id.desc(), previous.id.desc()).all())
    notices = {}
    for move, pid, token, old, new in rows:
        notices.setdefault(pid, dict(move=move, visit=pid, token=token, source=old, target=new))
    return JSONResponse(list(notices.values()), headers={'Cache-Control': 'no-store'})


class QrVerifyIn(BaseModel):
    payload: str | None = Field(default=None, max_length=MAX_QR_PAYLOAD_LEN)
    signature: str | None = Field(default=None, max_length=MAX_QR_SIGNATURE_LEN)
    visit_id: int | None = None

@router.post("/visits/qr/verify", dependencies=[Depends(require_role(*STAFF))])
def verify_qr(payload_in: QrVerifyIn, db: Session = Depends(get_db), claims: dict = Depends(require_role(*STAFF))):
    operations.require_any(db, claims, "intake")
    payload=payload_in.payload or ""
    signature=payload_in.signature or ""
    if not payload or not signature:
        raise HTTPException(status_code=400, detail="payload and signature required")
    if payload.startswith('t1.'):
        invalid = {'valid': False, 'verified': False, 'visit_id': None, 'payload': None}
        parts = payload.split('.')
        if (len(parts) != 4 or not payload.isascii() or not signature.isascii()
                or not all(s.isdecimal() and len(s) <= 10 for s in parts[1:3])):
            return invalid
        visit_id, expiry = map(int, parts[1:3])
        if (not 0 < visit_id <= 2147483647 or payload_in.visit_id not in (None, visit_id)
                or not 0 < expiry - time.time() <= _TICKET_SECONDS):
            return invalid
        patient = db.get(Patient, visit_id)
        if not _ticket_live(patient) or not hmac.compare_digest(
                _ticket_signature(payload, patient), signature):
            return invalid
        operations.require_department(db, claims, patient.department)
        return {'valid': True, 'verified': True, 'visit_id': visit_id, 'payload': {'visit_id': visit_id}}
    invalid = {"valid": False, "verified": False, "visit_id": None, "payload": None}
    if not payload.isascii() or not signature.isascii() or not hmac.compare_digest(_qr_sign(payload), signature):
        return invalid
    try:
        decoded = json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))
    except (ValueError, RecursionError):
        return invalid
    visit_id = decoded.get("visit_id") if isinstance(decoded, dict) else None
    if type(visit_id) is not int or not 0 < visit_id <= 2147483647 or payload_in.visit_id not in (None, visit_id):
        return invalid
    patient = db.get(Patient, visit_id)
    if not _ticket_live(patient):
        return invalid
    operations.require_department(db, claims, patient.department)
    # A signed snapshot must still describe this exact visit, even after ID reuse.
    if _qr_encode(patient)[0] != payload:
        return invalid
    return {"valid": True, "verified": True, "visit_id": visit_id, "payload": decoded}


class ClinicalOrderIn(BaseModel):
    type: str = Field(..., pattern=r"^[a-z][a-z0-9_-]{0,49}$")
    note: str | None = Field(default=None, max_length=1000)

    _ctrl_note = field_validator("note", mode="before")(lambda cls, v: _reject_control(v))

def _clinical_out(s):
    return {"id":s.id,"patient_id":s.patient_id,"visit_id":s.patient_id,"room_id":s.room_id,"type":s.type,"note":s.note,"status":s.status,"created_at":_iso(s.created_at),"completed_at":_iso(s.completed_at),"completed_by":s.completed_by}

@router.post("/visits/{patient_id}/clinical/orders", status_code=201, dependencies=[Depends(require_role(*STAFF))])
def create_clinical_order(patient_id: int, payload: ClinicalOrderIn, db: Session = Depends(get_db), claims: dict = Depends(require_role(*STAFF))):
    from aftercare import has_plan
    db.query(Patient).filter_by(id=patient_id).update({Patient.status: Patient.status}, synchronize_session=False)
    patient=_get_patient_or_404(db,patient_id)
    assignment = _active_assignment(db, patient.id)
    operations.require_cap(db, claims, "doctor", room_id=assignment.room_id if assignment else None)
    if assignment:
        operations.require_room_duty(db, claims, assignment.room_id)
    operations.require_department(db, claims, patient.department)
    if has_plan(db, patient_id):
        raise HTTPException(409, 'Visit already planned.')
    if patient.visit_step == care.HOLD:
        raise HTTPException(409, 'Functional step in progress.')
    if patient.status in ("completed", "cancelled", "absent", "skipped"):
        raise HTTPException(status_code=409, detail=f"Cannot add a clinical step to a {patient.status} visit.")
    step=ClinicalStep(patient_id=patient.id, room_id=(assignment.room_id if assignment else None), assignment_id=(assignment.id if assignment else None), type=payload.type.strip().lower(), note=payload.note, status="pending", created_at=_utcnow())
    db.add(step)
    if payload.type in ("lab", "imaging", "echo"):
        if claims.get('role') != 'staff':
            operations.deny()
        if patient.status != 'consulting' or patient.created_at < _today_start_utc() or patient.visit_step == 'clinical_pending':
            raise HTTPException(409, 'Start consultation and finish outstanding orders first.')
        target = {'lab': 'p202', 'imaging': 'p205', 'echo': 'p304'}[payload.type]
        care._ensure_open(db, [target])
        if assignment:
            _reserve_room_version(db, assignment.room_id)
        care._activate(db, patient, [target], str(claims['sub']), step.created_at)
        patient.status, patient.visit_step = AWAITING, care.HOLD
        patient.called_at = patient.consulted_at = None
        if operations.enabled():
            operations.audit(db, claims, 'care.send', patient.id)
    else:
        patient.visit_step="clinical_pending"
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Clinical order conflict (concurrent update).")
    db.refresh(step)
    return _clinical_out(step)

@router.post("/clinical/{step_id}/complete", dependencies=[Depends(require_role(*STAFF))])
def complete_clinical(step_id: int, db: Session = Depends(get_db), claims: dict = Depends(require_role(*STAFF))):
    step=db.query(ClinicalStep).filter(ClinicalStep.id==step_id).first()
    if not step: raise HTTPException(status_code=404, detail="Clinical step not found")
    operations.require_cap(db, claims, "clinical", room_id=step.room_id)
    if operations.enabled():
        operations.require_department(db, claims, _get_patient_or_404(db, step.patient_id).department)
    if step.status == "done":
        # Replaying the completion is a no-op, not an error.
        return _clinical_out(step)
    # Both technician entry points use the same transactional return and
    # conditional handoff update. Never promote a ticket directly to consulting.
    patient = _get_patient_or_404(db, step.patient_id)
    if patient.visit_step == care.HOLD:
        if claims.get('role') != 'staff':
            operations.deny()
        handoff = db.query(care.Handoff).filter_by(patient_id=patient.id, returned_at=None,
            created_at=step.created_at).filter(care.Handoff.target.in_(care.FUNCTIONS)).one_or_none()
        if not handoff:
            raise HTTPException(409, 'Clinical destination changed.')
        care.return_results(handoff.id, claims=claims, db=db)
        db.refresh(step)
        return _clinical_out(step)
    _now=_utcnow()
    _by=claims.get("name") or claims.get("sub")
    # Lane A: conditional UPDATE - only the tx that flips pending->done
    # proceeds to the visit_step bookkeeping; loser replays as no-op.
    _cas = db.execute(
        update(ClinicalStep)
        .where(ClinicalStep.id==step.id, ClinicalStep.status != "done")
        .values(status="done", completed_at=_now, completed_by=_by)
    )
    if _cas.rowcount == 0:
        db.rollback()
        _fresh=db.query(ClinicalStep).filter(ClinicalStep.id==step_id).first()
        return _clinical_out(_fresh)
    patient=db.query(Patient).filter(Patient.id==step.patient_id).first()
    if patient and (getattr(patient, "visit_step", None) == "clinical_pending" or getattr(patient, "visit_step", None) is None):
        # Pending count excluding this step: our conditional UPDATE is not
        # yet flushed visible via ORM query in same txn? Core UPDATE already
        # executed, so a fresh count query sees this row as done.
        still_pending=db.query(ClinicalStep).filter(ClinicalStep.patient_id==patient.id, ClinicalStep.status=="pending").count()
        if still_pending == 0:
            patient.visit_step=patient.status
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Clinical step conflict (concurrent update).")
    db.expire(step); db.refresh(step)
    return _clinical_out(step)

@router.get("/visits/{patient_id}/clinical/orders", dependencies=[Depends(require_role(*STAFF))])
def list_clinical_orders(patient_id: int, db: Session = Depends(get_db), claims: dict = Depends(require_role(*STAFF))):
    patient = _get_patient_or_404(db, patient_id)
    if operations.enabled():
        assignment = _active_assignment(db, patient_id)
        operations.require_any(db, claims, "clinical", "doctor")
        operations.require_department(db, claims, patient.department)
    return [_clinical_out(s) for s in db.query(ClinicalStep).filter(ClinicalStep.patient_id==patient_id).order_by(ClinicalStep.id.asc()).all()]


# ---------------------------------------------------------------------------
# SSE stream (UC08) – gửi snapshot live theo interval 5s, client có thể fallback polling
# ---------------------------------------------------------------------------

async def snapshot_stream(service: str, max_frames: int, request=None):
    """Yield SSE-wrapped snapshot payloads roughly every 5 seconds.

    ``max_frames=0`` streams until the client disconnects (hard-capped at
    SSE_MAX_FRAMES=120 even if the client asks for more). ``request`` is
    optional (plain function callers / tests may omit it); when given,
    ``is_disconnected`` is checked each loop.
    """
    if max_frames and max_frames > SSE_MAX_FRAMES:
        max_frames = SSE_MAX_FRAMES
    count = 0
    while True:
        if request is not None:
            try:
                if await request.is_disconnected():
                    break
            except Exception:  # noqa: BLE001 - disconnect check must not kill stream on odd transports
                logger.exception("snapshot_stream: is_disconnected check failed")
        claims = None
        if isinstance(request, Request):
            try:
                token = request.headers.get('authorization', '').partition(' ')[2]
                claims = await asyncio.to_thread(decode_token, token, 'staff')
                if not await asyncio.to_thread(_active_employee, claims):
                    return
            except HTTPException:
                return
        db = next(get_db())
        try:
            payload = _snapshot_payload(db, _normalize_service(service), _utcnow(), claims)
            data = json.dumps(payload)
        except HTTPException as exc:
            data = json.dumps({"error": str(exc.detail), "service": service})
        except Exception:  # noqa: BLE001 - never leak raw str(exc) to client
            logger.exception("snapshot_stream: unexpected error building snapshot")
            data = json.dumps({"error": "internal error", "service": service})
        finally:
            db.close()
        yield f"data: {data}\n\n"
        count += 1
        if count >= (max_frames or SSE_MAX_FRAMES):
            break
        # Heartbeat while waiting for next frame (keeps proxies/clients alive)
        try:
            await asyncio.wait_for(asyncio.sleep(5), timeout=5)
        except asyncio.TimeoutError:
            pass
        if count < (max_frames or SSE_MAX_FRAMES):
            yield ": ping\n\n"
        if request is not None:
            try:
                if await request.is_disconnected():
                    break
            except Exception:  # noqa: BLE001
                logger.exception("snapshot_stream: is_disconnected check failed")


@router.get("/stream", dependencies=[Depends(require_role("staff", "admin", "hospital"))])
def get_snapshot_stream(service: str = Query(..., max_length=MAX_SERVICE_LEN), request: Request = None, frames: int = Query(0, ge=0, le=SSE_MAX_FRAMES)):
    """Live snapshot stream. `frames` caps the stream length (0 = until disconnect, hard cap 120)."""
    capped = min(max(0, frames), SSE_MAX_FRAMES) if frames else 0
    service = _bounded_service(service)
    return StreamingResponse(
        snapshot_stream(service, capped, request=request),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Expires": "0"},
    )
