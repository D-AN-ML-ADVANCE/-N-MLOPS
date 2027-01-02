"""Role-based authentication for the QueueLess portals.

- Admin / Hospital / Staff log in with an employee code + numeric PIN.
  PINs are stored as salted PBKDF2-HMAC-SHA256 digests (stdlib only).
- Patients receive a short-lived patient token after OTP verification; that
  token is what unlocks registration, queue lookups, and self-service cancel.
- JWTs are signed with AUTH_SECRET. In development a random per-process
  secret is generated, so sessions simply expire on restart until a real
  secret is configured.
"""

from contextvars import ContextVar
import hashlib
import hmac
import os
import secrets
import time
from datetime import datetime, timedelta, timezone
from threading import Lock

import jwt
from sqlalchemy import BigInteger, Boolean, Column, DateTime, Integer, String, func, text
from sqlalchemy.exc import IntegrityError
from database import Base, engine
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from models.user import User, PortalAccess  # noqa: F401  (ensures the table is registered)
from database import SessionLocal, resolve_app_env  # noqa: E402

ALGORITHM = "HS256"
PBKDF2_ITERATIONS = 260_000

STAFF_TOKEN_TTL_MINUTES = 12 * 60
PATIENT_TOKEN_TTL_MINUTES = 12 * 60

LOGIN_MAX_ATTEMPTS = 8
LOGIN_WINDOW_SECONDS = 60

PORTAL_ROLES = ("admin", "hospital", "staff")

_MIN_SECRET_LEN = 16
APP_ENV = resolve_app_env()
IS_PRODUCTION = APP_ENV == "production"
_configured_secret = os.getenv("AUTH_SECRET", "").strip()
if len(_configured_secret) >= 2 and _configured_secret[0] == _configured_secret[-1] and _configured_secret[0] in "\"'":
    _configured_secret = _configured_secret[1:-1].strip()
# Dev fallback: an ephemeral secret keeps prod honest (set AUTH_SECRET) while
# still signing correctly within this process. A short configured secret is
# rejected in favour of the ephemeral one: a guessable secret (e.g. the
# placeholder in .env.example) would let anyone forge admin tokens.
_PLACEHOLDER_SECRETS = {"change-me-to-a-long-random-string", "change-me", "changeme", "secret"}
_PROD_FORBIDDEN_SECRET_MARKERS = ("test", "not-for-production", "change-me", "changeme", "placeholder")


def _secret_is_valid(value: str) -> bool:
    lowered = value.lower()
    return (
        len(value) >= _MIN_SECRET_LEN
        and lowered not in _PLACEHOLDER_SECRETS
        and not any(marker in lowered for marker in _PROD_FORBIDDEN_SECRET_MARKERS)
    )


# Fail fast in production: an ephemeral/placeholder secret would silently
# invalidate every session (and diverge between workers/processes).
if IS_PRODUCTION and not _secret_is_valid(_configured_secret):
    raise RuntimeError(
        "AUTH_SECRET must be set to a long (>=16 chars) non-placeholder "
        "random value when APP_ENV=production."
    )

_SECRET = (
    _configured_secret
    if len(_configured_secret) >= _MIN_SECRET_LEN and _configured_secret.lower() not in _PLACEHOLDER_SECRETS
    else secrets.token_hex(32)
)

_bearer = HTTPBearer(auto_error=False)


# --------------------------------------------------
# PIN HASHING (PBKDF2, stdlib)
# --------------------------------------------------

def hash_pin(pin: str) -> str:
    salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac(
        "sha256", pin.encode("utf-8"), bytes.fromhex(salt), PBKDF2_ITERATIONS
    )
    return f"pbkdf2_sha256${PBKDF2_ITERATIONS}${salt}${digest.hex()}"


_MAX_PBKDF2_ITERATIONS = 1_000_000
_MAX_STORED_LEN = 512

def verify_pin(pin: str, stored: str) -> bool:
    try:
        if not isinstance(pin, str) or not isinstance(stored, str):
            return False
        if not pin or not stored or len(stored) > _MAX_STORED_LEN:
            return False
        algorithm, iterations, salt, expected = stored.split("$")
        if algorithm != "pbkdf2_sha256":
            return False
        iterations_i = int(iterations)
        if not (1 <= iterations_i <= _MAX_PBKDF2_ITERATIONS):
            return False
        salt_bytes = bytes.fromhex(salt)
        expected_bytes = bytes.fromhex(expected)
        if not salt_bytes or not expected_bytes:
            return False
        candidate = hashlib.pbkdf2_hmac(
            "sha256", pin.encode("utf-8"), salt_bytes, iterations_i
        )
        return hmac.compare_digest(candidate, expected_bytes)
    except (ValueError, TypeError, OverflowError):
        return False


