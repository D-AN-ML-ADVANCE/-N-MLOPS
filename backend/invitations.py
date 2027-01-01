"""Admin-only, time-limited onboarding. Never sends a PIN or factor by email."""
import json
import os
import secrets
import time

import accounts
import pyotp
import resend_mail
import staff_mfa as mfa
from database import Base, get_db
from fastapi import APIRouter, Depends, HTTPException, Request
from models.user import PortalAccess, User
from personal_profiles import PersonalProfile, vault
from pg_otp import digest
from profile_email import Mail, generation
from pydantic import BaseModel, ConfigDict, EmailStr, Field
from sqlalchemy import Column, ForeignKey, Integer, String
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

session = Depends(get_db)
DAY = 86400


class Invitation(Base):
    __tablename__ = 'portal_invitations'
    user_id = Column(Integer, ForeignKey('users.id', ondelete='CASCADE'), primary_key=True)
    mailbox = Column(String(64), unique=True, nullable=False)
    address = Column(String(1024), nullable=False)
    issued = Column(Integer, nullable=False)
    version = Column(String(32), nullable=False)
    ticket = Column(String(64), unique=True)
    seed = Column(String(512))
    expiry = Column(Integer)
    attempts = Column(Integer, nullable=False, default=0)


class Invite(accounts.Create):
    email: EmailStr


class Target(Mail):
    activation_key: str | None = Field(default=None, pattern=r'^[0-9A-F]{24}$', repr=False)
    employee_code: str = Field(min_length=4, max_length=40)


class Proof(Target):
    code: str = Field(pattern=r'^[0-9]{6}$', repr=False)


class Activation(BaseModel):
    model_config = ConfigDict(extra='forbid')
    ticket: str = Field(pattern=r'^[0-9a-f]{64}$', repr=False)
    new_pin: str = Field(pattern=r'^[0-9]{6,8}$', repr=False)
    otp: str = Field(pattern=r'^[0-9]{6}$', repr=False)


def check_config():
    if os.getenv('STAFF_MFA_STORE') != 'database':
        raise HTTPException(503, 'Database MFA required')
    try:
        mfa.vault()
    except (KeyError, ValueError):
        raise HTTPException(503, 'MFA unavailable') from None


def pending(db):
    return db.query(Invitation, User).join(User, User.id == Invitation.user_id).filter(
        User.is_active.is_(False), User.role.in_(['staff', 'hospital']))


def stage_setup_key(item, user):
    token = secrets.token_hex(12).upper()
    # An empty encrypted address distinguishes a one-time key from an email invitation.
    item.address = ''
    item.mailbox = digest('setup-key', user.employee_code, token)
    item.version = secrets.token_hex(16)
    item.issued = int(time.time())
    user.is_active = False
    user.pin_hash = 'disabled'
    return token


def dispatch(db, user, invite, actor):
    uid, code, role = user.id, user.employee_code, user.role
    address = vault('invite:' + str(uid)).decrypt(invite.address.encode()).decode()
    invite.version = secrets.token_hex(16)
    invite.issued = int(time.time())
    invite.ticket = invite.seed = invite.expiry = None
    accounts.save(db, actor, uid, 'invite')
    if not resend_mail.send_invitation(address, code, role):
        raise HTTPException(503, 'Delivery failed. Resend from the pending account.')
    return accounts.private(dict(employee_code=code, invited=True))


