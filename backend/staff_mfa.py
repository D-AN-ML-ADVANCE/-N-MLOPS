"""Pre-provisioned workforce factors. No self-enrollment with a possibly leaked PIN."""
import hashlib
import hmac
import json
import logging
import os
import re
import secrets
import time
from dataclasses import dataclass, field
from typing import Literal

import pyotp
from cryptography.fernet import Fernet, InvalidToken
from fastapi import HTTPException
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import Column, ForeignKey, Integer, String
from sqlalchemy.exc import IntegrityError

import auth
import resend_mail
import sms_delivery
from phone_numbers import email_only
import firebase_phone
from database import Base
from models.user import PortalAccess, User

TTL = 300
UNAVAILABLE = 'Staff verification unavailable. Contact your administrator.'
INVALID = 'Invalid or expired verification.'


class Challenge(Base):
    __tablename__ = 'staff_challenges'
    user_id = Column(Integer, ForeignKey('users.id', ondelete='CASCADE'), primary_key=True)
    key = Column(String(64), nullable=False, unique=True)
    issued = Column(Integer, nullable=False)
    attempts = Column(Integer, nullable=False)
    last_step = Column(Integer, nullable=False, default=-1)
    revision = Column(Integer, nullable=False)
    factor_tag = Column(String(64), nullable=False)
    # Reuse the old nullable column without a destructive migration.
    sms_proof = Column('sms_sid', String(34))
    used = Column(Integer, nullable=False)


class Proof(BaseModel):
    model_config = ConfigDict(extra='forbid')
    portal: Literal['staff', 'hospital', 'admin']
    challenge_id: str = Field(pattern=r'^[0-9a-f]{64}$')
    otp: str | None = Field(default=None, pattern=r'^[0-9]{6}$')
    id_token: str | None = Field(default=None, min_length=32, max_length=8192)


@dataclass(frozen=True)
class Factor:
    method: str
    value: str = field(repr=False)
    email: str = field(repr=False)
    tag: str


class Enrollment(Base):
    __tablename__ = 'staff_enrollments'
    user_id = Column(Integer, ForeignKey('users.id', ondelete='CASCADE'), primary_key=True)
    fingerprint = Column(String(64), unique=True, nullable=False)
    sealed = Column(String(2048), nullable=False)


def vault():
    return Fernet(os.environ['STAFF_MFA_KEY'].strip().encode())


def factor_for(code, role, db=None, uid=None):
    store = os.getenv('STAFF_MFA_STORE', 'env').strip()
    if store == 'database':
        try:
            row = db.get(Enrollment, uid)
            if row is None:
                raise ValueError
            record = json.loads(vault().decrypt(row.sealed.encode()))
            if (record['id'], record['code'], record['role']) != (uid, code, role):
                raise ValueError
            return parse_entries(code, role, {code: record['entry']})
        except (ValueError, TypeError, AttributeError, KeyError, InvalidToken):
            raise HTTPException(503, UNAVAILABLE) from None
    if store != 'env':
        raise HTTPException(503, UNAVAILABLE)
    raw = os.getenv('STAFF_MFA_JSON', '').strip()
    if not raw and not auth.IS_PRODUCTION and os.getenv('STAFF_MFA_REQUIRED', 'false').lower() == 'false':
        return None  # local fixtures only; production cannot opt out
    try:
        return parse_entries(code, role, json.loads(raw))
    except ValueError:
        raise HTTPException(503, UNAVAILABLE) from None


def parse_entries(code, role, entries):
    try:
        entry = entries[code]
        methods = [kind for kind in ('totp', 'sms', 'firebase') if kind in entry]
        if len(methods) != 1:
            raise ValueError
        method = methods[0]
        if email_only() and method != 'totp':
            raise ValueError  # Never downgrade MFA or initiate an SMS challenge.
        value = entry[method]
        email = entry.get('email', '')
        if not isinstance(email, str) or not isinstance(value, str) or not value:
            raise ValueError
        if sum(1 for item in entries.values() for kind in ('sms','firebase','totp') if item.get(kind) == value) != 1:
            raise ValueError
        if method == 'totp':
            if not re.fullmatch('[A-Z2-7]{32}', value):
                raise ValueError
        elif role != 'staff' or not re.fullmatch(r'\+[1-9][0-9]{7,14}', value):
            raise ValueError
        binding = json.dumps(['staff-mfa-v1', code, role, method, value, entry.get('version', 1)])
        tag = hmac.new(auth._SECRET.encode(), binding.encode(), hashlib.sha256).hexdigest()
        return Factor(method, value, email, tag)
    except (ValueError, TypeError, AttributeError, KeyError):
        raise HTTPException(503, UNAVAILABLE) from None


def sms_digest(key, code):
    # Domain separation and a keyed, per-challenge 128-bit tag. Never persist the code.
    return 'I:' + hmac.new(auth._SECRET.encode(), f'staff-sms:{key}:{code}'.encode(), hashlib.sha256).hexdigest()[:32]


def send_staff_sms(destination, code):
    # Retired SMS factors never fall back to PIN-only login.
    raise HTTPException(503, UNAVAILABLE)


