"""Admin-issued portal identities; map grants do not authorize clinical APIs."""
import logging
import os
import secrets
from typing import Literal

from auth import (
    check_login_rate_limit,
    hash_pin,
    record_login_failure,
    require_patient_or_role,
    require_role,
    reset_login_attempts,
    verify_pin,
)
from database import get_db
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import JSONResponse
from models.user import MemberCard, PortalAccess, User
from pydantic import BaseModel, ConfigDict, Field, SecretStr
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session

router = APIRouter(prefix='/auth')
db_session = Depends(get_db)
admin = Depends(require_role('admin'))
card_owner = Depends(require_patient_or_role('staff', 'hospital', 'admin'))
logger = logging.getLogger(__name__)
# P rooms on level 1; B and C are virtual annexes. Exclude public amenities.
PUBLIC = {'P004', 'P005', 'P203', 'P204', 'P303', 'P404', 'P405', 'P604', 'B08', 'C08'}
CODES = ({f'P{i}0{j}' for i in range(8) for j in range(1, 7)} |
         {f'{floor}{n:02}' for floor in 'BC' for n in range(1, 37)
          if n <= 8 or (n-1) % 8 >= 4}) - PUBLIC


DEFAULTS = {'member': [], 'staff': ['P106', 'P705'], 'hospital': ['P006', 'P106'],
            'admin': sorted(CODES)}
PRESETS = {'reception': ['P006'], 'lab': ['P002', 'P202', 'P205', 'P304'],
           'emergency': ['P601', 'P603', 'P605', 'P606'], 'training': ['P106']}


def private(data):
    return JSONResponse(data, headers={'Cache-Control': 'private, no-store'})


class Mutation(BaseModel):
    model_config = ConfigDict(extra='forbid')
    admin_pin: SecretStr
    rooms: list[str] = Field(default_factory=list, max_length=len(CODES))


class Create(Mutation):
    role: Literal['staff', 'hospital']
    name: str = Field(min_length=1, max_length=80)


class Action(Mutation):
    action: Literal['rooms', 'disable', 'reset']


def verify_admin(db, claims, payload):
    actor = db.get(User, int(claims['sub']))
    if not actor or actor.role != 'admin' or not actor.is_active:
        raise HTTPException(403, 'Access denied')
    if db.get_bind().dialect.name == 'postgresql':
        db.expunge(actor)
        db.rollback()  # release pool slot before the independent throttle transaction
    check_login_rate_limit(actor.employee_code)
    pin = payload.admin_pin.get_secret_value()
    if not (4 <= len(pin) <= 8 and pin.isascii() and pin.isdigit() and verify_pin(pin, actor.pin_hash)):
        record_login_failure(actor.employee_code)
        raise HTTPException(403, 'Confirm your PIN')
    reset_login_attempts(actor.employee_code)
    if not set(payload.rooms) <= CODES:
        raise HTTPException(422, 'Invalid room')
    return actor.id


def rooms_for(grant):
    return sorted(set(grant.rooms.split(',')) & CODES) if grant else []


def member_card(db, phone):
    card = db.query(MemberCard).filter_by(phone=phone).first()
    if card:
        return card
    card = MemberCard(phone=phone, key_id='MB-' + secrets.token_hex(8).upper())
    db.add(card)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        # Concurrent first map loads in different tabs.
        card = db.query(MemberCard).filter_by(phone=phone).first()
        if not card:
            raise HTTPException(409, 'Retry card issuance') from None
    return card


@router.get('/map-access')
def map_access(claims: dict = card_owner, db: Session = db_session):
    if claims['kind'] == 'patient':
        grant = member_card(db, claims['phone'])
        role, key = 'member', grant.key_id
    else:
        uid = int(claims['sub'])
        grant = db.get(PortalAccess, uid)
        role, key = claims['role'], db.get(User, uid).employee_code
    extras = rooms_for(grant)
    return private(dict(role=role, key_id=key, rooms=extras, default_rooms=DEFAULTS[role],
                        effective_rooms=sorted(set(DEFAULTS[role]).union(extras))))


def lookup(db, key_id):
    card = db.get(MemberCard, key_id.upper())
    if not card:
        raise HTTPException(404, 'Unknown card')
    return card


@router.get('/member-cards/{key_id}')
def member_access(key_id: str, claims: dict = admin, db: Session = db_session):
    card = lookup(db, key_id)
    return private(dict(key_id=card.key_id, rooms=rooms_for(card)))


@router.post('/member-cards/{key_id}')
def update_member_access(key_id: str, payload: Mutation, claims: dict = admin, db: Session = db_session):
    actor = verify_admin(db, claims, payload)
    card = lookup(db, key_id)
    card.rooms = ','.join(sorted(set(payload.rooms)))
    save(db, actor, card.key_id, 'member-rooms')
    return private(dict(key_id=card.key_id, rooms=rooms_for(card)))


