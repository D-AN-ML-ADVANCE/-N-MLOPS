"""Reception dispatch API (branch `dieuphoi`): rooms, shifts, assignments.

Additive router mounted at /rooms. The legacy department-scoped endpoints in
main.py are untouched; this module implements the coordination spec:
reception intake (UC01), twin-based room suggestion with estimated wait W
(UC02), per-room call handling (UC03), transfer of waiting visits (UC04),
room shifts (UC05), load snapshot (UC08) and the patient journey (UC07).

Day-scoping helpers intentionally mirror main.py (hospital day in IST) and
are kept local to avoid a circular import.
"""

import asyncio
import base64
import hashlib
import hmac
import os
import statistics
import json
from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from starlette.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from auth import claims_may_access, require_patient_or_role, require_role
from database import get_db
from models.department import Department
from models.patient import Patient
from models.room_twin import Assignment, ClinicalStep, Room, RoomEvent, RoomService, RoomShift, RoomStaffAssignment, RoomState

router = APIRouter(prefix="/rooms", tags=["rooms"])

HOSPITAL_TIMEZONE = timezone(timedelta(hours=5, minutes=30))  # IST, as in main.py
ACTIVE_STATUSES = ("waiting", "called", "consulting")
AWAITING = "awaiting_assignment"
PRIORITY_ORDER = {"emergency": 1, "elderly": 2, "pregnant": 2, "follow_up": 3, "regular": 4}
DEFAULT_AVG_MINUTES = 8.0  # mirrors AVERAGE_CONSULTATION_TIME in main.py
STAFF = ("staff", "admin")


def _utcnow() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)

SERVICE_ALIASES = {"cardio":"cardiology","cardiac":"cardiology","ortho":"orthopedics","orthopaedics":"orthopedics","gp":"general","paeds":"pediatrics","peds":"pediatrics","paediatrics":"pediatrics","neuro":"neurology"}
def _normalize_service(service) -> str:
    s=str(service or "").strip().lower()
    return SERVICE_ALIASES.get(s,s)
SIGNAL_CADENCE_NORMAL=15
SIGNAL_CADENCE_URGENT=45
SIGNAL_FRESH_SECONDS=45
def _qr_secret() -> str:
    return os.environ.get("AUTH_SECRET") or os.environ.get("JWT_SECRET") or os.environ.get("SECRET_KEY") or "rooms-qr-dev-secret"
def _qr_sign(payload_str: str) -> str:
    return hmac.new(_qr_secret().encode(), payload_str.encode(), hashlib.sha256).hexdigest()
def _qr_encode(patient):
    obj={"visit_id":patient.id,"patient_id":patient.id,"token_number":patient.token_number,"token":patient.token_number,"phone":patient.phone,"department":patient.department,"service":patient.department,"status":patient.status}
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


def _bump_room_version(db: Session, room_id: int) -> int:
    state = db.query(RoomState).filter(RoomState.room_id == room_id).first()
    if state is None:
        state = RoomState(room_id=room_id, version=0)
        db.add(state)
        db.flush()
    state.version += 1
    state.updated_at = _utcnow()
    return state.version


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


def _service_minutes(db: Session, room_id: int, service_code: str) -> float | None:
    row = (
        db.query(RoomService)
        .filter(RoomService.room_id == room_id)
        .all()
    )
    _t=_normalize_service(service_code)
    for svc in row:
        if _normalize_service(svc.service_code) == _t:
            return svc.avg_minutes
    return None


def _has_service(db: Session, room_id: int, service_code: str) -> bool:
    _t=_normalize_service(service_code)
    return _service_minutes(db, room_id, service_code) is not None or any(
        _normalize_service(svc.service_code) == _t
        for svc in db.query(RoomService).filter(RoomService.room_id == room_id).all()
    )


def _active_assignment(db: Session, patient_id: int) -> Assignment | None:
    return (
        db.query(Assignment)
        .filter(Assignment.patient_id == patient_id, Assignment.status == "active")
        .order_by(Assignment.assigned_at.desc())
        .first()
    )


