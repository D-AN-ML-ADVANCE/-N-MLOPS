"""Room-scoped patient ETA. All stored timestamps are naive UTC."""
from datetime import datetime

from sqlalchemy.orm import Session

from models.patient import Patient
from models.room_twin import Assignment, Room, RoomService
import operations
from domain.hospital_time import to_naive_utc as _utc
from domain.queue_policy import ACTIVE_STATUSES, Entry, estimate, normalize_service
from queue_queries import active_shift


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
    entries = [Entry(*row) for row in rows]
    mine = next((r for r in entries if r.id == patient.id), None)
    if mine is None:
        return None
    minutes = {}
    on_duty = False
    if mine.status == 'waiting' and room.is_active:
        # Pausing intake alone does not stop existing consultations.
        shift = active_shift(db, room.id, now)
        on_duty = shift is not None and shift.id in operations.valid_duty_ids(db, [shift])
        if on_duty:
            services = db.query(RoomService.service_code, RoomService.avg_minutes).filter_by(room_id=room.id)
            minutes = {normalize_service(code): avg for code, avg in services}
    result = estimate(mine, entries, minutes, on_duty=on_duty)
    return dict(patients_ahead=result.ahead, queue_position=result.ahead + 1,
                current_token=result.current_token, estimated_wait_minutes=result.remaining_minutes(now),
                eta_at=result.eta.isoformat() + 'Z' if result.eta else None,
                server_now=now.isoformat() + 'Z', room_code=room.code)
