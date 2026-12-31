"""One reserved 30-minute follow-up per completed visit. Times are hospital-local."""
import os
import re
from datetime import date, datetime, timedelta, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import Column, Date, DateTime, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from aftercare import Aftercare, _check_id, _retained, staff
import operations
from auth import require_patient_token
from database import Base, get_db
from models import Department, OPDSchedule, Patient
from rooms_api import HOSPITAL_TIMEZONE

router = APIRouter(prefix='/aftercare', tags=['appointments'])
owner = Depends(require_patient_token)
Clock = Annotated[str, Field(pattern=r'^(?:[01][0-9]|2[0-3]):[0-5][0-9]$')]


class Appointment(Base):
    __tablename__ = 'follow_up_appointments'
    __table_args__ = (UniqueConstraint('day', 'department', 'slot'),)
    patient_id = Column(Integer, ForeignKey('aftercare.patient_id', ondelete='CASCADE'), primary_key=True)
    day = Column(Date, nullable=False)
    department = Column(String, nullable=False)
    slot = Column(String(5), nullable=False)
    checked_at = Column(DateTime)
    checked_by = Column(String)


class CheckIn(BaseModel):
    model_config = ConfigDict(extra='forbid')
    time: Clock


class Reservation(BaseModel):
    model_config = ConfigDict(extra='forbid')
    expected: Clock | None
    time: Clock | None


def now():
    return datetime.now(HOSPITAL_TIMEZONE)


def _minutes(value):
    match = re.fullmatch(r'([0-9]{1,2})(?::([0-5][0-9]))? *(AM|PM)?', value.strip().upper())
    if not match:
        return None
    hour, minute, suffix = match.groups()
    hour = int(hour)
    if suffix:
        if not 1 <= hour <= 12:
            return None
        hour = hour % 12 + (12 if suffix == 'PM' else 0)
    if hour > 23:
        return None
    return hour * 60 + int(minute or 0)


def hours(timing):
    # An unrecognised free-text schedule is not permission to book.
    parts = re.split(r'[-–—]|\bto\b', timing or '', flags=re.I)
    if len(parts) != 2:
        return []
    start, end = map(_minutes, parts)
    if start is None or end is None:
        return []
    return [f'{m // 60:02}:{m % 60:02}' for m in range(start, end - 29, 30)]


def protect_bookings(db, dept, timing=None):
    # Serialize changes to hours/activation with new reservations, including SQLite.
    db.query(Department).filter_by(id=dept.id).update({Department.code: Department.code}, synchronize_session=False)
    booked = db.query(Appointment).filter(Appointment.department == dept.code, Appointment.day >= now().date(),
                                          Appointment.checked_at.is_(None))
    if booked.filter(~Appointment.slot.in_(hours(timing))).first():
        raise HTTPException(409, 'Existing follow-up appointments conflict with this change.')


def _visit(db, pid, phone, lock=False):
    _check_id(pid)
    query = db.query(Patient).filter(Patient.id == pid, Patient.status == 'completed', _retained())
    if phone is not None:
        query = query.filter(Patient.phone == phone)
    if lock:
        query.update({Patient.status: Patient.status}, synchronize_session=False)
    patient = query.first()
    plan = db.get(Aftercare, pid) if patient else None
    if not plan or not plan.follow_up_date or not plan.follow_up_department:
        raise HTTPException(404, 'Follow-up not found.')
    return patient, plan


def _status(row, instant):
    if row.checked_at:
        return 'checked_in'
    if row.day < instant.date():
        return 'missed'
    start = datetime.combine(row.day, datetime.strptime(row.slot, '%H:%M').time(), HOSPITAL_TIMEZONE)
    if instant < start:
        return 'booked'
    return 'due' if instant < start + timedelta(minutes=30) else 'late'