# --------------------------------------------------
# TOKENS
# --------------------------------------------------

class RevokedSession(Base):
    __tablename__ = 'revoked_sessions'
    session_id = Column(String(80), primary_key=True)
    expires = Column(Integer, nullable=False, index=True)


def _session_id(token, claims):
    # Tokens issued before per-login IDs were added remain individually revocable.
    return claims.get('jti') or hashlib.sha256(token.encode()).hexdigest()


def _verified(token):
    claims = jwt.decode(token, _SECRET, algorithms=[ALGORITHM])
    with SessionLocal() as db:
        if db.get(RevokedSession, _session_id(token, claims)) is not None:
            raise jwt.InvalidTokenError('Signed out')
    return claims


def sign_out(credentials: HTTPAuthorizationCredentials | None = Depends(_bearer)):
    if credentials is None:
        raise HTTPException(401, 'Sign in first')
    token = credentials.credentials
    try:
        claims = jwt.decode(token, _SECRET, algorithms=[ALGORITHM], options={'require': ['exp','sub','kind']})
        if claims['kind'] not in ('staff','patient'):
            raise jwt.InvalidTokenError()
    except jwt.InvalidTokenError:
        raise HTTPException(401, 'Invalid or expired session') from None
    key = _session_id(token, claims)
    with SessionLocal() as db:
        db.query(RevokedSession).filter(RevokedSession.expires <= int(time.time())).delete(synchronize_session=False)
        if not db.get(RevokedSession, key):
            db.add(RevokedSession(session_id=key, expires=int(claims['exp'])))
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            if not db.get(RevokedSession, key):
                raise
    return {'signed_out': True}


def create_token(
    *,
    kind: str,
    subject: str,
    role: str | None = None,
    name: str | None = None,
    phone: str | None = None,
    minutes: int | None = None,
    revision: int = 0,
    factor_tag: str | None = None,
    phone_verified: bool = False,
) -> str:
    if kind not in {"staff", "patient"}:
        raise ValueError(f"unknown token kind: {kind!r}")
    if not isinstance(subject, str) or not subject:
        raise ValueError("token subject is required")
    if kind == "staff" and role not in PORTAL_ROLES:
        raise ValueError(f"staff token requires a portal role, got {role!r}")
    if kind == "patient" and not phone:
        raise ValueError("patient token requires a phone claim")
    if minutes is None:
        minutes = (
            STAFF_TOKEN_TTL_MINUTES if kind == "staff" else PATIENT_TOKEN_TTL_MINUTES
        )
    # Clamp TTL: a caller bug must not mint a near-permanent session.
    minutes = max(1, min(int(minutes), 24 * 60))
    now = datetime.now(timezone.utc)
    payload: dict = {
        "kind": kind,
        "jti": secrets.token_hex(16),
        "sub": subject,
        "iat": now,
        "exp": now + timedelta(minutes=minutes),
    }
    if phone_verified and kind == 'patient':
        payload['phone_verified'] = True
    if factor_tag and kind == 'staff':
        payload['mfa'] = factor_tag
    if revision:
        payload['revision'] = revision
    if role is not None:
        payload["role"] = role
    if name is not None:
        payload["name"] = name
    if phone is not None:
        payload["phone"] = phone
    return jwt.encode(payload, _SECRET, algorithm=ALGORITHM)


def decode_token(token: str, expected_kind: str) -> dict:
    """Decode a JWT, raising 401 unless it is valid and of the right kind."""
    try:
        claims = _verified(token)
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Your session has expired. Please sign in again.")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid session token.")

    if claims.get("kind") != expected_kind:
        raise HTTPException(status_code=401, detail="Invalid session token.")
    if not claims.get("sub"):
        raise HTTPException(status_code=401, detail="Invalid session token.")
    if expected_kind == "staff" and claims.get("role") not in PORTAL_ROLES:
        raise HTTPException(status_code=401, detail="Invalid session token.")
    if expected_kind == "patient" and not claims.get("phone"):
        raise HTTPException(status_code=401, detail="Invalid session token.")
    return claims


# --------------------------------------------------
# FASTAPI DEPENDENCIES
# --------------------------------------------------


