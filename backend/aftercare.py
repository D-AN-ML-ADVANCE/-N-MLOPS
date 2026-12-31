"""Immutable visit reminders and references to externally signed prescriptions."""
import os
from datetime import date, datetime, timedelta, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import Column, Date, DateTime, ForeignKey, Integer, String
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, relationship

import operations
from auth import claims_may_access, require_patient_or_role, require_patient_token, require_role
from database import Base, get_db
from models.department import Department
from models.patient import Patient
from models.room_twin import ClinicalStep
from schemas.patient import Department as Outpatient

router = APIRouter(prefix='/aftercare', tags=['aftercare'])
staff = Depends(require_role('staff'))
RxRef = Annotated[str, Field(pattern=r'^[A-Za-z0-9._-]{3,48}$')]


class Aftercare(Base):
    __tablename__ = 'aftercare'
    patient_id = Column(Integer, ForeignKey('patients.id', ondelete='CASCADE'), primary_key=True)
    token_number = Column(Integer, nullable=False)
    department = Column(String, nullable=False)
    rx_ref = Column(String(48))
    pharmacy_status = Column(String, index=True)
    follow_up_date = Column(Date)
    follow_up_department = Column(String)
    created_at = Column(DateTime, nullable=False)
    created_by = Column(String, nullable=False)
    dispensed_at = Column(DateTime)
    dispensed_by = Column(String)
    medicines = relationship('AftercareMedicine', order_by='AftercareMedicine.position',
                             lazy='selectin', cascade='all, delete-orphan', passive_deletes=True)


class AftercareMedicine(Base):
    __tablename__ = 'aftercare_medicines'
    patient_id = Column(Integer, ForeignKey('aftercare.patient_id', ondelete='CASCADE'), primary_key=True)
    position = Column(Integer, primary_key=True)
    name = Column(String(100), nullable=False)
    strength = Column(String(60), nullable=False)
    instructions = Column(String(300), nullable=False)
    quantity = Column(Integer, nullable=False)
    unit = Column(String(24), nullable=False)


class Medicine(BaseModel):
    model_config = ConfigDict(extra='forbid', str_strip_whitespace=True, str_min_length=1)
    name: str = Field(max_length=100)
    strength: str = Field(max_length=60)
    instructions: str = Field(max_length=300)
    quantity: int = Field(strict=True, ge=1, le=9999)
    unit: str = Field(max_length=24)


class Create(BaseModel):
    model_config = ConfigDict(extra='forbid')
    expected_department: str = Field(max_length=100)
    expected_token: int = Field(strict=True, gt=0, le=2147483647)
    rx_ref: RxRef | None = None
    medicines: list[Medicine] = Field(default_factory=list, max_length=20)
    follow_up_date: str | None = Field(default=None, pattern=r'^[0-9]{4}-[0-9]{2}-[0-9]{2}$')
    follow_up_department: Outpatient | None = None


class Dispense(BaseModel):
    model_config = ConfigDict(extra='forbid')
    rx_ref: RxRef


def has_plan(db, patient_id):
    return db.query(Aftercare.patient_id).filter_by(patient_id=patient_id).first() is not None


def _plan(row):
    plan = dict(patient_id=row.patient_id, token_number=row.token_number, department=row.department,
                rx_ref=row.rx_ref, pharmacy_status=row.pharmacy_status, follow_up_date=row.follow_up_date,
                follow_up_department=row.follow_up_department, created_at=row.created_at.isoformat() + 'Z')
    if row.medicines:
        plan['medicines'] = [Medicine.model_validate(item, from_attributes=True).model_dump()
                             for item in row.medicines]
    return plan


def _retained():
    # Mirror main's purge window even between cleanup runs.
    try:
        days = int(os.getenv('PATIENT_RETENTION_DAYS', '90'))
    except ValueError:
        days = 90
    if days <= 0:
        return True
    if days > 36500:
        days = 90
    return Patient.created_at >= datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(days=days)


def _check_id(patient_id):
    if not 0 < patient_id <= 2147483647:
        raise HTTPException(404, 'Visit not found.')


