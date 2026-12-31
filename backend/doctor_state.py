"""Versioned doctor availability. Callers own the transaction."""
from fastapi import HTTPException
from pydantic import BaseModel, Field, StrictBool
from sqlalchemy.orm import Session

import operations
from models.doctor import Doctor


class Availability(BaseModel):
    is_available: StrictBool
    expected_version: int = Field(strict=True, ge=0, lt=2**63)


def lookup(db: Session, doctor_id: int) -> Doctor:
    doctor = db.get(Doctor, doctor_id, with_for_update=True) if -2**63 <= doctor_id < 2**63 else None
    if doctor is None:
        raise HTTPException(404, 'Doctor not found')
    return doctor


def set_available(db: Session, claims: dict, doctor: Doctor, request: Availability) -> dict:
    operations.check_doctor(db, claims, doctor)
    target = request.is_available
    if doctor.is_available != target:
        if doctor.availability_version != request.expected_version:
            raise HTTPException(409, 'Doctor availability changed. Refresh before retrying.')
        changed = db.query(Doctor).filter(
            Doctor.id == doctor.id,
            Doctor.department_id == doctor.department_id,
            Doctor.availability_version == request.expected_version,
            Doctor.is_available != target,
        ).update({
            Doctor.is_available: target,
            Doctor.availability_version: Doctor.availability_version + 1,
        }, synchronize_session=False)
        db.refresh(doctor)
        if changed:
            operations.audit(db, claims, 'doctor.availability', f'doctor:{doctor.id}',
                             f'{not target} -> {target}, version {doctor.availability_version}')
        else:
            operations.check_doctor(db, claims, doctor)
            if doctor.is_available != target:
                raise HTTPException(409, 'Doctor availability changed. Refresh before retrying.')
    return {'id': doctor.id, 'is_available': doctor.is_available,
            'availability_version': doctor.availability_version}