def _active_employee(claims: dict) -> bool:
    """Recheck the current account without retaining a connection in streaming handlers."""
    subject = claims.get('sub')
    if not isinstance(subject, str) or not subject.isascii() or not subject.isdigit() or len(subject) > 10:
        return False
    employee_id = int(subject)
    if not 0 < employee_id <= 2147483647:
        return False
    with SessionLocal() as session:
        row = (session.query(User.id, User.employee_code, PortalAccess.revision)
               .outerjoin(PortalAccess, PortalAccess.user_id == User.id)
               .filter(User.id == employee_id, User.role == claims.get('role'), User.is_active.is_(True)).first())
        if row is None or claims.get('revision', 0) != (row.revision or 0):
            return False
        from staff_mfa import factor_for
        try:
            factor = factor_for(row.employee_code, claims['role'], session, row.id)
        except HTTPException:
            return False
        return claims.get('mfa') == (factor.tag if factor else None)


def require_role(*roles: str):
    """Staff-portal dependency: valid employee token whose role is allowed."""

    def dependency(
        credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
    ) -> dict:
        if credentials is None:
            raise HTTPException(
                status_code=401,
                detail="Sign in to access this section.",
                headers={"WWW-Authenticate": "Bearer"},
            )
        claims = decode_token(credentials.credentials, "staff")
        if not _active_employee(claims):
            raise HTTPException(401, "Employee access has changed. Sign in again.")
        if claims.get("role") not in roles:
            raise HTTPException(
                status_code=403,
                detail=f"This section requires the {' or '.join(roles)} role.",
            )
        return claims

    return dependency


