"""Admin-issued portal identities; map grants do not authorize clinical APIs."""
import logging
import os
import secrets
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field, SecretStr
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from auth import (require_role, hash_pin, verify_pin, check_login_rate_limit,
                  record_login_failure, reset_login_attempts)
from database import get_db
from models.user import User, PortalAccess
from permissions import JOBS, Duty, StaffProfile, now
from models.room_twin import RoomShift

router = APIRouter(prefix='/auth')
admin = Depends(require_role('admin'))
employee = Depends(require_role('staff', 'hospital', 'admin'))
logger = logging.getLogger(__name__)
# P rooms on level 1; B and C are virtual annexes. Exclude public amenities.
PUBLIC = {'P004', 'P005', 'P203', 'P204', 'P303', 'P404', 'P405', 'P604', 'B08', 'C08'}
CODES = ({f'P{i}0{j}' for i in range(8) for j in range(1, 7)} |
         {f'{floor}{n:02}' for floor in 'BC' for n in range(1, 37)
          if n <= 8 or (n-1) % 8 >= 4}) - PUBLIC


def private(data):
    return JSONResponse(data, headers={'Cache-Control': 'private, no-store'})


class Mutation(BaseModel):
    model_config = ConfigDict(extra='forbid')
    admin_pin: SecretStr
    rooms: list[str] = Field(default_factory=list, max_length=len(CODES))


class Create(Mutation):
    role: Literal['staff', 'hospital', 'admin']
    job: str | None = None
    confirm_admin: bool = Field(default=False, strict=True)
    name: str = Field(min_length=1, max_length=80)


class Action(Mutation):
    action: Literal['rooms', 'disable', 'reset', 'profession']
    job: str | None = None


def verify_admin(db, claims, payload):
    actor = db.get(User, int(claims['sub']))
    if not actor or actor.role != 'admin' or not actor.is_active:
        raise HTTPException(403, 'Access denied')
    check_login_rate_limit(actor.employee_code)
    pin = payload.admin_pin.get_secret_value()
    if not (4 <= len(pin) <= 8 and pin.isascii() and pin.isdigit() and verify_pin(pin, actor.pin_hash)):
        record_login_failure(actor.employee_code)
        raise HTTPException(403, 'Confirm your PIN')
    reset_login_attempts(actor.employee_code)
    if not set(payload.rooms) <= CODES:
        raise HTTPException(422, 'Invalid room')
    return actor.id


def is_owner(user):
    return user.role == "admin" and user.employee_code == os.getenv("ADMIN_CODE", "ADM-001").strip().upper()


def rooms_for(grant):
    return sorted(set(grant.rooms.split(',')) & CODES) if grant else []


@router.get('/map-access')
def map_access(claims: dict = employee, db: Session = Depends(get_db)):
    grant = db.get(PortalAccess, int(claims['sub']))
    return private({'role': claims['role'], 'rooms': rooms_for(grant)})


@router.get('/accounts')
def accounts(claims: dict = admin, db: Session = Depends(get_db)):
    rows = db.query(User, PortalAccess).outerjoin(PortalAccess, PortalAccess.user_id == User.id).order_by(User.id.desc())
    owner = is_owner(db.get(User, int(claims["sub"])))
    profiles = {item.employee:item.job for item in db.query(StaffProfile)}
    return private({'owner':owner, 'jobs':JOBS, 'accounts': [dict(job=profiles.get(u.id), protected=is_owner(u), id=u.id, employee_code=u.employee_code, name=u.name,
        role=u.role, is_active=u.is_active, rooms=rooms_for(g)) for u, g in rows], 'room_codes': sorted(CODES)})


def issue_pin():
    return f'{secrets.randbelow(100000000):08d}'


def save(db, actor, target, action):
    from permissions import log
    log(db, actor, "account." + action, target)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, 'Concurrent update; refresh and retry') from None
    logger.info('portal account action=%s actor=%s target=%s', action, actor, target)