def retry_after(state, now):
    if not state:
        return 0
    delay = TTL if state.attempts >= 5 and not state.used else 60
    return max(0, state.issued + delay - now)


def stage_challenge(db, user, revision, factor):
    """Prepare MFA within the caller's transaction. No commit or provider calls."""
    now = int(time.time())
    challenge_id = secrets.token_hex(32)
    key = hashlib.sha256(challenge_id.encode()).hexdigest()
    uid = user.id
    state = db.get(Challenge, uid)
    values = dict(key=key, issued=now, attempts=0, used=0, revision=revision,
                  factor_tag=factor.tag, sms_proof=None)
    if state is None:
        db.add(Challenge(user_id=uid, **values))
    else:
        # Exhausted attempts stay locked for the full challenge lifetime, even after a new PIN submission.
        wait = retry_after(state, now)
        if not state.used and state.issued + TTL > now:
            values['attempts'] = state.attempts
        if wait:
            raise HTTPException(429, 'Wait before starting a new verification.', headers={'Retry-After': str(wait)})
        if not db.query(Challenge).filter_by(
                user_id=uid, key=state.key, attempts=state.attempts).update(values, synchronize_session=False):
            raise HTTPException(429, 'Wait before starting a new verification.', headers={'Retry-After': '60'})
    try:
        db.flush()
    except IntegrityError:
        raise HTTPException(429, 'Verification already started.', headers={'Retry-After': '60'}) from None
    return challenge_id, key


def begin(db, user, revision, factor, firebase_config=None):
    if factor.method == 'firebase' and (not firebase_config or not factor.value.startswith(tuple(firebase_config['prefixes']))):
        raise HTTPException(503, UNAVAILABLE)
    challenge_id, key = stage_challenge(db, user, revision, factor)
    db.commit()
    return challenge_response(db, factor, challenge_id, key, firebase_config)


def challenge_response(db, factor, challenge_id, key, firebase_config=None):
    if factor.email and not resend_mail.staff_alert(factor.email):
        logging.warning('Staff sign-in alert delivery failed')
    result = {'challenge_id': challenge_id, 'method': factor.method, 'expires_in': TTL}
    if factor.method == 'firebase':
        result.update(method='sms', firebase=firebase_config)
    elif factor.method == 'sms':
        code = str(secrets.randbelow(900000) + 100000)
        send_staff_sms(factor.value, code)
        if not db.query(Challenge).filter_by(key=key).update({'sms_proof': sms_digest(key, code)}):
            raise HTTPException(401, INVALID)
        db.commit()
    return JSONResponse(result, status_code=202, headers={'Cache-Control': 'no-store'})


def finish(db, proof):
    key = hashlib.sha256(proof.challenge_id.encode()).hexdigest()
    query = db.query(Challenge).filter_by(key=key, used=0)
    row = query.first()
    if not row or row.issued + TTL <= time.time():
        raise HTTPException(401, INVALID)
    user = db.get(User, row.user_id)
    grant = db.get(PortalAccess, row.user_id)
    if not user or not user.is_active or user.role != proof.portal or row.revision != (grant.revision if grant else 0):
        raise HTTPException(401, INVALID)
    factor = factor_for(user.employee_code, user.role, db, user.id)
    if not factor or factor.tag != row.factor_tag:
        raise HTTPException(401, INVALID)
    revision, stored, issued = row.revision, row.sms_proof, row.issued
    if (proof.otp is None) == (proof.id_token is None) or (factor.method == 'firebase') != bool(proof.id_token):
        raise HTTPException(401, INVALID)
    # Reserve a try before contacting an external verifier. No open DB lock during network I/O.
    if not query.filter(Challenge.attempts < 5).update({'attempts': Challenge.attempts + 1}, synchronize_session=False):
        raise HTTPException(429, 'Start a new verification later.')
    db.commit()
    changes = {'used': 1}
    if factor.method == 'totp':
        now = int(time.time())
        if not pyotp.TOTP(factor.value).verify(proof.otp, for_time=now):
            raise HTTPException(401, INVALID)
        step = now // 30
        query = query.filter(Challenge.last_step < step)
        changes['last_step'] = step
    elif factor.method == 'firebase':
        try:
            firebase_phone.verify(factor.value, proof.id_token, not_before=issued)
        except HTTPException as exc:
            if exc.status_code == 503:
                raise HTTPException(503, UNAVAILABLE) from None
            raise HTTPException(401, INVALID) from None
    elif not stored or not hmac.compare_digest(stored, sms_digest(key, proof.otp)):
        raise HTTPException(401, INVALID)
    # Atomic consumption across workers. Re-read account after provider latency.
    if not query.filter(Challenge.issued > time.time() - TTL).update(changes, synchronize_session=False):
        raise HTTPException(401, INVALID)
    db.commit()
    db.refresh(user)
    grant = db.get(PortalAccess, user.id)
    if not user.is_active or user.role != proof.portal or revision != (grant.revision if grant else 0):
        raise HTTPException(401, INVALID)
    return user, revision, factor.tag