def _room_patients(db: Session, room_id: int) -> list[Patient]:
    rows = (
        db.query(Assignment.patient_id)
        .filter(Assignment.room_id == room_id, Assignment.status == "active")
        .all()
    )
    ids = [row[0] for row in rows]
    if not ids:
        return []
    return db.query(Patient).filter(Patient.id.in_(ids)).all()


def _room_summary(db: Session, room: Room, service_code: str, now: datetime) -> dict:
    """Eligibility + estimated wait W for one room (spec section 7).

    W = remaining time of the visit holding the room position (full expected
    duration if called, time left if consulting) + expected duration of every
    waiting visit ahead in this room. Called visits are NOT counted as waiting.
    """
    shift = _active_shift(db, room.id, now)
    service_code=_normalize_service(service_code)
    has_service = _has_service(db, room.id, service_code)
    configured_avg = _service_minutes(db, room.id, service_code) or DEFAULT_AVG_MINUTES
    durations=[]
    for pat in db.query(Patient).filter(Patient.department==service_code, Patient.completed_at.isnot(None), Patient.consulted_at.isnot(None)).all():
        if db.query(Assignment).filter(Assignment.patient_id==pat.id, Assignment.room_id==room.id).first():
            d=(pat.completed_at-pat.consulted_at).total_seconds()/60.0
            if d>0: durations.append(d)
    median=statistics.median(durations) if durations else configured_avg
    avg=median

    patients = _room_patients(db, room.id)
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

    eligible = (
        shift is not None
        and has_service
        and shift.accepts_new
        and shift.checked_in_at is not None
    )

    if shift is None:
        position = "closed"
    elif not shift.accepts_new:
        position = "paused"
    elif shift.checked_in_at is None:
        position = "unconfirmed"
    elif consulting:
        position = "busy"
    elif called:
        position = "called"
    else:
        position = "ready"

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
        "staff_checked_in": bool(shift and shift.checked_in_at is not None),
        "waiting_count": len(waiting),
        "called_token": called[0].token_number if called else None,
        "consulting_token": consulting[0].token_number if consulting else None,
        "avg_minutes": avg,
        "estimated_wait_minutes": round(remaining + len(waiting) * avg, 1),
        "room_version": _room_version(db, room.id),
        "last_assigned_at": _iso(last_assigned),
        "map_x": getattr(room,"map_x",None), "map_y": getattr(room,"map_y",None),
        "median_consult_minutes": median, "configured_avg_minutes": configured_avg,
        "last_signal_at": _iso(shift.last_signal_at) if shift and shift.last_signal_at else None,
        "signal_age_seconds": ((now-shift.last_signal_at).total_seconds() if shift and shift.last_signal_at else None),
        "signal_fresh": bool(shift and shift.last_signal_at and (now-shift.last_signal_at).total_seconds()<=SIGNAL_FRESH_SECONDS),
        "cadence_seconds": (SIGNAL_CADENCE_URGENT if position in ("called","busy") else SIGNAL_CADENCE_NORMAL),
        "_last_assigned_ts": last_assigned.timestamp() if last_assigned else 0.0,
    }


def _snapshot_payload(db: Session, service_code: str, now: datetime) -> dict:
    rooms = db.query(Room).filter(Room.is_active == True).all()  # noqa: E712
    summaries = [_room_summary(db, room, service_code, now) for room in rooms]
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


def _transfer_suggestions_payload(db: Session, service_code: str, now: datetime) -> dict:
    """Advisory only: suggest moving waiting visits to a less loaded room.

    Reuses _room_summary (eligibility + estimated wait W). Only eligible
    rooms can be source or target. The best target is the first eligible,
    different room with a strictly lower estimated wait, ordered exactly
    like _snapshot_payload: wait asc, waiting asc, oldest last_assigned.
    Never mutates assignments.
    """
    rooms = db.query(Room).filter(Room.is_active == True).all()  # noqa: E712
    summaries = [_room_summary(db, room, service_code, now) for room in rooms]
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