@router.post('/accounts')
def create(payload: Create, claims: dict = admin, db: Session = Depends(get_db)):
    actor = verify_admin(db, claims, payload)
    if payload.role == "admin":
        if not is_owner(db.get(User, actor)):
            raise HTTPException(403, "Only the primary administrator can issue administrator accounts.")
        if not payload.confirm_admin or payload.rooms:
            raise HTTPException(422, "Explicit confirmation required. No map grants.")
    if payload.job is not None and (payload.role != "staff" or payload.job not in JOBS):
        raise HTTPException(422, "Invalid profession.")
    name = ' '.join(payload.name.split())
    if not name or not name.isprintable():
        raise HTTPException(422, 'Invalid name')
    pin = issue_pin()
    code = {'staff':'EMP-', 'hospital':'HOSP-', 'admin':'ADM-'}[payload.role] + secrets.token_hex(5).upper()
    user = User(name=name, employee_code=code, role=payload.role, pin_hash=hash_pin(pin), is_active=True)
    db.add(user)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, 'Retry creation') from None
    db.add(PortalAccess(user_id=user.id, rooms=','.join(sorted(set(payload.rooms)))))
    if payload.job:
        db.add(StaffProfile(employee=user.id, job=payload.job))
    save(db, actor, user.id, 'create.' + payload.role)
    return private({'employee_code': code, 'pin': pin})


@router.post('/accounts/{user_id}/action')
def change(user_id: int, payload: Action, claims: dict = admin, db: Session = Depends(get_db)):
    actor = verify_admin(db, claims, payload)
    user = db.query(User).filter_by(id=user_id).with_for_update().first()
    if not user or not user.is_active or user.id == actor or is_owner(user):
        raise HTTPException(403, 'Access denied')
    if user.role == "admin" and (not is_owner(db.get(User, actor)) or payload.action == "rooms" or payload.rooms):
        raise HTTPException(403, 'Access denied')
    grant = db.get(PortalAccess, user.id)
    if not grant:
        grant = PortalAccess(user_id=user.id, revision=0)
        db.add(grant)
    result = {'employee_code': user.employee_code}
    audit = payload.action
    if payload.action == "profession":
        if user.role != "staff" or payload.job not in JOBS or payload.rooms:
            raise HTTPException(422, "Chỉ chọn chức danh hợp lệ cho nhân viên.")
        if db.query(Duty.id).join(RoomShift, RoomShift.id==Duty.shift).filter(
            Duty.employee==user.id, Duty.ended.is_(None), RoomShift.status=="open", RoomShift.close_at>now()
        ).first():
            raise HTTPException(409, "Cần bàn giao hoặc thu hồi các ca hiện tại và sắp tới trước khi đổi chức danh.")
        profile = db.get(StaffProfile,user.id)
        if profile and profile.job == payload.job:
            raise HTTPException(409,"Nhân viên đã có chức danh này.")
        audit = f"profession.{profile.job if profile else 'unset'}.{payload.job}"
        db.merge(StaffProfile(employee=user.id, job=payload.job))
        grant.revision += 1
    elif payload.action == 'rooms':
        grant.rooms = ','.join(sorted(set(payload.rooms)))
    elif payload.action == 'reset':
        result['pin'] = issue_pin()
        user.pin_hash = hash_pin(result['pin'])
        grant.revision += 1
    else:
        user.is_active = False
        from rooms_api import _bump_room_version

        instant = now()
        duties = db.query(Duty).filter_by(employee=user.id, ended=None)
        rooms = duties.join(RoomShift, RoomShift.id == Duty.shift).filter(
            RoomShift.status == "open", RoomShift.close_at > instant
        ).with_entities(RoomShift.room_id).distinct().all()
        duties.update({Duty.ended: instant}, synchronize_session=False)
        for (room_id,) in sorted(rooms):
            _bump_room_version(db, room_id)
        grant.rooms = ''
        grant.revision += 1
    save(db, actor, user.id, audit)
    return private(result)
