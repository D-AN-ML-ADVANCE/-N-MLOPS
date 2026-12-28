"""System administration. Staff specialization and session revocation are atomic."""
from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from auth import hash_pin, portal_role, require_role
from database import get_db
from models.user import AccessAudit, PortalAccess, User

router = APIRouter(prefix="/admin/access")
admin = require_role("admin")


class NewReceptionist(BaseModel):
    employee_code: str = Field(pattern=r"^[a-zA-Z0-9_-]{4,40}$")
    name: str = Field(min_length=1, max_length=80)
    pin: str = Field(pattern=r"^[0-9]{6,8}$")


class AccessChange(BaseModel):
    action: Literal["lock", "unlock", "reception", "staff"]
    version: int = Field(ge=0)


def audit(db, claims, user, action):
    db.add(AccessAudit(actor_id=int(claims["sub"]), target_id=user.id, action=action,
                       created_at=datetime.now(timezone.utc).replace(tzinfo=None)))
    db.commit()


@router.get("", dependencies=[Depends(admin)])
def accounts(db: Session = Depends(get_db)):
    rows = db.query(User, PortalAccess).outerjoin(PortalAccess).order_by(User.employee_code).all()
    events = db.query(AccessAudit).order_by(AccessAudit.id.desc()).limit(30)
    return {
        "accounts": [{"id": u.id, "name": u.name, "code": u.employee_code,
                      "role": portal_role(u, a), "active": u.is_active,
                      "version": a.version if a else 0} for u, a in rows],
        "history": [{"id": e.id, "actor": e.actor_id, "target": e.target_id,
                     "action": e.action, "at": e.created_at.isoformat() + "Z"} for e in events],
    }


@router.post("", status_code=201)
def create_desk(payload: NewReceptionist, claims=Depends(admin), db: Session = Depends(get_db)):
    if not payload.name.strip() or payload.pin == "123456" or len(set(payload.pin)) == 1:
        raise HTTPException(422, "Check the name and choose a less predictable PIN.")
    user = User(employee_code=payload.employee_code.upper(), name=payload.name.strip(),
                role="staff", pin_hash=hash_pin(payload.pin), is_active=True)
    try:
        db.add(user)
        db.flush()
        db.add(PortalAccess(user_id=user.id, reception=True, version=1))
        audit(db, claims, user, "create")
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Employee code already exists.")
    return {"id": user.id}


@router.put("/{uid}")
def change_access(uid: int, payload: AccessChange, claims=Depends(admin), db: Session = Depends(get_db)):
    user = db.get(User, uid) if 0 < uid <= 2147483647 else None
    if not user:
        raise HTTPException(404, "Unknown account.")
    if user.role == "admin" or (payload.action in ("staff", "reception") and user.role != "staff"):
        raise HTTPException(403, "This account cannot be changed here.")
    access = db.get(PortalAccess, uid)
    if payload.version != (access.version if access else 0):
        raise HTTPException(409, "Account changed. Reload first.")
    try:
        if not access:
            db.add(PortalAccess(user_id=uid, version=0))
            db.flush()
        changes = {"version": payload.version + 1}
        if payload.action in ("staff", "reception"):
            changes["reception"] = payload.action == "reception"
        updated = db.query(PortalAccess).filter_by(user_id=uid, version=payload.version).update(changes)
        if updated != 1:
            raise HTTPException(409, "Account changed. Reload first.")
        if payload.action in ("lock", "unlock"):
            user.is_active = payload.action == "unlock"
        audit(db, claims, user, payload.action)
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Account changed. Reload first.")
    return {"version": payload.version + 1}