@router.post('/visits/{patient_id}')
def create(patient_id: int, body: Create, claims: dict = staff, db: Session = Depends(get_db)):
    operations.require_cap(db, claims, 'doctor')
    from rooms_api import HOSPITAL_TIMEZONE, _today_start_utc
    _check_id(patient_id)
    if operations.enabled():
        operations.require_department(db, claims, body.expected_department)
    start = _today_start_utc()
    today = start.replace(tzinfo=timezone.utc).astimezone(HOSPITAL_TIMEZONE).date()
    if body.medicines and not body.rx_ref:
        raise HTTPException(422, 'Medicines require a signed prescription reference.')
    if (body.follow_up_date is None) != (body.follow_up_department is None):
        raise HTTPException(422, 'Provide both follow-up fields.')
    follow_up = None
    if body.follow_up_date:
        try:
            follow_up = date.fromisoformat(body.follow_up_date)
        except ValueError:
            raise HTTPException(422, 'Invalid follow-up date.')
        if not 1 <= (follow_up - today).days <= 90:
            raise HTTPException(422, 'Follow-up must be 1 to 90 days ahead.')
    elif not body.rx_ref:
        raise HTTPException(422, 'A prescription reference or follow-up is required.')

    # A conditional write locks the parent even on SQLite, which ignores FOR UPDATE.
    changed = db.query(Patient).filter(
        Patient.id == patient_id, Patient.status == 'consulting', Patient.created_at >= start,
        Patient.created_at < start + timedelta(days=1), Patient.department == body.expected_department,
        Patient.token_number == body.expected_token,
    ).update({Patient.status: Patient.status}, synchronize_session=False)
    if not changed or has_plan(db, patient_id) or db.query(ClinicalStep.id).filter_by(
            patient_id=patient_id, status='pending').first():
        raise HTTPException(409, 'Consultation changed, already planned or unfinished.')
    target = body.follow_up_department.value if follow_up else None
    if target and not db.query(Department).filter_by(code=target, is_active=True).with_for_update().first():
        raise HTTPException(409, 'Department unavailable.')
    row = Aftercare(patient_id=patient_id, department=body.expected_department,
                    token_number=body.expected_token, rx_ref=body.rx_ref,
                    medicines=[AftercareMedicine(position=i, **item.model_dump())
                               for i, item in enumerate(body.medicines)],
                    pharmacy_status='pending' if body.rx_ref else None,
                    follow_up_date=follow_up, follow_up_department=target,
                    created_at=datetime.now(timezone.utc).replace(tzinfo=None), created_by=str(claims['sub']))
    result = _plan(row)
    db.add(row)
    if operations.enabled():
        operations.audit(db, claims, 'aftercare.create', str(patient_id))
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, 'Plan already exists or visit changed.')
    return result


@router.get('/visits/{patient_id}')
def visit(patient_id: int, claims: dict = Depends(require_patient_or_role('staff')), db: Session = Depends(get_db)):
    _check_id(patient_id)
    staff_read = claims.get('kind') != 'patient' and operations.enabled()
    if staff_read:
        operations.require_cap(db, claims, 'doctor')
    pair = db.query(Patient, Aftercare).outerjoin(Aftercare).filter(Patient.id == patient_id, _retained()).first()
    if not pair:
        raise HTTPException(404, 'Visit not found.')
    if not claims_may_access(claims, pair[0]):
        raise HTTPException(403, 'This record belongs to a different patient.')
    if staff_read:
        operations.require_department(db, claims, pair[1].department if pair[1] else pair[0].department)
    return _plan(pair[1]) if pair[1] else None


def _completed(db):
    return db.query(Aftercare, Patient.name, Patient.age).join(
        Patient, Patient.id == Aftercare.patient_id).filter(Patient.status == 'completed', _retained())


@router.get('/mine')
def mine(claims: dict = Depends(require_patient_token), db: Session = Depends(get_db)):
    rows = _completed(db).filter(Patient.phone == claims['phone']).order_by(
        Aftercare.created_at.desc(), Aftercare.patient_id.desc())
    return [dict(_plan(row), name=name, age=age) for row, name, age in rows]


@router.get('/pharmacy')
def pharmacy(claims: dict = staff, db: Session = Depends(get_db)):
    operations.require_cap(db, claims, 'pharmacy')
    rows = _completed(db).filter(Aftercare.pharmacy_status == 'pending').order_by(
        Aftercare.created_at, Aftercare.patient_id)
    if operations.enabled():
        rows = rows.filter(Aftercare.department == operations.department_code(db, claims))
    return [dict(_plan(row), name=name, age=age) for row, name, age in rows]


@router.post('/visits/{patient_id}/dispense')
def dispense(patient_id: int, body: Dispense, claims: dict = staff, db: Session = Depends(get_db)):
    operations.require_cap(db, claims, 'pharmacy')
    _check_id(patient_id)
    plans = db.query(Aftercare).filter_by(patient_id=patient_id)
    if operations.enabled():
        department = plans.with_entities(Aftercare.department).scalar()
        if department is None:
            raise HTTPException(409, 'No matching prescription ready to dispense.')
        operations.require_department(db, claims, department)
        plans = plans.filter(Aftercare.department == department)
    completed = db.query(Patient.id).filter(Patient.id == patient_id, Patient.status == 'completed', _retained())
    changed = plans.filter(
        Aftercare.pharmacy_status == 'pending',
        Aftercare.rx_ref == body.rx_ref, completed.exists(),
    ).update({Aftercare.pharmacy_status: 'dispensed', Aftercare.dispensed_by: str(claims['sub']),
               Aftercare.dispensed_at: datetime.now(timezone.utc).replace(tzinfo=None)}, synchronize_session=False)
    if not changed:
        raise HTTPException(409, 'No matching prescription ready to dispense.')
    if operations.enabled():
        operations.audit(db, claims, 'aftercare.dispense', str(patient_id))
    result = _plan(db.get(Aftercare, patient_id))
    db.commit()
    return result