class RoomServiceIn(BaseModel):
    service_code: str = Field(..., min_length=1)
    avg_minutes: float | None = None


class RoomCreate(BaseModel):
    code: str = Field(..., min_length=1, max_length=20)
    name: str = Field(..., min_length=1)
    department_code: str | None = None
    services: list[RoomServiceIn] = []
    map_x: float | None = None
    map_y: float | None = None


@router.post("", status_code=201, dependencies=[Depends(require_role("admin"))])
def create_room(payload: RoomCreate, db: Session = Depends(get_db)):
    code = payload.code.strip().upper()
    if db.query(Room).filter(Room.code == code).first():
        raise HTTPException(status_code=409, detail=f"Room code '{code}' already exists.")
    room = Room(
        code=code,
        name=payload.name.strip(),
        department_code=(_normalize_service(payload.department_code) if (payload.department_code or "").strip() else None),
        map_x=payload.map_x,
        map_y=payload.map_y,
        is_active=True,
    )
    db.add(room)
    db.flush()
    db.add(RoomState(room_id=room.id, version=0))
    for svc in payload.services:
        db.add(
            RoomService(
                room_id=room.id,
                service_code=_normalize_service(svc.service_code),
                avg_minutes=svc.avg_minutes,
            )
        )
    db.commit()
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


@router.get("", dependencies=[Depends(require_role(*STAFF))])
def list_rooms(db: Session = Depends(get_db)):
    rooms = db.query(Room).filter(Room.is_active == True).all()  # noqa: E712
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
    room_id: int
    staff_name: str = Field(..., min_length=1)
    open_at: datetime
    close_at: datetime
    accepts_new: bool = True


@router.post("/shifts", status_code=201, dependencies=[Depends(require_role("admin"))])
def create_shift(payload: ShiftCreate, db: Session = Depends(get_db)):
    room = _get_room_or_404(db, payload.room_id)
    open_at, close_at = _to_naive_utc(payload.open_at), _to_naive_utc(payload.close_at)
    if close_at <= open_at:
        raise HTTPException(status_code=422, detail="close_at must be after open_at.")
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
        raise HTTPException(
            status_code=409,
            detail=(
                f"Room {room.code} already has shift #{overlap.id} "
                f"({_iso(overlap.open_at)} .. {_iso(overlap.close_at)})."
            ),
        )
    shift = RoomShift(
        room_id=room.id,
        staff_name=payload.staff_name.strip(),
        open_at=open_at,
        close_at=close_at,
        accepts_new=payload.accepts_new,
        status="open",
        last_signal_at=_utcnow(),
    )
    db.add(shift)
    db.flush()
    _bump_room_version(db, room.id)
    db.commit()
    db.refresh(shift)
    return _shift_out(shift)


@router.post("/shifts/{shift_id}/check-in", dependencies=[Depends(require_role(*STAFF))])
def check_in_shift(shift_id: int, db: Session = Depends(get_db)):
    shift = db.query(RoomShift).filter(RoomShift.id == shift_id).first()
    if not shift:
        raise HTTPException(status_code=404, detail="Shift not found")
    now = _utcnow()
    shift.checked_in_at = now
    shift.last_signal_at = now
    _bump_room_version(db, shift.room_id)
    db.commit()
    db.refresh(shift)
    return _shift_out(shift)


# ---------------------------------------------------------------------------
# Snapshot (UC02 / UC08)
# ---------------------------------------------------------------------------

@router.get("/snapshot", dependencies=[Depends(require_role("staff", "admin", "hospital"))])
def get_snapshot(service: str, db: Session = Depends(get_db)):
    return _snapshot_payload(db, _normalize_service(service), _utcnow())


@router.get("/transfer-suggestions", dependencies=[Depends(require_role(*STAFF))])
def get_transfer_suggestions(service: str, db: Session = Depends(get_db)):
    return _transfer_suggestions_payload(db, _normalize_service(service), _utcnow())


