"""Opt-in operational policy. Never infer clinical privileges from a 3D badge."""
import os
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import BaseModel, ConfigDict, Field, SecretStr
from sqlalchemy import Column, DateTime, ForeignKey, Integer, String, func, or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from auth import require_role
from database import Base, get_db
from models import User, Department, Doctor, Room, RoomShift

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


def no_cache(response: Response):
    response.headers['Cache-Control'] = 'private, no-store'


router = APIRouter(prefix='/operations', dependencies=[Depends(no_cache)])
portal = Depends(require_role('hospital', 'staff', 'admin'))
manager = Depends(require_role('hospital'))
admin = Depends(require_role('admin'))


@router.get('/me')
def me(claims: dict = portal, db: Session = Depends(get_db)):
    user = _user(db, claims)
    row = db.get(StaffProfile, user.id) if enabled() and user.role == 'staff' else None
    dept = db.get(Department, user.department_id) if user.department_id else None
    return dict(enabled=enabled(), preparing=mode() == 'prepare', role=user.role, user_id=user.id, department_id=user.department_id,
                department_code=dept.code.strip().lower() if dept and dept.is_active else None,
                doctor_id=row.doctor_id if row else None, capabilities=sorted(_caps(row)))


def _staff(user, profile):
    return dict(id=user.id, name=user.name, department_id=user.department_id,
                doctor_id=profile.doctor_id if profile else None, capabilities=sorted(_caps(profile)),
                revision=profile.revision if profile else 0)


def _v2():
    if not enabled():
        raise HTTPException(404, 'Operations v2 disabled')


@router.get('/directory')
def directory(claims: dict = Depends(require_role('hospital', 'admin')), db: Session = Depends(get_db)):
    if mode() == 'legacy':
        deny()
    scope = manager_scope(db, claims) if claims['role'] == 'hospital' else None
    staff = db.query(User, StaffProfile).outerjoin(StaffProfile, StaffProfile.user_id == User.id).filter(
        User.role == 'staff', User.is_active.is_(True))
    doctors = db.query(Doctor)
    departments = db.query(Department).filter(Department.is_active.is_(True))
    if scope is not None:
        staff = staff.filter(User.department_id == scope)
        doctors = doctors.filter(Doctor.department_id == scope)
        departments = departments.filter(Department.id == scope)
    return dict(staff=[_staff(u, p) for u, p in staff.order_by(User.id)],
                doctors=[dict(id=d.id, name=d.name, department_id=d.department_id) for d in doctors.order_by(Doctor.id)],
                departments=[dict(id=d.id, name=d.name, code=d.code) for d in departments.order_by(Department.id)])


class Staffing(BaseModel):
    model_config = ConfigDict(extra='forbid')
    revision: int = Field(ge=0, le=2147483646)
    department_id: int = Field(gt=0, le=2147483647)
    doctor_id: int | None = Field(default=None, gt=0, le=2147483647)
    capabilities: list[str] = Field(max_length=len(CAPS))


@router.put('/staff/{user_id}')
def assign_staff(user_id: int, body: Staffing, claims: dict = manager, db: Session = Depends(get_db)):
    if mode() == 'legacy':
        deny()
    caps = set(body.capabilities)
    if not caps <= CAPS or ('doctor' in caps) != bool(body.doctor_id):
        raise HTTPException(422, 'Use approved capabilities and link a doctor exactly for doctor access.')
    scope = manager_scope(db, claims)
    if not 0 < user_id <= 2147483647:
        deny()
    user = db.query(User).filter_by(id=user_id, role='staff', is_active=True).with_for_update().first()
    if not user or (scope is not None and (scope != user.department_id or scope != body.department_id)):
        deny()
    dept = db.get(Department, body.department_id)
    if not dept or not dept.is_active:
        raise HTTPException(409, 'Choose an active department.')
    if body.doctor_id:
        doc = db.query(Doctor).filter_by(id=body.doctor_id).with_for_update().first()
        if not doc or doc.department_id != dept.id:
            raise HTTPException(409, 'Doctor must belong to the selected department.')
    old = db.get(StaffProfile, user_id)
    if body.revision != (old.revision if old else 0):
        raise HTTPException(409, 'Staff profile changed. Refresh and retry.')
    if user.department_id != dept.id or 'shift' not in caps:
        booked = db.query(RoomShift.id).filter(RoomShift.close_at > now(), RoomShift.status == 'open',
            or_(RoomShift.assigned_user_id == user_id, RoomShift.pending_user_id == user_id)).first()
        if booked:
            raise HTTPException(409, 'Hand over current and scheduled shifts first.')
    data = dict(doctor_id=body.doctor_id, capabilities=','.join(sorted(caps)), revision=body.revision+1)
    before = f'{user.department_id}/{old.doctor_id if old else None}/{old.capabilities if old else ""}'
    try:
        if old:
            changed = db.query(StaffProfile).filter_by(user_id=user_id, revision=body.revision).update(
                data, synchronize_session=False)
            if not changed:
                raise HTTPException(409, 'Concurrent update. Refresh and retry.')
        else:
            db.add(StaffProfile(user_id=user_id, **data))
        user.department_id = dept.id
        audit(db, claims, 'staff.assign', user.id, f'{before} -> {dept.id}/{body.doctor_id}/{data["capabilities"]}')
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, 'Doctor already linked or assignment changed.') from None
    db.expire_all()
    return _staff(user, db.get(StaffProfile, user_id))


