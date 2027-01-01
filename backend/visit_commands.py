"""Department visit writes. A terminal transition closes its assignment atomically."""
from datetime import datetime, timezone

from fastapi import HTTPException
from sqlalchemy.orm import Session

import aftercare
import operations
import room_catalog
from models.patient import Patient

TERMINAL_STATUSES = ("completed", "skipped", "cancelled")


def require_status(patient: Patient, allowed: tuple[str, ...], action: str) -> None:
    """Reject state changes that make no sense for the current visit status."""
    if patient.status not in allowed:
        raise HTTPException(
            status_code=409,
            detail=(
                f"Cannot {action} token #{patient.token_number}: "
                f"its status is '{patient.status}'. Allowed: {', '.join(allowed)}."
            ),
        )


def transition_status(
    db: Session,
    patient: Patient,
    allowed: tuple[str, ...],
    new_status: str,
    action: str,
) -> Patient:
    """Validate then atomically flip the visit status via compare-and-set.

    require_status + a plain attribute write has a read-check-write window:
    two simultaneous requests (a double click) can both pass validation and
    both commit. The conditional UPDATE re-checks the allowed statuses at
    write time, so a duplicate either becomes a no-op that returns the
    already-transitioned patient (idempotent success) or is rejected with
    the current state.
    """
    require_status(patient, allowed, action)
    mapped = room_catalog.enabled()
    if mapped and new_status in ('called', 'consulting', 'completed', 'skipped'):
        from room_store import active_assignment
        if active_assignment(db, patient.id):
            raise HTTPException(409, 'Use the assigned room console for this visit.')
    handoff = None
    if new_status == 'completed' and not operations.enabled():
        # Mirror the room console when a legacy department completes an assigned visit.
        from room_store import active_assignment, lock_room_state
        handoff = active_assignment(db, patient.id)
        if handoff:
            lock_room_state(db, handoff.room_id)
            current = active_assignment(db, patient.id)
            if not current or current.id != handoff.id:
                raise HTTPException(409, 'Room assignment changed.')
    if new_status in TERMINAL_STATUSES or new_status == 'called':
        # Serialize with self-registration placement, which preserves 'waiting'.
        # Recheck after acquiring the write lock, before closing any assignment.
        db.query(Patient).filter(Patient.id == patient.id).update(
            {Patient.status: Patient.status}, synchronize_session=False)
        db.refresh(patient)
        require_status(patient, allowed, action)
        if mapped and new_status in ('called', 'skipped') and active_assignment(db, patient.id):
            raise HTTPException(409, 'Use the assigned room console for this visit.')
        if new_status == 'called':
            operations.require_unassigned(db, patient.id)
            if not operations.enabled():
                from domain.hospital_time import today_start_utc
                from room_store import active_assignment, awaiting_desk
                assigned = active_assignment(db, patient.id)
                if assigned and awaiting_desk(db, [assigned.room_id], today_start_utc()):
                    raise HTTPException(409, 'Reception must call after completion.')

    if new_status in TERMINAL_STATUSES:
        # Loop22-B: a terminal legacy transition (complete/skip/cancel)
        # on a rooms-assigned patient must close its active Assignment
        # in the same transaction -- otherwise the room stays held by
        # an orphan 'active' assignment for a finished visit (rooms
        # events close it via _close_assignment; legacy transitions
        # never touched the assignments table). Close-before-CAS keeps
        # it atomic with the status flip below: if the CAS loses, the
        # whole transaction is still uncommitted and rolls back.
        from models.room_twin import Assignment as _Assignment
        from sqlalchemy import update as _sa_update
        db.execute(
            _sa_update(_Assignment)
            .where(
                _Assignment.patient_id == patient.id,
                _Assignment.status == "active",
            )
            .values(status="closed", closed_at=datetime.now(timezone.utc).replace(tzinfo=None))
        )

    updated = (
        db.query(Patient)
        .filter(
            Patient.id == patient.id,
            Patient.status.in_(allowed),
            Patient.status != new_status,
        )
        .update({"status": new_status}, synchronize_session=False)
    )
    if updated and handoff:
        from models.room_twin import RoomEvent
        from room_store import bump_room_version, utcnow
        db.add(RoomEvent(room_id=handoff.room_id, patient_id=patient.id, assignment_id=handoff.id,
                         type='complete', created_at=utcnow()))
        bump_room_version(db, handoff.room_id)
    if updated and new_status in ('cancelled', 'skipped') and aftercare.has_plan(db, patient.id):
        db.rollback()
        raise HTTPException(409, 'Finish the planned visit instead.')
    db.commit()
    db.refresh(patient)

    if updated == 0 and patient.status != new_status:
        # Lost a race with a different transition — surface the current state.
        require_status(patient, allowed, action)
    return patient
