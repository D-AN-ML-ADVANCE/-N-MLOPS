"""Separate OTP scopes for enrollment, sign-in and PIN recovery."""
import hmac
import time
from typing import Literal

import accounts
import auth
import resend_mail
from cryptography.fernet import InvalidToken
import staff_mfa
from database import get_db
from fastapi import APIRouter, Depends, HTTPException, Request
from models.user import PortalAccess, User
from personal_profiles import PersonalProfile, identity, mutate, owner, vault
from pg_otp import digest
from phone_numbers import mailbox_owner
from pydantic import BaseModel, ConfigDict, EmailStr, Field
from sqlalchemy.orm import Session

db_session = Depends(get_db)


class Mail(BaseModel):
    model_config = ConfigDict(extra='forbid', str_strip_whitespace=True)
    email: EmailStr


class Enrollment(Mail):
    version: int = Field(ge=0, le=2**52, strict=True)


class Login(Mail):
    portal: Literal['admin', 'hospital', 'staff']
    employee_code: str = Field(min_length=4, max_length=40)


class EnrollmentProof(Enrollment):
    code: str = Field(pattern=r'^[0-9]{6}$')


class LoginProof(Login):
    code: str = Field(pattern=r'^[0-9]{6}$')


def enrollment_key(db, claims, payload):
    key = identity(claims)
    if claims['kind'] == 'staff':
        if not claims.get('mfa') or time.time() - claims['iat'] > 900:
            raise HTTPException(403, 'Sign in again with MFA')
    elif claims['phone'].startswith('em_') and not hmac.compare_digest(mailbox_owner(payload.email), claims['phone']):
        raise HTTPException(422, 'Use your sign-in email')
    version = db.query(PersonalProfile.version).filter_by(owner=key).scalar() or 0
    if version != payload.version:
        raise HTTPException(409, 'Reload your profile')
    return key, digest('profile-bind', key, claims['jti'], str(version), payload.email)


def generation(uid, role, revision, mfa):
    return digest('employee-mailbox', str(uid), role, str(revision), mfa)


def matches_pin_email(db, user, revision, factor, address):
    # A provisioned work address takes precedence. Never change the MFA destination.
    if not factor:
        return False
    if factor.email:
        return hmac.compare_digest(address.strip().casefold().encode(), factor.email.strip().casefold().encode())
    if factor.method != 'totp':
        return False
    return db.query(PersonalProfile.owner).filter_by(
        user_id=user.id, staff_mailbox=digest('portal-mail', address.strip()),
        login_generation=generation(user.id, user.role, revision or 0, factor.tag),
    ).first() is not None


def staff_target(db, payload, *, lock=False):
    code = payload.employee_code.upper()
    query = (db.query(User, PersonalProfile)
             .join(PersonalProfile, PersonalProfile.user_id == User.id)
             .filter(User.employee_code == code, User.role == payload.portal, User.is_active.is_(True),
                     PersonalProfile.staff_mailbox == digest('portal-mail', payload.email)))
    if lock:
        query = query.with_for_update()
    row = query.first()
    if not row:
        return None
    user, profile = row
    revision = db.query(PortalAccess.revision).filter_by(user_id=user.id).scalar() or 0
    try:
        factor = staff_mfa.factor_for(code, user.role, db, user.id)
    except HTTPException:
        return None
    if not factor or factor.method != 'totp' or profile.login_generation != generation(
            user.id, user.role, revision, factor.tag):
        return None
    binding = digest('staff-login', code, payload.email, profile.login_generation, str(profile.version))
    return user, revision, factor, binding


class ResetProof(BaseModel):
    model_config = ConfigDict(extra='forbid')
    code: str = Field(pattern=r'^[0-9]{6}$', repr=False)
    new_pin: str = Field(pattern=r'^[0-9]{6,8}$', repr=False)


def reset_target(db, claims, *, lock=False):
    denied = HTTPException(403, 'Sign in again with MFA and verify your email')
    if claims['kind'] != 'staff' or not claims.get('mfa') or time.time() - claims['iat'] >= 900:
        raise denied
    uid = int(claims['sub'])
    users = db.query(User).filter_by(id=uid, role=claims['role'], is_active=True)
    profiles = db.query(PersonalProfile).filter_by(owner=identity(claims), user_id=uid)
    if lock:
        users, profiles = users.with_for_update(), profiles.with_for_update()
    user = users.first()
    profile = profiles.first()
    if not user or not profile or not profile.email_sealed:
        raise denied
    grant = db.get(PortalAccess, uid)
    revision = grant.revision if grant else 0
    factor = staff_mfa.factor_for(user.employee_code, user.role, db, uid)
    if (revision != claims.get('revision', 0) or not factor or factor.tag != claims['mfa']
            or generation(uid, user.role, revision, factor.tag) != profile.login_generation):
        raise denied
    try:
        address = vault(profile.owner).decrypt(profile.email_sealed).decode()
    except (InvalidToken, UnicodeError):
        raise denied from None
    if profile.staff_mailbox != digest('portal-mail', address):
        raise denied
    binding = digest('pin-reset', claims['jti'], profile.owner, str(profile.version),
                     profile.login_generation, profile.staff_mailbox)
    return user, profile, grant, address, binding