class ShiftException(BaseModel):
    model_config = ConfigDict(extra='forbid')
    admin_pin: SecretStr
    reason: str = Field(min_length=10, max_length=250)
    room_id: int = Field(gt=0, le=2147483647)
    assigned_user_id: int = Field(gt=0, le=2147483647)
    open_at: datetime
    close_at: datetime


@router.post('/exception', status_code=201)
def exception(body: ShiftException, claims: dict = admin, db: Session = Depends(get_db)):
    # No bearer grant to replay: reauthentication and the single write are one request.
    from accounts import Mutation, verify_admin
    from rooms_api import ShiftCreate, create_shift
    _v2()
    if len(body.reason.strip()) < 10 or not body.reason.isprintable():
        raise HTTPException(422, 'Provide a printable reason.')
    if not body.open_at.tzinfo or not body.close_at.tzinfo:
        raise HTTPException(422, 'Include time zone.')
    start = body.open_at.astimezone(timezone.utc).replace(tzinfo=None)
    if not (now()-timedelta(minutes=5) <= start <= now()+timedelta(days=1)
            and timedelta() < body.close_at-body.open_at <= timedelta(hours=12)
            and body.close_at > datetime.now(timezone.utc)):
        raise HTTPException(422, 'Emergency shifts must start within 24 hours and last at most 12 hours.')
    verify_admin(db, claims, Mutation(admin_pin=body.admin_pin))
    user = db.get(User, body.assigned_user_id)
    if not user or body.room_id not in shift_rooms(db, user.id):
        deny()
    payload = ShiftCreate(room_id=body.room_id, assigned_user_id=user.id, staff_name=user.name,
                          open_at=body.open_at, close_at=body.close_at)
    return create_shift(payload, db=db, claims={**claims, 'exception': True, 'reason': body.reason.strip()})


@router.get('/audit')
def audit_feed(claims: dict = Depends(require_role('admin','hospital')), db: Session = Depends(get_db),
               before: int | None = Query(None, gt=0, le=2147483647),
               actor: int | None = Query(None, gt=0, le=2147483647),
               search: str = Query('', max_length=100),
               since: datetime | None = None, until: datetime | None = None):
    _v2()
    query = db.query(OperationAudit)
    if claims['role'] == 'hospital':
        query = query.filter(OperationAudit.action == 'exception.shift.create')
        if manager_scope(db, claims) is not None:
            code = department_code(db, claims)
            query = query.filter(OperationAudit.target.in_(db.query(Room.id.cast(String)).filter(
                func.lower(func.trim(Room.department_code)) == code)))
    if before is not None:
        query = query.filter(OperationAudit.id < before)
    if actor is not None:
        query = query.filter(OperationAudit.actor_id == actor)
    if search.strip():
        query = query.filter(or_(*(field.icontains(search.strip(), autoescape=True) for field in
                                  (OperationAudit.action, OperationAudit.target, OperationAudit.reason))))
    if any(d is not None and d.tzinfo is None for d in (since, until)) or (since and until and since >= until):
        raise HTTPException(422, 'Expected an ordered time range with UTC offsets.')
    if since:
        query = query.filter(OperationAudit.created_at >= since.astimezone(timezone.utc).replace(tzinfo=None))
    if until:
        query = query.filter(OperationAudit.created_at < until.astimezone(timezone.utc).replace(tzinfo=None))
    return query.order_by(OperationAudit.id.desc()).limit(100).all()
