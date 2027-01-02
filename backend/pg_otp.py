"""Shared patient OTP, independent of which Uvicorn worker handles a request."""
import hmac
import secrets
from datetime import timedelta

import auth
import verify_sdk
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.hmac import HMAC
from database import Base, SessionLocal
from fastapi import HTTPException
from sqlalchemy import Boolean, Column, DateTime, Integer, String, func, text


def digest(*parts):
    # Stable keyed identifiers and short-lived challenge MACs, not password hashes.
    # Preserve the exact byte framing used by existing mailbox and MFA bindings.
    mac = HMAC(auth._SECRET.encode(), hashes.SHA256())
    mac.update('\0'.join(parts).encode())
    return mac.finalize().hex()


class PatientEmailLink(Base):
    # No plaintext phone or mailbox. Rotation of AUTH_SECRET requires re-linking.
    __tablename__ = 'patient_email_links'
    key = Column(String(64), primary_key=True)
    binding = Column(String(64), nullable=False)
    generation = Column(String(32), nullable=False)


class Challenge(Base):
    __tablename__ = 'patient_otp_challenges'
    key = Column(String(64), primary_key=True)
    generation = Column(String(32), nullable=False)
    proof = Column(String(64))
    destination = Column(String(64), nullable=False)
    sid = Column(String(64))
    ready = Column(Boolean, nullable=False, default=False)
    checking = Column(Boolean, nullable=False, default=False)
    attempts = Column(Integer, nullable=False, default=0)
    failures = Column(Integer, nullable=False, default=0)
    issued = Column(DateTime(timezone=True), nullable=False)
    expires = Column(DateTime(timezone=True), nullable=False, index=True)


class IpHit(Base):
    __tablename__ = 'auth_ip_hits'
    id = Column(Integer, primary_key=True)
    bucket = Column(String(64), nullable=False, index=True)
    expires = Column(DateTime(timezone=True), nullable=False, index=True)


def lock(db, key):
    db.execute(text('SELECT pg_advisory_xact_lock(:key)'),
               {'key': int.from_bytes(bytes.fromhex(key[:16]), 'big', signed=True)})
    return db.scalar(func.clock_timestamp())


def throttle(scope_ip, limit, window):
    key = digest('ip', scope_ip)
    with SessionLocal.begin() as db:
        now = lock(db, key)
        q = db.query(IpHit).filter(IpHit.bucket == key, IpHit.expires > now)
        if q.count() >= limit:
            seconds = (q.order_by(IpHit.expires).first().expires - now).total_seconds()
            raise HTTPException(429, 'Too many requests from this network. Please try again later.',
                                headers={'Retry-After': str(int(seconds) + 1)})
        db.execute(text('DELETE FROM auth_ip_hits WHERE id IN (SELECT id FROM auth_ip_hits '
                        'WHERE expires <= now() ORDER BY expires LIMIT 100 FOR UPDATE SKIP LOCKED)'))
        db.add(IpHit(bucket=key, expires=now + timedelta(seconds=window)))


class PgOtpStore:
    def __init__(self, scope, challenge_type, ttl_minutes, resend_seconds, max_attempts, max_provider_failures):
        self.scope, self.challenge_type = scope, challenge_type
        self.ttl, self.delay = timedelta(minutes=ttl_minutes), resend_seconds
        self.limit, self.failures = max_attempts, max_provider_failures

    def issue(self, phone, managed, destination=None):
        key = digest(self.scope, phone)
        with SessionLocal.begin() as db:
            now = lock(db, key)
            row = db.get(Challenge, key, with_for_update=True)
            if row and row.expires > now:
                wait = self.delay - int((now - row.issued).total_seconds())
                if wait > 0:
                    return None, wait
            if row:
                db.delete(row)
                db.flush()
            db.execute(text('DELETE FROM patient_otp_challenges WHERE key IN (SELECT key FROM '
                            'patient_otp_challenges WHERE expires <= now() ORDER BY expires '
                            'LIMIT 100 FOR UPDATE SKIP LOCKED)'))
            code = None if managed else str(secrets.randbelow(900000) + 100000)
            challenge = self.challenge_type(now, now + self.ttl, code, destination=destination)
            generation = challenge.generation = secrets.token_hex(16)
            db.add(Challenge(key=key, issued=now, expires=challenge.expires_at, generation=generation,
                             proof=digest(generation, code) if code else None,
                             destination=digest('to', destination or '')))
        return challenge, 0

    def accept(self, phone, challenge, sid):
        if (challenge.code is None) != bool(sid):
            return False
        with SessionLocal.begin() as db:
            return bool(db.query(Challenge).filter_by(key=digest(self.scope, phone),
                        generation=challenge.generation, ready=False).filter(Challenge.expires > func.now()).update(
                            {'ready': True, 'sid': sid}, synchronize_session=False))

    def verify(self, phone, code, destination=None, *, on_match=None):
        key = digest(self.scope, phone)
        with SessionLocal.begin() as db:
            row = db.get(Challenge, key, with_for_update=True)
            if not row or not row.ready or row.destination != digest('to', destination or ''):
                raise HTTPException(400, 'Request an OTP before verifying.')
            if row.expires <= db.scalar(func.clock_timestamp()):
                raise HTTPException(400, 'This OTP has expired. Request a new one.')
            if row.checking:
                raise HTTPException(429, 'Verification already in progress')
            if row.failures >= self.failures:
                raise HTTPException(503, 'Verification unavailable. Request a new OTP.')
            if row.attempts >= self.limit:
                raise HTTPException(429, 'Too many incorrect attempts. Request a new OTP.')
            row.attempts += 1
            generation, sid = row.generation, row.sid
            remaining = self.limit - row.attempts
            if sid:
                row.checking = True
            elif row.proof and hmac.compare_digest(row.proof, digest(generation, code)):
                # Commit the OTP deletion and its dependent write together. A
                # rejected MFA challenge rolls back both, including the attempt.
                db.delete(row)
                return on_match(db) if on_match else None
        if not sid:
            raise HTTPException(400, f'Incorrect OTP. {remaining} attempt(s) remaining.')
        # No transaction or connection held during the Verify network request.
        try:
            verify_sdk.check(phone, sid, code)
        except Exception as exc:
            with SessionLocal.begin() as db:
                row = db.get(Challenge, key, with_for_update=True)
                if row and row.generation == generation:
                    row.checking = False
                    if getattr(exc, 'status_code', 503) in (429, 503):
                        row.attempts -= 1
                        row.failures += 1
            raise
        with SessionLocal.begin() as db:
            if not db.query(Challenge).filter_by(key=key, generation=generation, checking=True).filter(
                    Challenge.expires > func.clock_timestamp()).delete(synchronize_session=False):
                raise HTTPException(400, 'Verification expired or replaced')
