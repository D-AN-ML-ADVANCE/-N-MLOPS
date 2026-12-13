"""Reception dispatch / digital-twin models (branch `dieuphoi`, additive only).

These tables implement the room/shift/assignment model from the outpatient
coordination spec. Nothing here alters the legacy department-scoped queue in
main.py: legacy Patient rows simply have no Assignment, and every new column
is nullable so existing databases keep working.
"""

from datetime import datetime, timezone

from sqlalchemy import Column, DateTime, Float, ForeignKey, Integer, String, Boolean
from sqlalchemy.orm import relationship

from database import Base


def _utc_now_naive():
    return datetime.now(timezone.utc).replace(tzinfo=None)


class Room(Base):
    """A consultation room with a stable code (e.g. P101)."""

    __tablename__ = "rooms"

    id = Column(Integer, primary_key=True, index=True)
    code = Column(String, unique=True, index=True, nullable=False)
    name = Column(String, nullable=False)
    department_code = Column(String, nullable=True, index=True)
    # Optional placement on the coordination floor plan (not the 2D map).
    map_x = Column(Float, nullable=True)
    map_y = Column(Float, nullable=True)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime, default=_utc_now_naive, nullable=True)

    services = relationship("RoomService", back_populates="room", cascade="all, delete-orphan")
    shifts = relationship("RoomShift", back_populates="room", cascade="all, delete-orphan")
    state = relationship("RoomState", back_populates="room", uselist=False, cascade="all, delete-orphan")


class RoomService(Base):
    """A service a room can deliver, with its expected consultation minutes."""

    __tablename__ = "room_services"

    id = Column(Integer, primary_key=True, index=True)
    room_id = Column(Integer, ForeignKey("rooms.id"), nullable=False, index=True)
    service_code = Column(String, nullable=False, index=True)
    avg_minutes = Column(Float, nullable=True)

    room = relationship("Room", back_populates="services")


class RoomShift(Base):
    """One staffed opening window for a room. Overlapping windows are rejected
    by the API on the same room (spec UC05 / roadmap UC01)."""

    __tablename__ = "room_shifts"

    id = Column(Integer, primary_key=True, index=True)
    room_id = Column(Integer, ForeignKey("rooms.id"), nullable=False, index=True)
    staff_name = Column(String, nullable=False)
    open_at = Column(DateTime, nullable=False, index=True)
    close_at = Column(DateTime, nullable=False, index=True)
    accepts_new = Column(Boolean, default=True, nullable=False)
    status = Column(String, default="open", nullable=False, index=True)
    # Nurse check-in at the assigned room ("xac nhan co mat").
    checked_in_at = Column(DateTime, nullable=True)
    last_signal_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=_utc_now_naive, nullable=True)

    room = relationship("Room", back_populates="shifts")


class RoomState(Base):
    """Per-room twin snapshot version. Bumped exactly once per state change;
    clients confirm assignments against this version (optimistic lock)."""

    __tablename__ = "room_states"

    id = Column(Integer, primary_key=True, index=True)
    room_id = Column(Integer, ForeignKey("rooms.id"), unique=True, nullable=False, index=True)
    version = Column(Integer, default=0, nullable=False)
    updated_at = Column(DateTime, default=_utc_now_naive, onupdate=_utc_now_naive, nullable=True)

    room = relationship("Room", back_populates="state")


class Assignment(Base):
    """One patient-to-room placement. Transfers close the old row and open a
    new one; the patient keeps the same visit/token throughout."""

    __tablename__ = "assignments"

    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(Integer, ForeignKey("patients.id"), nullable=False, index=True)
    room_id = Column(Integer, ForeignKey("rooms.id"), nullable=False, index=True)
    shift_id = Column(Integer, ForeignKey("room_shifts.id"), nullable=True, index=True)
    status = Column(String, default="active", nullable=False, index=True)  # active | closed
    reason = Column(String, nullable=True)
    idempotency_key = Column(String, nullable=True, unique=True, index=True)
    assigned_at = Column(DateTime, default=_utc_now_naive, nullable=False, index=True)
    closed_at = Column(DateTime, nullable=True)


class RoomEvent(Base):
    """Append-only visit milestone log (call/consult/complete/skip) used to
    dedupe retries via idempotency_key and to audit the twin."""

    __tablename__ = "room_events"

    id = Column(Integer, primary_key=True, index=True)
    room_id = Column(Integer, ForeignKey("rooms.id"), nullable=True, index=True)
    patient_id = Column(Integer, ForeignKey("patients.id"), nullable=False, index=True)
    assignment_id = Column(Integer, ForeignKey("assignments.id"), nullable=True)
    type = Column(String, nullable=False, index=True)
    idempotency_key = Column(String, nullable=True, index=True)
    created_at = Column(DateTime, default=_utc_now_naive, nullable=False, index=True)

class ClinicalStep(Base):
    """UC06 clinical order/step for a visit. Visit cannot complete while pending."""
    __tablename__ = "clinical_steps"
    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(Integer, ForeignKey("patients.id"), nullable=False, index=True)
    room_id = Column(Integer, ForeignKey("rooms.id"), nullable=True, index=True)
    assignment_id = Column(Integer, ForeignKey("assignments.id"), nullable=True, index=True)
    type = Column(String, nullable=False, index=True)
    note = Column(String, nullable=True)
    status = Column(String, default="pending", nullable=False, index=True)
    created_at = Column(DateTime, default=_utc_now_naive, nullable=False, index=True)
    completed_at = Column(DateTime, nullable=True)
    completed_by = Column(String, nullable=True)

class RoomStaffAssignment(Base):
    """Staff-to-room permission assignment for /rooms/permission-matrix."""
    __tablename__ = "room_staff_assignments"
    id = Column(Integer, primary_key=True, index=True)
    room_id = Column(Integer, ForeignKey("rooms.id"), nullable=False, index=True)
    staff_name = Column(String, nullable=True, index=True)
    employee_code = Column(String, nullable=True, index=True)
    user_id = Column(Integer, nullable=True, index=True)
    role = Column(String, nullable=True, index=True)
    created_at = Column(DateTime, default=_utc_now_naive, nullable=False, index=True)
