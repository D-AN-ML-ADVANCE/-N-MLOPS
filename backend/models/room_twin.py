"""Reception dispatch / digital-twin models (branch `dieuphoi`, additive only).

These tables implement the room/shift/assignment model from the outpatient
coordination spec. Nothing here alters the legacy department-scoped queue in
main.py: legacy Patient rows simply have no Assignment, and every new column
is nullable so existing databases keep working.
"""

from datetime import datetime, timezone

from sqlalchemy import Boolean, Column, CheckConstraint, DateTime, Float, ForeignKey, Index, Integer, String, text
from sqlalchemy.orm import relationship

from database import Base


def _utc_now_naive():
    return datetime.now(timezone.utc).replace(tzinfo=None)


class Room(Base):
    """A consultation room with a stable code (e.g. P101)."""

    __tablename__ = "rooms"
    # DB-4 additive checks: map coordinates are bounded by the rooms_api
    # schema (ge=0, le=MAP_MAX_X/Y); NULL (unplaced room) stays valid.
    __table_args__ = (
        CheckConstraint(
            "map_x IS NULL OR map_x >= 0", name="ck_rooms_map_x_nonneg"
        ),
        CheckConstraint(
            "map_y IS NULL OR map_y >= 0", name="ck_rooms_map_y_nonneg"
        ),
    )

    id = Column(Integer, primary_key=True, index=True)
    code = Column(String, unique=True, index=True, nullable=False)
    name = Column(String, nullable=False)
    # Clinic-map catalog (additive, nullable): display identity for 2D/3D maps.
    # Geometry (rect/door) stays frontend-owned; machine services stay in RoomService.
    name_vi = Column(String(120), nullable=True)
    name_en = Column(String(120), nullable=True)
    zone = Column(String(20), nullable=True)
    category = Column(String(20), nullable=True)
    doctor_display = Column(String(120), nullable=True)
    hours_display = Column(String(120), nullable=True)
    services_display = Column(String, nullable=True)  # JSON-encoded list[str]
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
    # DB-DEEP2: unique (room_id, service_code) is the declared invariant.
    # Fresh DBs get it via create_all; existing dirty DBs only get it from
    # ensure_indexes() AFTER database.cleanup_duplicate_room_services()
    # has removed true duplicates (explicit call, never at boot) -- see
    # database.ensure_indexes, which skips this index while duplicates
    # remain instead of crashing startup. service_code is written
    # normalized (strip/lower/alias in rooms_api._normalize_service) by
    # every write path, so the unique key is on the stored form.
    __table_args__ = (
        # DB-4: avg_minutes is a duration; every write path sends a positive
        # value (schema/service defaults 6.0) or NULL (unknown). A <=0 row
        # would poison wait estimates. NULL stays valid.
        CheckConstraint(
            "avg_minutes IS NULL OR avg_minutes > 0",
            name="ck_room_services_avg_positive",
        ),
        Index(
            "uq_room_services_room_service",
            "room_id", "service_code",
            unique=True,
        ),
    )

    id = Column(Integer, primary_key=True, index=True)
    room_id = Column(Integer, ForeignKey("rooms.id"), nullable=False, index=True)
    service_code = Column(String, nullable=False, index=True)
    avg_minutes = Column(Float, nullable=True)

    room = relationship("Room", back_populates="services")


class RoomShift(Base):
    """One staffed opening window for a room. Overlapping windows are rejected
    by the API on the same room (spec UC05 / roadmap UC01)."""

    __tablename__ = "room_shifts"
    # Serves the active-shift and overlap queries (room, status, open/close).
    __table_args__ = (
        # DB-4: create_shift already rejects close<=open with 422 in
        # rooms_api; this makes the invariant hold for any other writer.
        # Status vocab from rooms_api: created "open", overlap query treats
        # everything != "closed" as live; no other status is ever written.
        CheckConstraint("close_at > open_at", name="ck_room_shifts_window"),
        CheckConstraint(
            "status IN ('open','closed')", name="ck_room_shifts_status_vocab"
        ),
        Index("ix_room_shifts_room_status_window", "room_id", "status", "open_at", "close_at"),
    )

    id = Column(Integer, primary_key=True, index=True)
    room_id = Column(Integer, ForeignKey("rooms.id"), nullable=False)
    assigned_user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    pending_user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    checked_in_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    staff_name = Column(String, nullable=False)
    open_at = Column(DateTime, nullable=False, index=True)
    close_at = Column(DateTime, nullable=False, index=True)
    accepts_new = Column(Boolean, default=True, nullable=False)
    status = Column(String, default="open", nullable=False)
    # Nurse check-in at the assigned room ("xac nhan co mat").
    checked_in_at = Column(DateTime, nullable=True)
    last_signal_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=_utc_now_naive, nullable=True)

    room = relationship("Room", back_populates="shifts")


class RoomState(Base):
    """Per-room twin snapshot version. Bumped exactly once per state change;
    clients confirm assignments against this version (optimistic lock)."""

    __tablename__ = "room_states"
    # DB-4: version is a bump-only CAS counter (rooms_api +1 update), so a
    # negative value can only come from a corrupt writer.
    __table_args__ = (
        CheckConstraint("version >= 0", name="ck_room_states_version_nonneg"),
    )

    id = Column(Integer, primary_key=True, index=True)
    room_id = Column(Integer, ForeignKey("rooms.id"), unique=True, nullable=False, index=True)
    version = Column(Integer, default=0, nullable=False)
    updated_at = Column(DateTime, default=_utc_now_naive, onupdate=_utc_now_naive, nullable=True)

    room = relationship("Room", back_populates="state")