def routes(store, throttle, ttl, cooldown):
    router = APIRouter(prefix='/auth/invitations')
    otp = store('portal-activation')

    @router.post('')
    def invite(payload: Invite, claims: dict = accounts.admin, db: Session = session):
        check_config()
        actor = accounts.verify_admin(db, claims, payload)
        name = ' '.join(payload.name.split())
        if not name or not name.isprintable():
            raise HTTPException(422, 'Invalid name')
        mailbox = digest('portal-mail', payload.email)
        if (db.query(PersonalProfile.owner).filter_by(staff_mailbox=mailbox).first()
                or db.query(Invitation.user_id).filter_by(mailbox=mailbox).first()):
            raise HTTPException(409, 'Address already registered or invited')
        prefix = 'EMP-' if payload.role == 'staff' else 'HOSP-'
        user = User(employee_code=prefix + secrets.token_hex(5).upper(), name=name,
                    role=payload.role, pin_hash='disabled', is_active=False)
        db.add(user)
        db.flush()
        db.add(PortalAccess(user_id=user.id, rooms=','.join(sorted(set(payload.rooms)))))
        row = Invitation(user_id=user.id, mailbox=mailbox,
                         address=vault('invite:' + str(user.id)).encrypt(payload.email.encode()).decode())
        db.add(row)
        return dispatch(db, user, row, actor)

    @router.post('/{user_id}/setup')
    def setup(user_id: int, payload: accounts.Mutation, claims: dict = accounts.admin, db: Session = session):
        check_config()
        actor = accounts.verify_admin(db, claims, payload)
        user = db.query(User).filter_by(id=user_id).with_for_update().first()
        if not user or user.role not in ('staff', 'hospital'):
            raise HTTPException(403, 'Access denied')
        item = db.get(Invitation, user_id, with_for_update=True)
        # Only unbound accounts or rotations of an unused key. Never reset an existing factor.
        if ((item is None and not user.is_active) or (item is not None and item.address)
                or db.get(mfa.Enrollment, user_id) or db.query(PersonalProfile).filter_by(user_id=user_id).first()):
            raise HTTPException(409, 'Account not eligible')
        if not item:
            item = Invitation(user_id=user_id)
            db.add(item)
        code = user.employee_code
        token = stage_setup_key(item, user)
        grant = db.get(PortalAccess, user_id)
        if grant:
            grant.revision += 1
        accounts.save(db, actor, user_id, 'setup-key')
        return accounts.private(dict(employee_code=code, activation_key=token))

    @router.post('/{user_id}/resend')
    def resend(user_id: int, payload: accounts.Mutation, claims: dict = accounts.admin, db: Session = session):
        check_config()
        actor = accounts.verify_admin(db, claims, payload)
        match = pending(db).filter(Invitation.user_id == user_id).with_for_update().first()
        if not match:
            raise HTTPException(409, 'Not pending')
        if not match.Invitation.address:
            raise HTTPException(409, 'Rotate unused setup key instead')
        if match.Invitation.issued + cooldown > time.time():
            raise HTTPException(429, 'Wait before resending')
        return dispatch(db, match.User, match.Invitation, actor)

    @router.post('/{user_id}/cancel')
    def cancel(user_id: int, payload: accounts.Mutation, claims: dict = accounts.admin, db: Session = session):
        actor = accounts.verify_admin(db, claims, payload)
        match = pending(db).filter(Invitation.user_id == user_id).with_for_update().first()
        if not match:
            raise HTTPException(409, 'Not pending')
        db.delete(match.Invitation)
        accounts.save(db, actor, user_id, 'cancel-invite')
        return accounts.private({'cancelled': True})

    def target(db, payload, lock=False):
        code = payload.employee_code.upper()
        mailbox = (digest('setup-key', code, payload.activation_key) if payload.activation_key
                   else digest('portal-mail', payload.email))
        query = pending(db).filter(User.employee_code == code,
                                   Invitation.mailbox == mailbox,
                                   Invitation.issued > int(time.time()) - DAY)
        row = (query.with_for_update() if lock else query).first()
        return row

    def key(payload):
        return digest('invite-otp', payload.employee_code.upper(), payload.email)

    @router.post('/request')
    def request_code(payload: Target, request: Request, db: Session = session):
        check_config()
        throttle(request, False)
        row = target(db, payload)
        if payload.activation_key and not row:
            raise HTTPException(400, 'Invalid or expired activation key')
        binding = row.Invitation.version if row else None
        db.close()
        challenge, retry = otp.issue(key(payload), False, binding)
        if not challenge:
            raise HTTPException(429, 'Please wait', headers={'Retry-After': str(retry)})
        if binding and (not resend_mail.send(payload.email, challenge.code)
                        or not otp.accept(key(payload), challenge, None)):
            raise HTTPException(503, 'Email unavailable')
        return accounts.private(dict(delivery='email', expires_in_seconds=ttl, resend_after_seconds=cooldown))

    @router.post('/verify')
    def verify(payload: Proof, request: Request, db: Session = session):
        check_config()
        throttle(request, True)
        row = target(db, payload)
        if not row:
            raise HTTPException(400, 'Invalid or expired invitation')
        version = row.Invitation.version
        db.close()
        otp.verify(key(payload), payload.code, version)
        row = target(db, payload, lock=True)
        if not row or row.Invitation.version != version:
            raise HTTPException(409, 'Invitation changed')
        ticket, secret = secrets.token_hex(32), pyotp.random_base32()
        item = row.Invitation
        if payload.activation_key:
            mailbox = digest('portal-mail', payload.email)
            if (db.query(PersonalProfile.owner).filter_by(staff_mailbox=mailbox).first()
                    or db.query(Invitation.user_id).filter_by(mailbox=mailbox).first()):
                raise HTTPException(409, 'Address unavailable')
            item.mailbox = mailbox
            item.address = vault('invite:' + str(item.user_id)).encrypt(payload.email.encode()).decode()
            item.version = secrets.token_hex(16)
        item.attempts = 0
        item.ticket = digest('activation', ticket)
        item.seed = vault(item.ticket).encrypt(secret.encode()).decode()
        item.expiry = min(item.issued + DAY, int(time.time()) + 600)
        response = dict(ticket=ticket, secret=secret, role=row.User.role,
                        expires_in_seconds=item.expiry - int(time.time()))
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            raise HTTPException(409, 'Account changed') from None
        return accounts.private(response)

    @router.post('/activate')
    def activate(payload: Activation, request: Request, db: Session = session):
        check_config()
        throttle(request, True)
        now = int(time.time())
        row = pending(db).filter(Invitation.ticket == digest('activation', payload.ticket),
                                 Invitation.expiry > now).with_for_update().first()
        if not row:
            raise HTTPException(400, 'Invalid or expired ticket')
        item, user = row
        secret = vault(item.ticket).decrypt(item.seed.encode()).decode()
        if not pyotp.TOTP(secret).verify(payload.otp, for_time=now):
            item.attempts += 1
            if item.attempts >= 5:
                item.ticket = item.seed = item.expiry = None
            db.commit()
            raise HTTPException(400, 'Invalid authenticator code')
        uid, role, code = user.id, user.role, user.employee_code
        grant = db.get(PortalAccess, uid)
        revision = grant.revision if grant else 0
        entry = dict(totp=secret, version=secrets.token_hex(16))
        factor = mfa.parse_entries(code, role, {code: entry})
        sealed = mfa.vault().encrypt(json.dumps(dict(id=uid, code=code, role=role, entry=entry)).encode())
        db.add(mfa.Enrollment(user_id=uid, sealed=sealed.decode(), fingerprint=digest('enroll:totp:' + secret)))
        # A code used for enrolment must not double as a sign-in proof.
        db.add(mfa.Challenge(user_id=uid, key=secrets.token_hex(32), issued=0, attempts=0,
                             last_step=now // 30, revision=revision, factor_tag=factor.tag, used=1))
        address = vault('invite:' + str(uid)).decrypt(item.address.encode())
        owner = 'employee:' + str(uid)
        db.add(PersonalProfile(owner=owner, user_id=uid, version=secrets.randbelow(2**52 - 1) + 1,
                               email_sealed=vault(owner).encrypt(address),
                               staff_mailbox=item.mailbox, login_generation=generation(uid, role, revision, factor.tag)))
        user.pin_hash = accounts.hash_pin(payload.new_pin)
        user.is_active = True
        db.delete(item)
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            raise HTTPException(409, 'Account changed. Contact administrator.') from None
        accounts.clear_pin_failures(code, uid)
        return accounts.private(dict(activated=True, role=role))

    return router