@router.get("/awaiting", dependencies=[Depends(require_role(*STAFF))])
def list_awaiting(db: Session = Depends(get_db)):
    rows = (
        db.query(Patient)
        .filter(Patient.status == AWAITING, Patient.created_at >= _today_start_utc())
        .order_by(Patient.created_at.asc(), Patient.token_number.asc())
        .all()
    )
    return [_visit_out(p) for p in rows]


@router.get("/{room_id}/queue", dependencies=[Depends(require_role(*STAFF))])
def room_queue(room_id: int, db: Session = Depends(get_db)):
    _get_room_or_404(db, room_id)
    patients = [
        p for p in _room_patients(db, room_id) if p.status in ACTIVE_STATUSES
    ]
    patients.sort(
        key=lambda p: (PRIORITY_ORDER.get(p.priority or "regular", 4), p.token_number)
    )
    assignment_by_patient = {
        a.patient_id: a
        for a in db.query(Assignment)
        .filter(Assignment.room_id == room_id, Assignment.status == "active")
        .all()
    }
    return [_visit_out(p, assignment_by_patient.get(p.id)) for p in patients]


# ---------------------------------------------------------------------------
# Reception intake (UC01)
# ---------------------------------------------------------------------------

class VisitCreate(BaseModel):
    name: str = Field(..., min_length=1)
    age: int
    phone: str = Field(..., pattern=r"^[0-9]{10}$")
    service: str = Field(..., min_length=1)
    priority: str | None = "regular"
    symptoms: str | None = None
    idempotency_key: str = Field(..., min_length=1)


@router.post("/visits", dependencies=[Depends(require_role(*STAFF))])
def create_reception_visit(payload: VisitCreate, db: Session = Depends(get_db)):
    key = payload.idempotency_key.strip()
    existing = db.query(Patient).filter(Patient.intake_key == key).first()
    if existing:
        return _visit_out(existing)

    name = payload.name.strip()
    if not name:
        raise HTTPException(status_code=422, detail="Patient name cannot be empty.")
    if not 1 <= payload.age <= 120:
        raise HTTPException(status_code=422, detail="Age must be between 1 and 120.")
    service = _normalize_service(payload.service)

    known_service = next((s for s in db.query(RoomService).all() if _normalize_service(s.service_code)==service),None) or next((d for d in db.query(Department).all() if _normalize_service(d.code)==service),None)
    if known_service is None:
        raise HTTPException(status_code=422, detail=f"Unknown service '{service}'.")

    today_start = _today_start_utc()
    active_visit = (
        db.query(Patient)
        .filter(
            Patient.phone == payload.phone,
            Patient.status.in_(ACTIVE_STATUSES + (AWAITING,)),
            Patient.created_at >= today_start,
        )
        .order_by(Patient.id.desc())
        .first()
    )
    if active_visit:
        raise HTTPException(
            status_code=409,
            detail={
                "message": (
                    f"This phone already has token #{active_visit.token_number} "
                    f"({active_visit.department}, {active_visit.status})."
                ),
                "patient_id": active_visit.id,
            },
        )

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
        token_number=(last.token_number + 1 if last else 1),
        status=AWAITING,
        symptoms=(payload.symptoms or "").strip() or None,
        priority=(payload.priority or "regular").strip().lower(),
        created_at=_utcnow(),
        intake_key=key, visit_step="awaiting_assignment",
    )
    db.add(patient)
    db.commit()
    db.refresh(patient)
    return _visit_out(patient)


# ---------------------------------------------------------------------------
# Assignments and transfer (UC02 / UC04)
# ---------------------------------------------------------------------------

class AssignmentCreate(BaseModel):
    patient_id: int
    room_id: int
    expected_room_version: int
    idempotency_key: str = Field(..., min_length=1)


