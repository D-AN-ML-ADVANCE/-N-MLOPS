"""SQLAlchemy expressions shared by the queue and room read paths."""
from datetime import datetime

from sqlalchemy import case
from sqlalchemy.orm import Session

from domain.queue_policy import PRIORITY_ORDER
from models.patient import Patient
from models.room_twin import RoomShift


def priority_rank():
    return case(PRIORITY_ORDER, value=Patient.priority, else_=PRIORITY_ORDER["regular"])


def queue_order():
    return priority_rank().asc(), Patient.token_number.asc(), Patient.id.asc()


def active_shift(db: Session, room_id: int, now: datetime) -> RoomShift | None:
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