def preserve_verified_mailbox(db, user, revision):
    """Caller locks the employee and rotates only the PIN in this transaction."""
    profile = db.query(PersonalProfile).filter_by(
        owner=f'employee:{user.id}', user_id=user.id).with_for_update().first()
    if not profile or not profile.staff_mailbox or not profile.email_sealed:
        return
    try:
        factor = staff_mfa.factor_for(user.employee_code, user.role, db, user.id)
    except HTTPException:
        return  # Never rebind an unverifiable identity.
    if factor and factor.method == 'totp' and profile.login_generation == generation(
            user.id, user.role, revision, factor.tag):
        profile.login_generation = generation(user.id, user.role, revision + 1, factor.tag)


def routes(store, throttle, ttl, cooldown):
    router = APIRouter()
    enroll = store('profile-enroll')
    login = store('staff-email-login')
    reset = store('staff-pin-reset')

    def issue(service, key, address, binding):
        challenge, retry = service.issue(key, False, binding)
        if not challenge:
            raise HTTPException(429, 'Please wait', headers={'Retry-After': str(retry)})
        # Unknown pairs receive identical responses but never an accepted challenge.
        send = resend_mail.send_reset if service is reset else resend_mail.send
        if binding and (not challenge.code or not send(address, challenge.code)
                        or not service.accept(key, challenge, None)):
            raise HTTPException(503, 'Email unavailable', headers={'Retry-After': str(cooldown)})
        return {'delivery': 'email', 'expires_in_seconds': ttl, 'resend_after_seconds': cooldown}

    @router.post('/profile/email/request')
    def request_link(payload: Enrollment, request: Request, claims: dict = owner, db: Session = db_session):
        throttle(request, False)
        key, binding = enrollment_key(db, claims, payload)
        db.close()
        return issue(enroll, key, payload.email, binding)

    @router.post('/profile/email/verify')
    def verify_link(payload: EnrollmentProof, request: Request, claims: dict = owner, db: Session = db_session):
        throttle(request, True)
        key, binding = enrollment_key(db, claims, payload)
        db.close()
        enroll.verify(key, payload.code, binding)
        changes = {'email_sealed': vault(key).encrypt(payload.email.encode())}
        if claims['kind'] == 'staff':
            uid = int(claims['sub'])
            user = db.query(User).filter_by(id=uid, is_active=True, role=claims['role']).with_for_update().first()
            revision = db.query(PortalAccess.revision).filter_by(user_id=uid).scalar() or 0
            if not user or revision != claims.get('revision', 0):
                raise HTTPException(401, 'Session changed')
            changes.update(staff_mailbox=digest('portal-mail', payload.email),
                           login_generation=generation(uid, user.role, revision, claims['mfa']))
        return mutate(db, claims, payload.version, changes)

    @router.post('/auth/staff-email/request')
    def request_login(payload: Login, request: Request, db: Session = db_session):
        throttle(request, False)
        target = staff_target(db, payload)
        db.close()
        return issue(login, digest('login-pair', payload.employee_code.upper(), payload.portal, payload.email),
                     payload.email, target[-1] if target else None)

    @router.post('/auth/staff-email/verify', status_code=202)
    def verify_login(payload: LoginProof, request: Request, db: Session = db_session):
        throttle(request, True)
        target = staff_target(db, payload)
        if not target:
            raise HTTPException(400, 'Invalid or expired code')
        binding = target[-1]
        db.close()

        def stage_login(tx):
            current = staff_target(tx, payload, lock=True)
            if not current or current[-1] != binding:
                raise HTTPException(400, 'Invalid or expired code')
            return current[2], staff_mfa.stage_challenge(tx, *current[:3])

        key = digest('login-pair', payload.employee_code.upper(), payload.portal, payload.email)
        factor, challenge = login.verify(key, payload.code, binding, on_match=stage_login)
        # Only notify after the OTP and MFA transaction has committed.
        return staff_mfa.challenge_response(db, factor, *challenge)

    @router.post('/profile/pin/request')
    def request_reset(request: Request, claims: dict = owner, db: Session = db_session):
        throttle(request, False)
        _, _, _, address, binding = reset_target(db, claims)
        db.close()
        return issue(reset, identity(claims), address, binding)

    @router.post('/profile/pin/verify')
    def confirm_reset(payload: ResetProof, request: Request, claims: dict = owner, db: Session = db_session):
        throttle(request, True)
        binding = reset_target(db, claims)[-1]
        db.close()
        reset.verify(identity(claims), payload.code, binding)
        hashed = auth.hash_pin(payload.new_pin)
        user, profile, grant, _, current = reset_target(db, claims, lock=True)
        if current != binding:
            raise HTTPException(409, 'Profile changed')
        if not grant:
            grant = PortalAccess(user_id=user.id, revision=0)
            db.add(grant)
        user.pin_hash = hashed
        grant.revision += 1
        # Revoke previous sessions without orphaning the verified mailbox.
        profile.login_generation = generation(user.id, user.role, grant.revision, claims['mfa'])
        db.query(staff_mfa.Challenge).filter_by(user_id=user.id, used=0).update({'used': 1})
        accounts.save(db, user.id, user.id, 'self-pin-reset', reset_code=user.employee_code)
        return {'changed': True}

    return router