@router.post("/assignments", dependencies=[Depends(require_role(*STAFF))])
def create_assignment(payload: AssignmentCreate, db: Session = Depends(get_db)):
    key = payload.idempotency_key.strip()
    existing = (
        db.query(Assignment).filter(Assignment.idempotency_key == key).first()
    )
    if existing:
        return _assignment_out(existing, db, _get_patient_or_404(db, existing.patient_id))

    patient = _get_patient_or_404(db, payload.patient_id)
    if patient.status != AWAITING:
        raise HTTPException(
            status_code=409,
            detail=(
                f"Visit #{patient.token_number} is '{patient.status}', not awaiting "
                "assignment. Use the transfer endpoint to move a waiting visit."
            ),
        )
    room = _get_room_or_404(db, payload.room_id)
    now = _utcnow()
    summary = _room_summary(db, room, patient.department, now)
    if not summary["eligible"]:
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
    db.add(assignment)
    patient.status = "waiting"
    _bump_room_version(db, room.id)
    db.commit()
    db.refresh(assignment)
    return _assignment_out(assignment, db, patient)


class TransferCreate(BaseModel):
    patient_id: int
    to_room_id: int
    expected_from_version: int
    expected_to_version: int
    reason: str | None = None
    idempotency_key: str | None = None


@router.post("/assignments/transfer", dependencies=[Depends(require_role(*STAFF))])
def transfer_visit(payload: TransferCreate, db: Session = Depends(get_db)):
    if payload.idempotency_key:
        existing = (
            db.query(Assignment)
            .filter(Assignment.idempotency_key == payload.idempotency_key.strip())
            .first()
        )
        if existing:
            return _assignment_out(
                existing, db, _get_patient_or_404(db, existing.patient_id)
            )

    patient = _get_patient_or_404(db, payload.patient_id)
    current = _active_assignment(db, patient.id)
    if current is None:
        raise HTTPException(
            status_code=409, detail="Visit has no active room assignment to transfer."
        )
    if patient.status != "waiting":
        raise HTTPException(
            status_code=409,
            detail=f"Only waiting visits can transfer; this visit is '{patient.status}'.",
        )
    target = _get_room_or_404(db, payload.to_room_id)
    if target.id == current.room_id:
        raise HTTPException(status_code=422, detail="Visit is already in that room.")

    now = _utcnow()
    summary = _room_summary(db, target, patient.department, now)
    if not summary["eligible"]:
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
    shift = _active_shift(db, target.id, now)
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
    db.flush()
    _bump_room_version(db, source.id)
    _bump_room_version(db, target.id)
    db.commit()
    db.refresh(assignment)
    result = _assignment_out(assignment, db, patient)
    result["from_room_code"] = source.code
    return result


# ---------------------------------------------------------------------------
# Room events (UC03)
# ---------------------------------------------------------------------------

class VisitEventCreate(BaseModel):
    type: Literal["call", "consult", "complete", "skip", "cancel", "absent"]
    room_id: int | None = None
    idempotency_key: str | None = None