@router.get('/accounts')
def accounts(claims: dict = admin, db: Session = db_session):
    from invitations import Invitation
    from personal_profiles import PersonalProfile
    from staff_mfa import Enrollment
    rows = (db.query(User, PortalAccess, Invitation.address == '', Enrollment.user_id, PersonalProfile.user_id)
            .outerjoin(Enrollment, Enrollment.user_id == User.id)
            .outerjoin(PersonalProfile, PersonalProfile.user_id == User.id)
            .outerjoin(PortalAccess, PortalAccess.user_id == User.id)
            .outerjoin(Invitation, Invitation.user_id == User.id).order_by(User.id.desc()))
    return private({'defaults': DEFAULTS, 'presets': PRESETS, 'accounts': [dict(id=u.id, employee_code=u.employee_code, name=u.name,
        role=u.role, is_active=u.is_active, rooms=rooms_for(g), pending=key_only is not None,
        setup_key=bool(key_only), can_setup=u.role in ('staff', 'hospital') and u.is_active
        and enrolled is None and profile is None) for u, g, key_only, enrolled, profile in rows], 'room_codes': sorted(CODES)})


def issue_pin():
    return f'{secrets.randbelow(100000000):08d}'


def save(db, actor, target, action, *, reset_code=None):
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, 'Concurrent update; refresh and retry') from None
    if reset_code:
        clear_pin_failures(reset_code, target)
    # Card keys are not user IDs and must not be written to the account log.
    target_id = target if type(target) is int else None
    logger.info('portal account action=%s actor=%s target=%s',
                action.replace('\r', '').replace('\n', ''), int(actor),
                int(target_id) if target_id is not None else 'member-card')


def clear_pin_failures(code, target):
    # Only after commit. A cleanup outage must not lose a one-time response.
    try:
        reset_login_attempts(code)
    except SQLAlchemyError:
        logger.warning('PIN rotated; login cooldown cleanup failed for target=%s', int(target))


@router.post('/accounts')
def create(payload: Create, claims: dict = admin, db: Session = db_session):
    actor = verify_admin(db, claims, payload)
    name = ' '.join(payload.name.split())
    if not name or not name.isprintable():
        raise HTTPException(422, 'Invalid name')
    setup = os.getenv('STAFF_MFA_STORE', 'env').strip() == 'database'
    pin = None if setup else issue_pin()
    code = ('EMP-' if payload.role == 'staff' else 'HOSP-') + secrets.token_hex(5).upper()
    user = User(name=name, employee_code=code, role=payload.role, pin_hash='disabled' if setup else hash_pin(pin), is_active=not setup)
    db.add(user)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, 'Retry creation') from None
    db.add(PortalAccess(user_id=user.id, rooms=','.join(sorted(set(payload.rooms)))))
    if setup:
        from invitations import Invitation, check_config, stage_setup_key
        check_config()
        item = Invitation(user_id=user.id)
        token = stage_setup_key(item, user)
        db.add(item)
        save(db, actor, user.id, 'create-setup')
        return private(dict(employee_code=code, activation_key=token))
    save(db, actor, user.id, 'create')
    return private({'employee_code': code, 'pin': pin})


@router.post('/accounts/{user_id}/action')
def change(user_id: int, payload: Action, claims: dict = admin, db: Session = db_session):
    actor = verify_admin(db, claims, payload)
    user = db.query(User).filter_by(id=user_id).with_for_update().first()
    if not user or not user.is_active or user.role not in ('staff', 'hospital'):
        raise HTTPException(403, 'Access denied')
    grant = db.get(PortalAccess, user.id)
    if not grant:
        grant = PortalAccess(user_id=user.id, revision=0)
        db.add(grant)
    result = {'employee_code': user.employee_code}
    if payload.action == 'rooms':
        grant.rooms = ','.join(sorted(set(payload.rooms)))
    elif payload.action == 'reset':
        from profile_email import preserve_verified_mailbox
        if os.getenv('STAFF_MFA_STORE', 'env').strip() == 'database':
            from staff_mfa import Enrollment
            if db.get(Enrollment, user.id) is None:
                raise HTTPException(409, 'Activate the authenticator before resetting the PIN')
        preserve_verified_mailbox(db, user, grant.revision)
        result['pin'] = issue_pin()
        user.pin_hash = hash_pin(result['pin'])
        grant.revision += 1
    else:
        user.is_active = False
        grant.rooms = ''
        grant.revision += 1
    save(db, actor, user.id, payload.action, reset_code=user.employee_code if payload.action == 'reset' else None)
    return private(result)
