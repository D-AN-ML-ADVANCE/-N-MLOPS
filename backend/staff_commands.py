"""Staff profile mutation and single-use, audited shift exception."""
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field, SecretStr
from sqlalchemy import or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from models import Department, Doctor, RoomShift, User
from operations import (
    CAPS, StaffProfile, _caps, audit, deny, enabled, manager_scope, mode, now, shift_rooms,
)
from room_commands import ShiftCreate, create_shift


def _staff(user, profile):
    return dict(id=user.id, name=user.name, department_id=user.department_id,
                doctor_id=profile.doctor_id if profile else None, capabilities=sorted(_caps(profile)),
                revision=profile.revision if profile else 0)


class Staffing(BaseModel):
    model_config = ConfigDict(extra='forbid')
    revision: int = Field(ge=0, le=2147483646)
    department_id: int = Field(gt=0, le=2147483647)
    doctor_id: int | None = Field(default=None, gt=0, le=2147483647)
    capabilities: list[str] = Field(max_length=len(CAPS))


def assign_staff(user_id: int, body: Staffing, *, claims: dict, db: Session):
    # Admin may stage a profile before the global V2 cutover. The manager
    # endpoint retains its original rollout and department restrictions.
    if claims['role'] != 'admin' and (claims['role'] != 'hospital' or mode() == 'legacy'):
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


def exception(body: ShiftException, *, claims: dict, db: Session):
    # No bearer grant to replay: reauthentication and the single write are one request.
    from accounts import Mutation, verify_admin
    if not enabled():
        raise HTTPException(404, 'Operations v2 disabled')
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