@router.post("/visits/{patient_id}/events", dependencies=[Depends(require_role(*STAFF))])
def record_visit_event(patient_id: int, payload: VisitEventCreate, db: Session = Depends(get_db)):
    patient = _get_patient_or_404(db, patient_id)
    assignment = _active_assignment(db, patient.id)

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
        if patient.status not in ("waiting", "called", "consulting", AWAITING):
            raise HTTPException(
                status_code=409, detail=f"Cannot cancel a visit in status '{patient.status}'."
            )
        patient.status = "cancelled"
        patient.visit_step = "cancelled"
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
        db.commit()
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
    if payload.type == "call":
        if patient.status != "waiting":
            raise HTTPException(
                status_code=409, detail=f"Cannot call a visit in status '{patient.status}'."
            )
        holder = next(
            (p for p in _room_patients(db, assignment.room_id)
             if p.id != patient.id and p.status in ("called", "consulting")),
            None,
        )
        if holder is not None:
            raise HTTPException(
                status_code=409,
                detail=(
                    f"Room is holding token #{holder.token_number} ({holder.status}). "
                    "Complete or skip that visit first."
                ),
            )
        patient.status = "called"
        patient.called_at = now
    elif payload.type == "consult":
        if patient.status not in ("called", "consulting"):
            raise HTTPException(
                status_code=409, detail=f"Cannot start consultation from '{patient.status}'."
            )
        patient.status = "consulting"
        if patient.consulted_at is None:
            patient.consulted_at = now
    elif payload.type == "complete":
        if patient.status not in ("called", "consulting"):
            raise HTTPException(
                status_code=409, detail=f"Cannot complete a visit in status '{patient.status}'."
            )
        _pending=db.query(ClinicalStep).filter(ClinicalStep.patient_id==patient.id, ClinicalStep.status=="pending").all()
        if _pending:
            raise HTTPException(status_code=409, detail={"message":"Clinical steps pending: complete them before completing visit.","pending_step_ids":[s.id for s in _pending]})
        patient.status = "completed"
        patient.completed_at = now
        assignment.status = "closed"
        assignment.closed_at = now
    elif payload.type == "cancel":
        if patient.status not in ("waiting","called","consulting","awaiting_assignment"):
            raise HTTPException(status_code=409, detail=f"Cannot cancel a visit in status '{patient.status}'.")
        patient.status="cancelled"; assignment.status="closed"; assignment.closed_at=now
    elif payload.type == "absent":
        if patient.status not in ("waiting","called","consulting"):
            raise HTTPException(status_code=409, detail=f"Cannot mark absent a visit in status '{patient.status}'.")
        patient.status="absent"; assignment.status="closed"; assignment.closed_at=now
    else:  # skip
        if patient.status not in ("waiting", "called", "consulting"):
            raise HTTPException(
                status_code=409, detail=f"Cannot skip a visit in status '{patient.status}'."
            )
        patient.status = "skipped"
        assignment.status = "closed"
        assignment.closed_at = now

    try: patient.visit_step=patient.status
    except Exception: pass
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
    _bump_room_version(db, assignment.room_id)
    db.commit()
    db.refresh(patient)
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
    claims: dict = Depends(require_patient_or_role("staff", "admin")),
    db: Session = Depends(get_db),
):
    patient = _get_patient_or_404(db, patient_id)
    if not claims_may_access(claims, patient):
        raise HTTPException(status_code=403, detail="This record belongs to a different patient.")

    assignments = (
        db.query(Assignment)
        .filter(Assignment.patient_id == patient.id)
        .order_by(Assignment.assigned_at.asc())
        .all()
    )
    assignment_rows = []
    for assignment in assignments:
        room = db.query(Room).filter(Room.id == assignment.room_id).first()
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
    events = (
        db.query(RoomEvent)
        .filter(RoomEvent.patient_id == patient.id)
        .order_by(RoomEvent.created_at.asc())
        .all()
    )
    event_rows = []
    for event in events:
        room = db.query(Room).filter(Room.id == event.room_id).first() if event.room_id else None
        event_rows.append(
            {"type": event.type, "room_code": room.code if room else None, "at": _iso(event.created_at)}
        )

    active = _active_assignment(db, patient.id)
    active_room = (
        db.query(Room).filter(Room.id == active.room_id).first() if active else None
    )
    current_room_code = active_room.code if active_room else None

    if patient.status == AWAITING:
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

    return {
        "visit": _visit_out(patient, active, active_room),
        "current_room_code": current_room_code,
        "assignments": assignment_rows,
        "events": event_rows,
        "next_step": next_step,
    }



# --- Batch B/C endpoints ---
@router.get("/permission-matrix", dependencies=[Depends(require_role(*STAFF))])
def permission_matrix(db: Session = Depends(get_db)):
    rooms = db.query(Room).all()
    rows = []
    for room in rooms:
        assigns=[]
        try:
            assigns = db.query(RoomStaffAssignment).filter(RoomStaffAssignment.room_id==room.id).all()
        except Exception:
            assigns=[]
        rows.append({"room_id":room.id,"room_code":room.code,"code":room.code,
            "assignments":[{"id":a.id,"staff_name":a.staff_name,"employee_code":a.employee_code,"role":a.role,"user_id":a.user_id} for a in assigns],
            "roles":{"admin":True,"hospital":True,"staff": bool(assigns) if assigns else True,"patient":False}})
    return {"rooms":rows,"matrix":rows,"rows":rows,"roles":["admin","hospital","staff","patient"]}