def _options(db, patient, plan):
    when, code = plan.follow_up_date, plan.follow_up_department
    current = db.get(Appointment, patient.id)
    instant = now()
    status = _status(current, instant) if current else ('expired' if when < instant.date() else 'unavailable')
    slots = []
    try:
        retention = int(os.getenv('PATIENT_RETENTION_DAYS', '90'))
    except ValueError:
        retention = 90
    if retention > 36500:
        retention = 90
    # Never promise a slot on a date the visit could be purged.
    cutoff = (patient.created_at.replace(tzinfo=timezone.utc).astimezone(HOSPITAL_TIMEZONE).date()
              + timedelta(days=retention)) if retention > 0 else None
    if status in ('booked', 'unavailable') and (not cutoff or when < cutoff):
        schedule = db.query(OPDSchedule).join(Department).filter(
            Department.code == code, Department.is_active.is_(True), OPDSchedule.is_active.is_(True)
        ).order_by(OPDSchedule.id).first()
        timetable = hours(schedule.timing if schedule else '')
        if timetable:
            occupied = {row.slot for row in db.query(Appointment.slot).filter_by(department=code, day=when)}
            slots = [slot for slot in timetable if slot not in occupied
                     and (when > instant.date() or slot > instant.strftime('%H:%M'))]
            if not current:
                status = 'available' if slots else 'full'
    return dict(date=when, department=code, slots=slots, booked=current.slot if current else None,
                checked_in=status == 'checked_in', status=status, mutable=status in ('booked', 'available'))


@router.get('/visits/{patient_id}/slots')
def available(patient_id: int, claims: dict = owner, db: Session = Depends(get_db)):
    return _options(db, *_visit(db, patient_id, claims['phone']))


@router.post('/visits/{patient_id}/slots')
def reserve(patient_id: int, body: Reservation, claims: dict = owner, db: Session = Depends(get_db)):
    patient, plan = _visit(db, patient_id, claims['phone'], lock=True)
    db.query(Department).filter_by(code=plan.follow_up_department).with_for_update().first()
    state = _options(db, patient, plan)
    if (not state['mutable'] or state['booked'] != body.expected or body.expected == body.time
            or (body.time and body.time not in state['slots'])):
        raise HTTPException(409, 'Appointment changed or unavailable.')
    if not body.expected:
        db.add(Appointment(patient_id=patient_id, day=state['date'], department=state['department'], slot=body.time))
    elif body.time:
        db.get(Appointment, patient_id).slot = body.time
    else:
        db.delete(db.get(Appointment, patient_id))
    try:
        db.flush()
        result = _options(db, patient, plan)
        db.commit()
        return result
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, 'Slot no longer available.')


@router.get('/appointments')
def appointments(day: date, claims: dict = staff, db: Session = Depends(get_db)):
    operations.require_cap(db, claims, 'intake')
    rows = db.query(Appointment, Patient).join(Patient, Patient.id == Appointment.patient_id).filter(
        Appointment.day == day, Patient.status == 'completed', _retained()).order_by(Appointment.slot, Appointment.department)
    if operations.enabled():
        rows = rows.filter(Appointment.department == operations.department_code(db, claims))
    instant = now()
    return [dict(patient_id=p.id, name=p.name, age=p.age, date=a.day, department=a.department, status=_status(a, instant),
                 time=a.slot, checked_in=bool(a.checked_at)) for a, p in rows]


@router.post('/visits/{patient_id}/check-in')
def check_in(patient_id: int, body: CheckIn, claims: dict = staff, db: Session = Depends(get_db)):
    operations.require_cap(db, claims, 'intake')
    _visit(db, patient_id, None, lock=True)
    row = db.get(Appointment, patient_id)
    if row and operations.enabled():
        operations.require_department(db, claims, row.department)
    if not row or row.day != now().date() or row.slot != body.time or row.checked_at:
        raise HTTPException(409, 'Appointment not due, changed or already checked in.')
    if operations.enabled():
        operations.audit(db, claims, 'appointment.check_in', str(patient_id))
    row.checked_by = str(claims['sub'])
    row.checked_at = datetime.now(timezone.utc).replace(tzinfo=None)
    db.commit()
    return {'checked_in': True}
