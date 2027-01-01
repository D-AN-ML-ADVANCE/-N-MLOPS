"""Operations HTTP endpoints. Writes delegate to staff_commands."""
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy import String, func, or_
from sqlalchemy.orm import Session

import staff_commands
from auth import require_role
from database import get_db
from models import Department, Doctor, Room, User
from operations import (
    OperationAudit, StaffProfile, _caps, _user, deny, department_code, enabled, manager_scope, mode,
)
from staff_commands import ShiftException, Staffing, _staff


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


@router.get('/accounts/{user_id}/permissions')
def account_permissions(user_id: int, claims: dict = admin, db: Session = Depends(get_db)):
    _user(db, claims)
    if not 0 < user_id <= 2147483647:
        deny()
    user = db.query(User).filter_by(id=user_id, role='staff', is_active=True).first()
    if not user:
        deny()
    linked = db.query(StaffProfile.doctor_id).filter(
        StaffProfile.user_id != user_id, StaffProfile.doctor_id.isnot(None))
    doctors = db.query(Doctor).filter(~Doctor.id.in_(linked)).order_by(Doctor.id)
    departments = db.query(Department).filter(Department.is_active.is_(True)).order_by(Department.id)
    return dict(enforced=enabled(), staff=_staff(user, db.get(StaffProfile, user_id)),
                doctors=[dict(id=d.id, name=d.name, department_id=d.department_id) for d in doctors],
                departments=[dict(id=d.id, name=d.name, code=d.code) for d in departments])


@router.put('/accounts/{user_id}/permissions')
def save_account_permissions(user_id: int, body: Staffing, claims: dict = admin, db: Session = Depends(get_db)):
    _user(db, claims)
    return staff_commands.assign_staff(user_id, body, claims=claims, db=db)


@router.put('/staff/{user_id}')
def assign_staff(user_id: int, body: Staffing, claims: dict = manager, db: Session = Depends(get_db)):
    return staff_commands.assign_staff(user_id, body, claims=claims, db=db)


@router.post('/exception', status_code=201)
def exception(body: ShiftException, claims: dict = admin, db: Session = Depends(get_db)):
    return staff_commands.exception(body, claims=claims, db=db)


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