@router.post("/seed-demo", dependencies=[Depends(require_role("admin"))])
def seed_demo(db: Session = Depends(get_db)):
    now=_utcnow()
    seeded=[]
    for code,svc,x,y in [("P101","general",10.0,10.0),("P102","general",20.0,10.0),("P103","orthopedics",30.0,10.0)]:
        room=db.query(Room).filter(Room.code==code).first()
        if room is None:
            room=Room(code=code,name=f"Room {code}",department_code=svc,map_x=x,map_y=y,is_active=True)
            db.add(room); db.flush(); db.add(RoomState(room_id=room.id,version=0))
            db.add(RoomService(room_id=room.id,service_code=svc,avg_minutes=6.0))
        else:
            # ensure service present
            if not db.query(RoomService).filter(RoomService.room_id==room.id, RoomService.service_code==svc).first():
                db.add(RoomService(room_id=room.id,service_code=svc,avg_minutes=6.0))
        seeded.append({"id":room.id,"code":room.code})
    db.commit()
    return {"seeded":seeded,"rooms":seeded,"codes":[s["code"] for s in seeded]}

@router.post("/{room_id}/signal", dependencies=[Depends(require_role(*STAFF))])
def room_signal(room_id: int, db: Session = Depends(get_db)):
    room=_get_room_or_404(db,room_id); now=_utcnow()
    shift=_active_shift(db,room.id,now)
    if shift is None:
        shift=db.query(RoomShift).filter(RoomShift.room_id==room.id, RoomShift.status=="open").order_by(RoomShift.open_at.desc()).first()
    if shift is None:
        # No open shift: recording a signal must not fabricate staff presence.
        # The room stays closed/unconfirmed in the snapshot until a real
        # shift is opened and checked in.
        return {"room_id":room.id,"code":room.code,"last_signal_at":None,"signal_age_seconds":None,"signal_fresh":False,"cadence_seconds":SIGNAL_CADENCE_NORMAL,"shift_id":None}
    shift.last_signal_at=now
    _bump_room_version(db,room.id); db.commit()
    holders=[p for p in _room_patients(db,room.id) if p.status in ("called","consulting")]
    cadence=SIGNAL_CADENCE_URGENT if holders else SIGNAL_CADENCE_NORMAL
    return {"room_id":room.id,"code":room.code,"last_signal_at":_iso(now),"signal_age_seconds":0.0,"signal_fresh":True,"cadence_seconds":cadence,"shift_id":shift.id}

@router.get("/visits/{patient_id}/qr", dependencies=[Depends(require_role(*STAFF))])
def visit_qr(patient_id: int, db: Session = Depends(get_db)):
    patient=_get_patient_or_404(db,patient_id)
    payload,signature=_qr_encode(patient)
    return {"visit_id":patient.id,"patient_id":patient.id,"payload":payload,"signature":signature,"token_number":patient.token_number,"phone":patient.phone,"service":patient.department}

class QrVerifyIn(BaseModel):
    payload: str | None = None
    signature: str | None = None
    visit_id: int | None = None

@router.post("/visits/qr/verify", dependencies=[Depends(require_role(*STAFF))])
def verify_qr(payload_in: QrVerifyIn, db: Session = Depends(get_db)):
    payload=payload_in.payload or ""
    signature=payload_in.signature or ""
    if not payload or not signature:
        raise HTTPException(status_code=400, detail="payload and signature required")
    expected=_qr_sign(payload)
    valid=hmac.compare_digest(expected,signature)
    decoded=None
    if valid:
        try:
            padded=payload+"="*(-len(payload)%4)
            decoded=json.loads(base64.urlsafe_b64decode(padded.encode()))
        except Exception:
            valid=False
    return {"valid":valid,"verified":valid,"visit_id":(decoded.get("visit_id") if decoded else payload_in.visit_id),"payload":decoded}

