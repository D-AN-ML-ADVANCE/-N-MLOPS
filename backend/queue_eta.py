"""Room-scoped patient ETA. All stored timestamps are naive UTC."""
from datetime import datetime, timedelta, timezone
from math import ceil

from sqlalchemy.orm import Session

from models.patient import Patient
from models.room_twin import Assignment, Room, RoomService
import operations
from rooms_api import _active_shift, ACTIVE_STATUSES, DEFAULT_AVG_MINUTES, PRIORITY_ORDER, _normalize_service


def _utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value
    return value.astimezone(timezone.utc).replace(tzinfo=None)


def snapshot(db: Session, patient: Patient, now: datetime, start: datetime) -> dict | None:
    now, start = _utc(now), _utc(start)
    if patient.status not in ACTIVE_STATUSES or not patient.created_at or _utc(patient.created_at) < start:
        return None
    room = (db.query(Room.id, Room.code, Room.is_active).join(Assignment, Assignment.room_id == Room.id)
            .filter(Assignment.patient_id == patient.id, Assignment.status == 'active')
            .order_by(Assignment.assigned_at.desc(), Assignment.id.desc()).first())
    if room is None:
        return None

    rows = (db.query(Patient.id, Patient.priority, Patient.token_number, Patient.status,
                     Patient.department, Patient.consulted_at, Patient.called_at, Assignment.assigned_at)
            .join(Assignment, Assignment.patient_id == Patient.id)
            .filter(Assignment.room_id == room.id, Assignment.status == 'active',
                    Patient.status.in_(ACTIVE_STATUSES), Patient.created_at >= start).all())
    mine = next((r for r in rows if r.id == patient.id), None)
    if mine is None:
        return None
    current = max((r for r in rows if r.status != 'waiting'), default=None,
                  key=lambda r: (r.status == 'consulting', r.consulted_at or r.called_at or r.assigned_at, r.id))
    ahead = []
    if mine.status == 'waiting':
        # Same priority buckets and token ordering as rooms_api.room_queue.
        def rank(row):
            return PRIORITY_ORDER.get(row.priority, 4), row.token_number, row.id

        ahead = [r for r in rows if r.status == 'waiting' and rank(r) < rank(mine)]
        services = db.query(RoomService.service_code, RoomService.avg_minutes).filter_by(room_id=room.id)
        minutes = {_normalize_service(code): avg for code, avg in services}

        def duration(row):
            return timedelta(minutes=minutes.get(_normalize_service(row.department)) or DEFAULT_AVG_MINUTES)

        # Anchor to queue events, never the polling clock. Overdue estimates stay due.
        eta = max([mine.assigned_at, *(r.assigned_at for r in ahead)])
        if current:
            began = current.consulted_at or current.called_at or current.assigned_at
            eta = max(eta, began + duration(current))
        eta += sum((duration(r) for r in ahead), timedelta())
    else:
        eta = mine.called_at or mine.consulted_at or mine.assigned_at

    # Pausing new admissions alone does not stop existing consultations.
    shift = _active_shift(db, room.id, now)
    if mine.status == 'waiting' and (not room.is_active or not shift or
            shift.id not in operations.valid_duty_ids(db, [shift])):
        return dict(patients_ahead=len(ahead), queue_position=len(ahead) + 1,
                    current_token=current.token_number if current else None,
                    estimated_wait_minutes=None, eta_at=None, server_now=now.isoformat() + 'Z', room_code=room.code)
    return dict(patients_ahead=len(ahead), queue_position=len(ahead) + 1,
                current_token=current.token_number if current else None,
                estimated_wait_minutes=max(0, ceil((eta - now).total_seconds() / 60)),
                eta_at=eta.isoformat() + 'Z', server_now=now.isoformat() + 'Z', room_code=room.code)