class Assignment(Base):
    """One patient-to-room placement. Transfers close the old row and open a
    new one; the patient keeps the same visit/token throughout."""

    __tablename__ = "assignments"
    # Two hot paths: a room's active queue ordered by assignment time, and a
    # visit's active/last assignment. Columns all exist since table creation,
    # so ensure_indexes() is safe on pre-existing tables.
    __table_args__ = (
        Index("ix_assignments_room_status_time", "room_id", "status", "assigned_at"),
        Index("ix_assignments_patient_status_time", "patient_id", "status", "assigned_at"),
        # DB-4: only "active"/"closed" are ever written; version counter on
        # RoomState is bump-only (+1 CAS), never negative.
        CheckConstraint(
            "status IN ('active','closed')", name="ck_assignments_status_vocab"
        ),
        # R2: at most one active assignment per patient (DB-level invariant).
        # Partial unique: many closed rows and other patients' active rows
        # are unaffected. On a dirty historical DB (duplicate actives) the
        # index cannot be created until cleanup closes the older duplicate
        # actives (keeping the newest); ensure_indexes() guards against
        # crashing on that - see database.cleanup_duplicate_active_assignments().
        Index(
            "uq_assignments_one_active_per_patient",
            "patient_id",
            unique=True,
            sqlite_where=text("status = 'active'"),
            postgresql_where=text("status = 'active'"),
        ),
    )

    id = Column(Integer, primary_key=True, index=True)
    # DB-DEEP2 drop-probe: patient_id/room_id/status singles are prefixes
    # of (patient,status,time)/(room,status,time) composites (20k PG16,
    # no plan regression; see models/patient.py note). Metadata only.
    patient_id = Column(Integer, ForeignKey("patients.id"), nullable=False)
    room_id = Column(Integer, ForeignKey("rooms.id"), nullable=False)
    shift_id = Column(Integer, ForeignKey("room_shifts.id"), nullable=True, index=True)
    status = Column(String, default="active", nullable=False)  # active | closed
    reason = Column(String, nullable=True)
    idempotency_key = Column(String, nullable=True, unique=True, index=True)
    assigned_at = Column(DateTime, default=_utc_now_naive, nullable=False, index=True)
    closed_at = Column(DateTime, nullable=True)


class RoomEvent(Base):
    """Append-only visit milestone log (call/consult/complete/skip) used to
    dedupe retries via idempotency_key and to audit the twin."""

    __tablename__ = "room_events"
    # Composite for the (patient, idempotency_key) dedupe lookup; rows with a
    # NULL key stay valid because this index is not unique.
    __table_args__ = (
        Index("ix_room_events_patient_key", "patient_id", "idempotency_key"),
        Index("ix_room_events_patient_time", "patient_id", "created_at"),
        # DB-4: VisitEventCreate Literal in rooms_api is the single writer
        # vocabulary for RoomEvent.type.
        CheckConstraint(
            "type IN ('call','consult','complete','skip','cancel','absent')",
            name="ck_room_events_type_vocab",
        ),
    )

    id = Column(Integer, primary_key=True, index=True)
    room_id = Column(Integer, ForeignKey("rooms.id"), nullable=True, index=True)
    patient_id = Column(Integer, ForeignKey("patients.id"), nullable=False)
    assignment_id = Column(Integer, ForeignKey("assignments.id"), nullable=True)
    type = Column(String, nullable=False, index=True)
    idempotency_key = Column(String, nullable=True, index=True)
    created_at = Column(DateTime, default=_utc_now_naive, nullable=False, index=True)

class ClinicalStep(Base):
    """UC06 clinical order/step for a visit. Visit cannot complete while pending."""
    __tablename__ = "clinical_steps"
    # Pending-step gate on visit completion filters (patient_id, status).
    __table_args__ = (
        Index("ix_clinical_steps_patient_status", "patient_id", "status"),
        # DB-4: steps are created "pending" and completed via CAS to "done";
        # the completion gate counts status="pending" exactly.
        CheckConstraint(
            "status IN ('pending','done')", name="ck_clinical_steps_status_vocab"
        ),
    )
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
    # Non-unique: a room may legitimately hold several staff rows (and
    # employee_code is nullable); this serves the per-room matrix query.
    __table_args__ = (
        Index("ix_room_staff_room_employee", "room_id", "employee_code"),
    )
    id = Column(Integer, primary_key=True, index=True)
    room_id = Column(Integer, ForeignKey("rooms.id"), nullable=False, index=True)
    staff_name = Column(String, nullable=True, index=True)
    employee_code = Column(String, nullable=True, index=True)
    # DB-DEEP2: real FK for new DBs (doctor_report reports orphan user_ids
    # on old DBs; no rebuild retrofit). Nullable: rows keyed only by
    # employee_code/staff_name legitimately have no user row.
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)
    role = Column(String, nullable=True, index=True)
    created_at = Column(DateTime, default=_utc_now_naive, nullable=False, index=True)