class ClinicalOrderIn(BaseModel):
    type: str = Field(..., min_length=1)
    note: str | None = None

def _clinical_out(s):
    return {"id":s.id,"patient_id":s.patient_id,"visit_id":s.patient_id,"room_id":s.room_id,"type":s.type,"note":s.note,"status":s.status,"created_at":_iso(s.created_at),"completed_at":_iso(s.completed_at),"completed_by":s.completed_by}

@router.post("/visits/{patient_id}/clinical/orders", status_code=201, dependencies=[Depends(require_role(*STAFF))])
def create_clinical_order(patient_id: int, payload: ClinicalOrderIn, db: Session = Depends(get_db)):
    patient=_get_patient_or_404(db,patient_id)
    if patient.status in ("completed", "cancelled", "absent", "skipped"):
        raise HTTPException(status_code=409, detail=f"Cannot add a clinical step to a {patient.status} visit.")
    assignment=_active_assignment(db,patient.id)
    step=ClinicalStep(patient_id=patient.id, room_id=(assignment.room_id if assignment else None), assignment_id=(assignment.id if assignment else None), type=payload.type.strip().lower(), note=payload.note, status="pending", created_at=_utcnow())
    db.add(step)
    patient.visit_step="clinical_pending"
    db.commit(); db.refresh(step)
    return _clinical_out(step)

@router.post("/clinical/{step_id}/complete", dependencies=[Depends(require_role(*STAFF))])
def complete_clinical(step_id: int, db: Session = Depends(get_db), claims: dict = Depends(require_role(*STAFF))):
    step=db.query(ClinicalStep).filter(ClinicalStep.id==step_id).first()
    if not step: raise HTTPException(status_code=404, detail="Clinical step not found")
    if step.status == "done":
        # Replaying the completion is a no-op, not an error.
        return _clinical_out(step)
    step.status="done"; step.completed_at=_utcnow(); step.completed_by=claims.get("name") or claims.get("sub")
    patient=db.query(Patient).filter(Patient.id==step.patient_id).first()
    if patient and (patient.visit_step == "clinical_pending" or patient.visit_step is None):
        still_pending=db.query(ClinicalStep).filter(ClinicalStep.patient_id==patient.id, ClinicalStep.status=="pending").count()
        if still_pending == 0:
            patient.visit_step=patient.status
    db.commit(); db.refresh(step)
    return _clinical_out(step)

@router.get("/visits/{patient_id}/clinical/orders", dependencies=[Depends(require_role(*STAFF))])
def list_clinical_orders(patient_id: int, db: Session = Depends(get_db)):
    _get_patient_or_404(db,patient_id)
    return [_clinical_out(s) for s in db.query(ClinicalStep).filter(ClinicalStep.patient_id==patient_id).order_by(ClinicalStep.id.asc()).all()]


# ---------------------------------------------------------------------------
# SSE stream (UC08) – gửi snapshot live theo interval 5s, client có thể fallback polling
# ---------------------------------------------------------------------------

async def snapshot_stream(service: str, max_frames: int):
    """Yield SSE-wrapped snapshot payloads roughly every 5 seconds.

    ``max_frames=0`` streams until the client disconnects.
    """
    count = 0
    while True:
        db = next(get_db())
        try:
            payload = _snapshot_payload(db, _normalize_service(service), _utcnow())
            data = json.dumps(payload)
        except HTTPException as exc:
            data = json.dumps({"error": str(exc.detail), "service": service})
        finally:
            db.close()
        yield f"data: {data}\n\n"
        count += 1
        if max_frames and count >= max_frames:
            break
        await asyncio.sleep(5)


@router.get("/stream", dependencies=[Depends(require_role("staff", "admin", "hospital"))])
def get_snapshot_stream(service: str, frames: int = 0):
    """Live snapshot stream. `frames` caps the stream length (0 = until disconnect)."""
    return StreamingResponse(
        snapshot_stream(service, max(0, frames)),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Expires": "0"},
    )
