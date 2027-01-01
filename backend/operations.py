"""Opt-in operational policy. Never infer clinical privileges from a 3D badge."""
import os
from datetime import datetime, timezone

from fastapi import HTTPException
from sqlalchemy import Column, DateTime, ForeignKey, Integer, String, func

from database import Base
from models import User, Department, Room, RoomShift

CAPS = frozenset(('doctor', 'clinical', 'queue', 'intake', 'dispatch', 'shift', 'priority', 'pharmacy'))


def mode():
    value = os.getenv('QL_OPERATIONS_V2', '').strip().lower()
    if value in ('1','on','true','yes'):
        return 'enforce'
    if value in ('0','off','false','no',''):
        return 'legacy'
    if value == 'prepare':
        return value
    raise RuntimeError('Invalid QL_OPERATIONS_V2; use 0, prepare or 1')


def enabled():
    return mode() == 'enforce'


def now():
    return datetime.now(timezone.utc).replace(tzinfo=None)


class StaffProfile(Base):
    __tablename__ = 'staff_profiles'
    user_id = Column(Integer, ForeignKey('users.id'), primary_key=True, autoincrement=False)
    doctor_id = Column(Integer, ForeignKey('doctors.id'), unique=True)
    capabilities = Column(String(160), nullable=False, default='')
    revision = Column(Integer, nullable=False, default=1)


class OperationAudit(Base):
    __tablename__ = 'operation_audit'
    id = Column(Integer, primary_key=True)
    actor_id = Column(Integer, nullable=False, index=True)
    action = Column(String(100), nullable=False)
    target = Column(String(250), nullable=False)
    reason = Column(String(500), nullable=False, default='')
    created_at = Column(DateTime, nullable=False, default=now)


def audit(db, claims, action, target, reason=''):
    db.add(OperationAudit(actor_id=int(claims['sub']), action=action, target=str(target), reason=reason))


def deny():
    raise HTTPException(403, 'Not authorised for this operation or department.')


def _user(db, claims):
    row = db.get(User, int(claims['sub']))
    if not row or not row.is_active or row.role != claims['role']:
        deny()
    return row


def _caps(profile):
    return set(profile.capabilities.split(',')) & CAPS if profile else set()


def capabilities(db, user_id):
    return _caps(db.get(StaffProfile, int(user_id)))


def manager_scope(db, claims):
    if mode() == 'legacy' or claims['role'] == 'admin':
        return None
    if claims['role'] != 'hospital':
        deny()
    return _user(db, claims).department_id


def department_code(db, claims):
    user = _user(db, claims)
    dept = db.get(Department, user.department_id) if user.department_id else None
    if not dept or not dept.is_active:
        deny()
    return dept.code.strip().lower()


def require_department(db, claims, code):
    if not enabled():
        return
    if claims.get('exception') is True and claims['role'] == 'admin':
        return
    if claims['role'] == 'hospital' and manager_scope(db, claims) is None:
        return
    if not code or department_code(db, claims) != code.strip().lower():
        deny()


def require_any(db, claims, *actions):
    if not enabled():
        return
    if claims['role'] != 'staff' or not capabilities(db, claims['sub']).intersection(actions):
        deny()
    department_code(db, claims)


def require_cap(db, claims, action, room_id=None, department_id=None):
    if not enabled():
        return
    require_any(db, claims, action)
    if department_id is not None and _user(db, claims).department_id != department_id:
        deny()
    if room_id is not None:
        room = db.get(Room, room_id)
        if not room or not room.is_active:
            deny()
        require_department(db, claims, room.department_code)


def visit_scope(db, claims, patient, *actions):
    if not enabled() or claims.get('kind') == 'patient':
        return
    require_any(db, claims, *(actions or ('intake', 'dispatch', 'queue', 'doctor', 'priority')))
    require_department(db, claims, patient.department)


def require_unassigned(db, patient_id):
    # A department action must not bypass the room workflow's shift checks.
    if enabled():
        from models import Assignment
        if db.query(Assignment.id).filter_by(patient_id=patient_id, status='active').first():
            raise HTTPException(409, 'Use the assigned room console for this visit.')


def require_room_duty(db, claims, room_id):
    if not enabled():
        return
    require_cap(db, claims, 'shift', room_id=room_id)
    uid, current = int(claims['sub']), now()
    duty = db.query(RoomShift.id).filter(
        RoomShift.room_id == room_id, RoomShift.status == 'open', RoomShift.assigned_user_id == uid,
        RoomShift.checked_in_by == uid, RoomShift.checked_in_at.isnot(None),
        RoomShift.open_at <= current, RoomShift.close_at > current).first()
    if not duty:
        deny()


def valid_duty_ids(db, shifts):
    checked = [s for s in shifts if s is not None and s.checked_in_at is not None]
    if not enabled():
        return {s.id for s in checked}
    ids = [s.id for s in checked if s.assigned_user_id and s.checked_in_by == s.assigned_user_id]
    if not ids:
        return set()
    # One query for the entire snapshot, including revocations since check-in.
    rows = (db.query(RoomShift.id, StaffProfile.capabilities)
            .join(Room, Room.id == RoomShift.room_id)
            .join(User, User.id == RoomShift.assigned_user_id)
            .join(StaffProfile, StaffProfile.user_id == User.id)
            .join(Department, Department.id == User.department_id)
            .filter(RoomShift.id.in_(ids), RoomShift.checked_in_by == User.id,
                    RoomShift.checked_in_at.isnot(None), Room.is_active.is_(True),
                    User.role == 'staff', User.is_active.is_(True), Department.is_active.is_(True),
                    func.lower(func.trim(Room.department_code)) == func.lower(func.trim(Department.code))))
    return {sid for sid, caps in rows if 'shift' in caps.split(',')}


def shift_rooms(db, user_id):
    user = db.get(User, int(user_id))
    if not user or not user.is_active or user.role != 'staff' or 'shift' not in capabilities(db, user.id):
        return set()
    dept = db.get(Department, user.department_id) if user.department_id else None
    if not dept or not dept.is_active:
        return set()
    return {r.id for r in db.query(Room.id).filter(Room.is_active.is_(True),
            func.lower(func.trim(Room.department_code)) == dept.code.strip().lower())}


def manage(db, claims, action, target, department_id=None):
    if not enabled():
        return
    if claims['role'] == 'admin':
        if claims.get('exception') is not True or action != 'shift.create':
            deny()
        audit(db, claims, 'exception.' + action, target, claims['reason'])
        return
    scope = manager_scope(db, claims)
    if scope is not None and department_id != scope:
        deny()
    audit(db, claims, action, target)


def check_doctor(db, claims, doctor):
    if not enabled():
        return
    if claims['role'] == 'hospital':
        scope = manager_scope(db, claims)
        if scope is not None and scope != doctor.department_id:
            deny()
        return
    require_cap(db, claims, 'doctor', department_id=doctor.department_id)
    if db.get(StaffProfile, int(claims['sub'])).doctor_id != doctor.id:
        deny()