def require_patient_token(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
) -> dict:
    """Patient dependency: token must come from a completed OTP verification."""
    if credentials is None:
        raise HTTPException(
            status_code=401,
            detail="Verify your mobile number to continue.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return decode_token(credentials.credentials, "patient")


def optional_access_token(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
) -> dict | None:
    """Any valid token (staff or patient), or None when unauthenticated."""
    if credentials is None:
        return None
    try:
        decoded = _verified(credentials.credentials)
    except jwt.InvalidTokenError:
        return None
    if decoded.get("kind") not in {"staff", "patient"}:
        return None
    if decoded.get("kind") == "staff" and decoded.get("role") not in PORTAL_ROLES:
        return None
    if not decoded.get("sub"):
        return None
    if decoded.get("kind") == "patient" and not decoded.get("phone"):
        return None
    if decoded.get("kind") == "staff" and not _active_employee(decoded):
        return None
    return decoded


def require_patient_or_role(*roles: str):
    """Either a staff token with one of the given roles, or a patient token.

    Endpoints using this must additionally verify that a patient token's
    phone matches the resource it is allowed to touch.
    """

    def dependency(
        credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
    ) -> dict:
        if credentials is None:
            raise HTTPException(
                status_code=401,
                detail="Sign in to continue.",
                headers={"WWW-Authenticate": "Bearer"},
            )
        try:
            claims = _verified(credentials.credentials)
        except jwt.ExpiredSignatureError:
            raise HTTPException(status_code=401, detail="Your session has expired. Please sign in again.")
        except jwt.InvalidTokenError:
            raise HTTPException(status_code=401, detail="Invalid session token.")

        if claims.get("kind") == "patient":
            if not claims.get("phone") or not claims.get("sub"):
                raise HTTPException(status_code=401, detail="Invalid session token.")
            return claims
        if claims.get("kind") == "staff" and claims.get("role") in roles and _active_employee(claims):
            return claims
        if claims.get("kind") == "staff":
            raise HTTPException(status_code=401, detail="Invalid session token.")
        raise HTTPException(status_code=403, detail="You do not have access to this record.")

    return dependency


def claims_may_access(claims: dict, patient) -> bool:
    """True when a token is allowed to read/modify a specific patient row."""
    if not claims or patient is None:
        return False
    kind = claims.get("kind")
    if kind == "patient":
        claim_phone = claims.get("phone")
        patient_phone = getattr(patient, "phone", None)
        if not claim_phone or not patient_phone:
            return False
        return hmac.compare_digest(str(claim_phone), str(patient_phone))
    if kind == "staff":
        return claims.get("role") in PORTAL_ROLES
    return False


# --------------------------------------------------
# LOGIN RATE LIMITING
# --------------------------------------------------

class LoginAttempt(Base):
    __tablename__ = "staff_login_attempts"

    id = Column(BigInteger, primary_key=True)
    bucket = Column(String(64), nullable=False, index=True)
    expires_at = Column(DateTime(timezone=True), nullable=False, index=True)
    pending = Column(Boolean, nullable=False)


# Both synchronous PIN handlers check before verifying, then record or reset.
# Reserve a slot before verification so concurrent workers cannot all pass.
_reservation = ContextVar("login_reservation", default=None)


def _pg_login(key: str, action: str) -> None:
    digest = hashlib.sha256(key.encode()).digest()
    bucket = digest.hex()
    reservation = _reservation.get()
    _reservation.set(None)
    with SessionLocal.begin() as db:
        db.execute(text("SELECT pg_advisory_xact_lock(:key)"),
                   {"key": int.from_bytes(digest[:8], "big", signed=True)})
        now = db.scalar(func.clock_timestamp())
        expiry = now + timedelta(seconds=LOGIN_WINDOW_SECONDS)
        attempts = db.query(LoginAttempt).filter(LoginAttempt.bucket == bucket)
        if action == "reset":
            # Other workers may still be verifying their own PINs.
            attempts.filter((LoginAttempt.pending.is_(False)) |
                            (LoginAttempt.id == reservation)).delete(synchronize_session=False)
            return
        if action == "failure" and reservation is not None:
            if attempts.filter(LoginAttempt.id == reservation).update(
                {LoginAttempt.pending: False, LoginAttempt.expires_at: expiry},
                synchronize_session=False,
            ):
                return
        if action == "check" and attempts.filter(LoginAttempt.expires_at > now).count() >= LOGIN_MAX_ATTEMPTS:
            raise HTTPException(429, "Too many attempts. Wait a minute and try again.")
        # Bound cleanup work even after a burst of unknown employee codes.
        db.execute(text("""
            DELETE FROM staff_login_attempts WHERE id IN (
                SELECT id FROM staff_login_attempts WHERE expires_at <= :now
                ORDER BY expires_at LIMIT 100 FOR UPDATE SKIP LOCKED
            )
        """), {"now": now})
        row = LoginAttempt(bucket=bucket, expires_at=expiry, pending=action == "check")
        db.add(row)
        db.flush()
        row_id = row.id
    if action == "check":
        _reservation.set(row_id)


_login_attempts: dict[str, list[float]] = {}
_login_lock = Lock()


def _rate_limit_key(employee_code: str) -> str:
    return "".join(str(employee_code).split()).upper()


def _prune_stale_locked(now: float) -> None:
    # Caller holds _login_lock. Drop expired buckets for ALL keys so the dict
    # cannot grow unboundedly from distinct bogus employee codes: entries
    # for codes never seen again are otherwise never revisited/pruned.
    stale = [
        k for k, stamps in _login_attempts.items()
        if not any(now - s < LOGIN_WINDOW_SECONDS for s in stamps)
    ]
    for k in stale:
        del _login_attempts[k]


def check_login_rate_limit(employee_code: str) -> None:
    key = _rate_limit_key(employee_code)
    if not key:
        # Whitespace-only identifier normalizes to '' (loop4-D): never a
        # shared bucket -- no real account has an empty code, and the
        # handler rejects it as bad credentials anyway.
        return
    if engine.dialect.name == "postgresql":
        return _pg_login(key, "check")
    now = time.monotonic()
    with _login_lock:
        _prune_stale_locked(now)
        attempts = [
            stamp
            for stamp in _login_attempts.get(key, [])
            if now - stamp < LOGIN_WINDOW_SECONDS
        ]
        if attempts:
            _login_attempts[key] = attempts
        else:
            _login_attempts.pop(key, None)
        if len(attempts) >= LOGIN_MAX_ATTEMPTS:
            raise HTTPException(
                status_code=429,
                detail="Too many attempts. Wait a minute and try again.",
            )


def record_login_failure(employee_code: str) -> None:
    key = _rate_limit_key(employee_code)
    if not key:
        return  # see check_login_rate_limit: '' is never a bucket
    if engine.dialect.name == "postgresql":
        return _pg_login(key, "failure")
    now = time.monotonic()
    with _login_lock:
        _prune_stale_locked(now)
        attempts = [
            stamp
            for stamp in _login_attempts.get(key, [])
            if now - stamp < LOGIN_WINDOW_SECONDS
        ]
        attempts.append(now)
        _login_attempts[key] = attempts


def reset_login_attempts(employee_code: str) -> None:
    if engine.dialect.name == "postgresql":
        key = _rate_limit_key(employee_code)
        if key:
            _pg_login(key, "reset")
        return
    with _login_lock:
        _login_attempts.pop(_rate_limit_key(employee_code), None)