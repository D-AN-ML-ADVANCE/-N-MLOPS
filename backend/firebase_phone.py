"""Exchange a recent Firebase phone sign-in once, across all API workers."""

import hashlib
import json
import os
import threading
import time
from pathlib import Path

from database import Base, engine
from fastapi import HTTPException
from sms_delivery import allowed_prefixes
from sqlalchemy import BigInteger, Column, String, Table
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from verify_sdk import mobile_destination

_MAX_AGE = 300
# A newly issued proof can precede the local clock by a few seconds.
_CLOCK_SKEW_SECONDS = 5
_INVALID = "Invalid or expired verification"
_UNAVAILABLE = "SMS unavailable"
_lock = threading.Lock()
_used = Table(
    "firebase_phone_proofs",
    Base.metadata,
    Column("digest", String(64), primary_key=True),
    Column("auth_time", BigInteger, nullable=False, index=True),
)


def _settings():
    project = os.getenv("FIREBASE_PROJECT_ID", "").strip()
    path = Path(os.getenv("GOOGLE_APPLICATION_CREDENTIALS", "").strip())
    codes = allowed_prefixes()
    if not project or not codes or os.getenv("FIREBASE_AUTH_EMULATOR_HOST"):
        return None
    try:
        if not path.is_file():
            return None
        raw = path.read_bytes()
        info = json.loads(raw)
        if not isinstance(info, dict) or info.get("type") != "service_account" or info.get("project_id") != project:
            return None
        import firebase_admin
        from firebase_admin import auth, credentials

        name = "phone-" + hashlib.sha256(raw).hexdigest()
        with _lock:
            try:
                app = firebase_admin.get_app(name)
            except ValueError:
                app = firebase_admin.initialize_app(
                    credentials.Certificate(info), {"projectId": project, "httpTimeout": 6}, name=name
                )
        return codes, auth, app
    except Exception:
        # Missing SDK, unreadable mount or invalid key. Never expose credential details.
        return None


def prefixes() -> list[str]:
    settings = _settings()
    return settings[0] if settings else []


def verify(phone: str, token: str, *, not_before: int = 0) -> None:
    settings = _settings()
    if not settings:
        raise HTTPException(503, _UNAVAILABLE)
    codes, auth, app = settings
    destination = mobile_destination(phone)
    if not destination.startswith(tuple(codes)):
        raise HTTPException(503, _UNAVAILABLE)
    if not isinstance(token, str) or not token.strip() or len(token) > 8192:
        raise HTTPException(400, _INVALID)
    try:
        claims = auth.verify_id_token(token, app=app, check_revoked=True, clock_skew_seconds=_CLOCK_SKEW_SECONDS)
    except auth.CertificateFetchError:
        raise HTTPException(503, _UNAVAILABLE) from None
    except (
        ValueError,
        auth.InvalidIdTokenError,
        auth.RevokedIdTokenError,
        auth.UserDisabledError,
        auth.UserNotFoundError,
    ):
        raise HTTPException(400, _INVALID) from None
    except Exception:
        raise HTTPException(503, _UNAVAILABLE) from None

    if not isinstance(claims, dict):
        raise HTTPException(400, _INVALID)
    firebase = claims.get("firebase")
    signed_in = claims.get("auth_time")
    now = int(time.time())
    if (
        not isinstance(firebase, dict)
        or firebase.get("sign_in_provider") != "phone"
        or firebase.get("tenant")
        or claims.get("phone_number") != destination
        or type(signed_in) is not int
        or signed_in < not_before
        or not -_CLOCK_SKEW_SECONDS <= now - signed_in < _MAX_AGE
    ):
        raise HTTPException(400, _INVALID)

    # A refreshed token has a new iat but still represents the same sign-in.
    digest = hashlib.sha256(f"{destination}:{signed_in}".encode()).hexdigest()
    try:
        with engine.begin() as conn:
            conn.execute(_used.delete().where(_used.c.auth_time < now - 2 * _MAX_AGE))
            conn.execute(_used.insert().values(digest=digest, auth_time=signed_in))
    except IntegrityError:
        raise HTTPException(400, _INVALID) from None
    except SQLAlchemyError:
        raise HTTPException(503, _UNAVAILABLE) from None
