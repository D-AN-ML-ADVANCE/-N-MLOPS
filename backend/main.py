import hmac
import json
import logging
import math
import os

from database import _load_environment, resolve_app_env

# Load backend/.env BEFORE any APP_ENV/LOG_LEVEL computation so main.py
# cannot disagree with auth.py/database.py about production guards.
_load_environment()


def _resolve_log_level(raw: str | None) -> int:
    level_name = (raw or "INFO").strip().upper()
    level = logging.getLevelName(level_name)
    if not isinstance(level, int):
        logging.warning(
            "Invalid LOG_LEVEL=%r; falling back to INFO.", raw,
        )
        return logging.INFO
    return level


logging.basicConfig(level=_resolve_log_level(os.getenv("LOG_LEVEL", "INFO")))
logger = logging.getLogger(__name__)
APP_ENV = resolve_app_env()
IS_PRODUCTION = APP_ENV == "production"
import re
import secrets
import time
from collections import defaultdict
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from threading import Lock

from fastapi import FastAPI, Depends, HTTPException, Query, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import case, func, inspect, text
from sqlalchemy.orm import Session

from database import engine, Base, get_db, SessionLocal, ensure_indexes
from database import _HOSPITAL_TZ as HOSPITAL_TIMEZONE, ict_day_of as _ict_day_of_created, is_token_unique_violation as _is_token_violation
from models import (
    Department,
    DemoImportMeta,
    DemoVisit,
    Doctor,
    OPDSchedule,
    Patient,
    ServiceWeekly,
    StaffMember,
    StaffShift,
    User,
)
import firebase_phone
import resend_mail
import verify_sdk
import whatsapp_cloud
from pydantic import EmailStr
from typing import Literal
import care
import ticket_stream
import aftercare
import presence
import appointments
import accounts
import staff_mfa
import pg_otp
import operations
import operations_migration
from fastapi.exceptions import RequestValidationError
from fastapi.exception_handlers import request_validation_exception_handler
from phone_numbers import PatientPhone, email_only, mailbox_owner
import infobip_trial
from sms_delivery import send_sms, sms_prefixes, provider as sms_provider
from schemas.patient import PatientCreate, PriorityUpdate
from schemas.department import DepartmentCreate, DepartmentOut
from schemas.doctor import DoctorCreate, DoctorOut
from auth import (
    check_login_rate_limit,
    claims_may_access,
    create_token,
    hash_pin,
    optional_access_token,
    record_login_failure,
    reset_login_attempts,
    sign_out,
    require_patient_or_role,
    require_patient_token,
    require_role,
    verify_pin,
)


# --------------------------------------------------
# DATABASE SETUP & SEEDING
# --------------------------------------------------

try:
    if engine.dialect.name == 'postgresql':
        with engine.begin() as bootstrap:
            bootstrap.execute(text('SELECT pg_advisory_xact_lock(71024033)'))
            operations_migration.check_policy_schema(bootstrap)
            Base.metadata.create_all(bind=bootstrap)
    else:
        operations_migration.check_policy_schema(engine)
        Base.metadata.create_all(bind=engine)
    operations_migration.migrate(engine)
except Exception:
    # Operator-facing boot context: the raw SQLAlchemy/psycopg2 trace does
    # not say which configured value is wrong. Log (without any credential:
    # host/port/dbname only) then re-raise so boot still fails fast.
    _db_hint = "(DATABASE_URL unset)"
    _candidate = os.getenv("DATABASE_URL", "").strip()
    if _candidate:
        from urllib.parse import urlparse as _urlparse

        _parsed = _urlparse(_candidate)
        try:
            _port_hint = _parsed.port  # raises on non-numeric/out-of-range ports
        except ValueError:
            _port_hint = "<invalid port in DATABASE_URL>"
        # Deliberately NOT the raw hostname/dbname: either can carry a
        # credential fragment in a malformed URL, and the hint must be
        # safe to paste into tickets. Shape (scheme/host-present/port)
        # is enough to locate a misconfiguration.
        _db_hint = (f"scheme={_parsed.scheme!r} host={'set' if _parsed.hostname else 'unset'!r} "
                    f"port={_port_hint!r} dbname={'set' if _parsed.path.strip('/') else 'unset'!r}")
    logger.error(
        "Startup aborted: database unreachable via DATABASE_URL %s; "
        "check the Postgres service is up and DATABASE_URL points at it "
        "(this precedes OTP/portal seed guards, so fix connectivity first).",
        _db_hint,
    )
    # Re-raise clean: the chained SQLAlchemy/psycopg2 message can echo
    # URL fragments (e.g. the DB username) from the server's FATAL reply.
    raise RuntimeError(
        f"Startup aborted: database unreachable via DATABASE_URL {_db_hint}"
    ) from None


def ensure_schema():
    """Add columns introduced after the first release to existing databases."""
    # Initial catalog read can itself hit 'database is locked' under
    # concurrent boot (loop11 trace: main.py get_table_names escape).
    # Retry the whole fresh-inspect a bounded number of times on locked
    # errors only; genuine errors propagate unchanged.
    for _attempt in range(30):
        try:
            inspector = inspect(engine)
            _tables = inspector.get_table_names()
            _patient_cols = (
                {column["name"] for column in inspector.get_columns("patients")}
                if "patients" in _tables else None
            )
            break
        except Exception as _exc:
            if "locked" not in str(_exc).lower() or _attempt == 29:
                raise
            logger.warning(
                "ensure_schema: catalog locked by concurrent boot "
                "(attempt %d/30); retrying", _attempt + 1)
            time.sleep(0.5)
    if _patient_cols is None:
        return
    columns = _patient_cols
    # (column, DDL) pairs; the created_at backfill is handled separately.
    additions = [
        ("created_at", "ALTER TABLE patients ADD COLUMN created_at TIMESTAMP"),
        # Reception-dispatch columns (rooms_api). All nullable so legacy
        # self-registered visits keep working on existing databases.
        ("intake_key", "ALTER TABLE patients ADD COLUMN intake_key VARCHAR"),
        ("called_at", "ALTER TABLE patients ADD COLUMN called_at TIMESTAMP"),
        ("consulted_at", "ALTER TABLE patients ADD COLUMN consulted_at TIMESTAMP"),
        ("completed_at", "ALTER TABLE patients ADD COLUMN completed_at TIMESTAMP"),
        ("visit_step", "ALTER TABLE patients ADD COLUMN visit_step VARCHAR"),
    ]
    for name, ddl in additions:
        # Bounded retry on transient locks (concurrent boot): schema DDL
        # takes SQLite/PG catalog locks; a loser must retry from a FRESH
        # inspect, never continue on the stale `columns` snapshot.
        for _attempt in range(30):
            if name in columns:
                break
            try:
                with engine.begin() as connection:
                    connection.execute(text(ddl))
                    if name == "created_at":
                        connection.execute(
                            text("UPDATE patients SET created_at = CURRENT_TIMESTAMP WHERE created_at IS NULL")
                        )
                break
            except Exception as exc:
                # Re-inspect can itself hit the lock on SQLite; treat that
                # as just another locked attempt (retry), never escape.
                # Loop11 chunk A: a single locked re-inspect previously
                # fell back to the stale snapshot and, for the classic
                # ALTER race (duplicate column, winner committed between
                # our inspect and ALTER), raised the duplicate error
                # immediately. Retry the re-inspect on locked (bounded)
                # and also treat a now-present column after a duplicate
                # error shape as race-won, never escape.
                _exc_text = str(exc).lower()
                _is_dup = "duplicate" in _exc_text or "already exists" in _exc_text
                fresh = columns
                _re_locked = False
                for _re_attempt in range(30):
                    try:
                        fresh = {c["name"] for c in inspect(engine).get_columns("patients")}
                        break
                    except Exception as _re_exc:
                        _re_locked = "locked" in str(_re_exc).lower()
                        if not _re_locked or _re_attempt == 29:
                            break
                        time.sleep(0.5)
                if name in fresh:
                    columns = fresh
                    break
                if _is_dup and not _re_locked:
                    # Winner committed but column not yet visible in our
                    # snapshot read: do not escape a benign race error.
                    columns = fresh
                    time.sleep(0.5)
                    if _attempt == 29:
                        raise
                    continue
                if ("locked" not in _exc_text and not _re_locked) or _attempt == 29:
                    raise
                logger.warning(
                    "ensure_schema: patients.%s locked by concurrent boot "
                    "(attempt %d/30); retrying", name, _attempt + 1)
                columns = fresh
                time.sleep(0.5)

    # Clinic-map catalog columns on rooms (additive, nullable). Guarded
    # separately so a missing rooms table never masks the patients block.
    if "rooms" in _tables:
        for _attempt in range(30):
            try:
                room_columns = {c["name"] for c in inspect(engine).get_columns("rooms")}
                break
            except Exception as _exc:
                if "locked" not in str(_exc).lower() or _attempt == 29:
                    raise
                logger.warning(
                    "ensure_schema: rooms catalog locked by concurrent boot "
                    "(attempt %d/30); retrying", _attempt + 1)
                time.sleep(0.5)
        room_additions = [
            ("name_vi", "ALTER TABLE rooms ADD COLUMN name_vi VARCHAR(120)"),
            ("name_en", "ALTER TABLE rooms ADD COLUMN name_en VARCHAR(120)"),
            ("zone", "ALTER TABLE rooms ADD COLUMN zone VARCHAR(20)"),
            ("category", "ALTER TABLE rooms ADD COLUMN category VARCHAR(20)"),
            ("doctor_display", "ALTER TABLE rooms ADD COLUMN doctor_display VARCHAR(120)"),
            ("hours_display", "ALTER TABLE rooms ADD COLUMN hours_display VARCHAR(120)"),
            ("services_display", "ALTER TABLE rooms ADD COLUMN services_display TEXT"),
        ]
        for name, ddl in room_additions:
            for _attempt in range(30):
                if name in room_columns:
                    break
                try:
                    with engine.begin() as connection:
                        connection.execute(text(ddl))
                    break
                except Exception as exc:
                    _exc_text = str(exc).lower()
                    _is_dup = "duplicate" in _exc_text or "already exists" in _exc_text
                    fresh = room_columns
                    _re_locked = False
                    for _re_attempt in range(30):
                        try:
                            fresh = {c["name"] for c in inspect(engine).get_columns("rooms")}
                            break
                        except Exception as _re_exc:
                            _re_locked = "locked" in str(_re_exc).lower()
                            if not _re_locked or _re_attempt == 29:
                                break
                            time.sleep(0.5)
                    if name in fresh:
                        room_columns = fresh
                        break
                    if _is_dup and not _re_locked:
                        room_columns = fresh
                        time.sleep(0.5)
                        if _attempt == 29:
                            raise
                        continue
                    if ("locked" not in _exc_text and not _re_locked) or _attempt == 29:
                        raise
                    logger.warning(
                        "ensure_schema: rooms.%s locked by concurrent boot "
                        "(attempt %d/30); retrying", name, _attempt + 1)
                    room_columns = fresh
                    time.sleep(0.5)


ensure_schema()
ensure_indexes()


def seed_initial_data():
    """Seeds default departments, doctors, and schedules if empty."""
    from sqlalchemy.exc import IntegrityError
    db = SessionLocal()
    try:
        if engine.dialect.name == 'postgresql':
            db.execute(text('SELECT pg_advisory_xact_lock(71024034)'))
        if db.query(Department).count() == 0:
            departments_seed = [
                ("cardiology", "Cardiology", "Heart and cardiovascular care", "Dr. Sharma", "Cardiologist", "Room 204", "9 AM - 5 PM"),
                ("general", "General Medicine", "Primary healthcare & diagnostics", "Dr. Singh", "Physician", "Room 101", "9 AM - 6 PM"),
                ("orthopedics", "Orthopedics", "Bone, joint, and trauma care", "Dr. Kapoor", "Orthopedic Surgeon", "Room 302", "10 AM - 5 PM"),
                ("dental", "Dental", "Oral health and dental surgery", "Dr. Mehta", "Dentist", "Room 108", "10 AM - 4 PM"),
                ("neurology", "Neurology", "Brain, spine, and nerve disorders", "Dr. Verma", "Neurologist", "Room 401", "9 AM - 3 PM"),
                ("gastro", "Gastroenterology", "Digestive and liver health", "Dr. Malhotra", "Gastroenterologist", "Room 205", "9 AM - 2 PM"),
            ]

            for code, name, desc, doc_name, spec, room, timing in departments_seed:
                dept = Department(code=code, name=name, description=desc, is_active=True)
                db.add(dept)
                db.flush()

                doc = Doctor(name=doc_name, specialization=spec, room_number=room, is_available=True, department_id=dept.id)
                db.add(doc)
                db.flush()

                schedule = OPDSchedule(department_id=dept.id, doctor_id=doc.id, timing=timing, is_active=True)
                db.add(schedule)

            db.commit()
    except IntegrityError:
        db.rollback()  # concurrent seeder won the race; seeds are idempotent
        logger.warning("seed_initial_data: duplicate seed detected (concurrent startup?), rolled back.", exc_info=True)
    finally:
        db.close()


seed_initial_data()


def purge_expired_visits() -> int:
    """Delete live visit records older than the retention period.

    Patient phone numbers and visit details are personal data (DPDP Act 2023),
    so they are not kept indefinitely. The demo dataset lives in its own
    tables and is not affected. Set PATIENT_RETENTION_DAYS=0 to disable.
    """
    try:
        retention_days = int(os.getenv("PATIENT_RETENTION_DAYS", "90"))
    except (ValueError, OverflowError):
        logger.warning("Invalid PATIENT_RETENTION_DAYS=%r; falling back to 90 days.", os.getenv("PATIENT_RETENTION_DAYS"))
        retention_days = 90
    # Python int is unbounded but timedelta(days=...) overflows around
    # 9.9e8 days; clamp absurd values to the default instead of failing.
    if retention_days > 36500:
        logger.warning("PATIENT_RETENTION_DAYS=%r is absurdly large; falling back to 90 days.", os.getenv("PATIENT_RETENTION_DAYS"))
        retention_days = 90
    if retention_days <= 0:
        return 0

    cutoff = datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(
        days=retention_days
    )
    # Child-first order matters once FKs are enforced (Postgres always;
    # SQLite since the connect pragma in database.py): deleting a patient
    # that still has assignments/events/steps rows would fail or dangle.
    # Imported here so purge stays usable regardless of module import order
    # and so main.py's top-level model import list is untouched.
    from models.room_twin import Assignment, ClinicalStep, RoomEvent

    db = SessionLocal()
    total_deleted = 0
    try:
        existing_tables = set(inspect(db.get_bind()).get_table_names())
        _is_pg = db.get_bind().dialect.name == "postgresql"
        while True:
            # One batch per transaction: bounds lock duration on Postgres
            # and avoids one giant DELETE transaction on a large backlog.
            # Loop13 chunk A: PG selects-and-locks the batch
            # (FOR UPDATE SKIP LOCKED) in the SAME transaction as the
            # child-first DELETEs -- a concurrent writer/requeue touching
            # a selected patient is skipped this batch, never deleted
            # underfoot, and no other purge can take the same rows.
            # The retention predicate stays in the WHERE, so a row whose
            # created_at moved out of the expired window is never picked.
            # SQLite has no SKIP LOCKED: plain SELECT, same txn/order.
            if _is_pg:
                expired_ids = [
                    pid for (pid,) in db.execute(
                        text("SELECT id FROM patients WHERE created_at < :cutoff "
                             "ORDER BY created_at, id FOR UPDATE SKIP LOCKED LIMIT 500"),
                        {"cutoff": cutoff},
                    ).fetchall()
                ]
            else:
                expired_ids = [
                    pid for (pid,) in (
                        db.query(Patient.id)
                        .filter(Patient.created_at < cutoff)
                        .order_by(Patient.created_at, Patient.id)
                        .limit(500)
                        .all()
                    )
                ]
            if not expired_ids:
                break
            if "room_events" in existing_tables:
                db.query(RoomEvent).filter(RoomEvent.patient_id.in_(expired_ids)).delete(
                    synchronize_session=False
                )
            if "aftercare" in existing_tables:
                db.query(aftercare.Aftercare).filter(aftercare.Aftercare.patient_id.in_(expired_ids)).delete(synchronize_session=False)
            if "care_sequences" in existing_tables and "care_handoffs" in existing_tables:
                expired_steps = db.query(care.Handoff.id).filter(care.Handoff.patient_id.in_(expired_ids))
                db.query(care.CareSequence).filter(care.CareSequence.handoff_id.in_(expired_steps)).delete(synchronize_session=False)
            if "care_handoffs" in existing_tables:
                db.query(care.Handoff).filter(care.Handoff.patient_id.in_(expired_ids)).delete(synchronize_session=False)
            if "clinical_steps" in existing_tables:
                db.query(ClinicalStep).filter(ClinicalStep.patient_id.in_(expired_ids)).delete(
                    synchronize_session=False
                )
            if "assignments" in existing_tables:
                db.query(Assignment).filter(Assignment.patient_id.in_(expired_ids)).delete(
                    synchronize_session=False
                )
            deleted = (
                db.query(Patient)
                .filter(Patient.id.in_(expired_ids))
                .delete(synchronize_session=False)
            )
            db.commit()
            total_deleted += deleted
            if deleted == 0:
                break
        return total_deleted
    finally:
        db.close()


def _run_startup_purge():
    try:
        deleted = purge_expired_visits()
        if deleted:
            logger.info("startup purge (deferred): deleted %d expired visits", deleted)
    except Exception:
        # Retention cleanup must never block boot (e.g. a locked DB at startup);
        # the next deploy/restart retries, and the failure stays visible in logs.
        logger.warning("purge_expired_visits failed at startup; continuing boot", exc_info=True)


def _schedule_startup_purge():
    """Loop12 chunk A: purge must not block /live. Measured on a 20k-expired
    PG16 seed the synchronous import-time purge held boot at t_live=27.1s
    (clean boot is far below that); at piglet's 96k backlog this is
    minutes before uvicorn serves anything. Run it on a daemon thread:
    import finishes, /live+/ready serve, purge converges in background.
    Per-batch commits (500) mean a shutdown kill mid-purge loses at most
    the in-flight batch; the next boot resumes. Idempotent race-safe:
    every DELETE is keyed by already-selected expired ids."""
    import threading as _threading
    t = _threading.Thread(target=_run_startup_purge, name="startup-purge", daemon=True)
    t.start()
    return t


_startup_purge_thread = _schedule_startup_purge()


PORTAL_SEEDS = (
    ("admin", "ADMIN", "ADM-001", "System Administrator"),
    ("hospital", "HOSPITAL", "HOSP-001", "Hospital Manager"),
    ("staff", "STAFF", "DR-101", "Duty Doctor"),
)

# Exact values shipped in backend/.env.example; rejected in production when
# explicitly configured (missing PINs above still skip, dev keeps defaults).
SAMPLE_PORTAL_PINS = frozenset({"123456"})


def seed_portal_users():
    """Create portal logins (admin / hospital / staff) from env or dev defaults.

    Accounts are only created when the employee code does not exist yet, so
    rotating a PIN means changing the row (or recreating it), not a restart.
    """
    from sqlalchemy.exc import IntegrityError
    db = SessionLocal()
    try:
        if engine.dialect.name == 'postgresql':
            db.execute(text('SELECT pg_advisory_xact_lock(71024035)'))
        for role, prefix, default_code, default_name in PORTAL_SEEDS:
            code = os.getenv(f"{prefix}_CODE", default_code).strip().upper()
            # Production must set every *_PIN explicitly: never seed the
            # well-known default PIN there. Dev/test keep legacy behaviour.
            if IS_PRODUCTION and not os.getenv(f"{prefix}_PIN", "").strip():
                logger.warning("seed_portal_users: skipping %s user in production (missing %s_PIN).", role, prefix)
                continue
            pin = os.getenv(f"{prefix}_PIN", "123456").strip()
            if IS_PRODUCTION and pin in SAMPLE_PORTAL_PINS:
                raise RuntimeError(
                    f"{prefix}_PIN is set to a known sample value from "
                    "backend/.env.example; refusing to seed it in production. "
                    f"Set a real {prefix}_PIN or remove the portal user."
                )
            name = os.getenv(f"{prefix}_NAME", default_name).strip()
            if not code or not pin:
                continue
            exists = db.query(User).filter(User.employee_code == code).first()
            if exists:
                continue
            db.add(
                User(
                    employee_code=code,
                    pin_hash=hash_pin(pin),
                    role=role,
                    name=name,
                    is_active=True,
                )
            )
        db.commit()
    except IntegrityError:
        db.rollback()  # concurrent process created the login first
        logger.warning("seed_portal_users: duplicate login detected (concurrent startup?), rolled back.", exc_info=True)
    finally:
        db.close()


seed_portal_users()


# --------------------------------------------------
# FASTAPI APP
# --------------------------------------------------

app = FastAPI(
    title="QueueLess API",
    description="Intelligent Hospital Queue & Patient Flow System",
    version="1.0.0",
    # Interactive docs disclose the full API surface; keep them dev-only.
    docs_url=None if IS_PRODUCTION else "/docs",
    redoc_url=None if IS_PRODUCTION else "/redoc",
    openapi_url=None if IS_PRODUCTION else "/openapi.json",
)


# --------------------------------------------------
# CORS
# --------------------------------------------------

frontend_origins = set()
for configured_origin in os.getenv("FRONTEND_ORIGINS", "").split(","):
    origin = configured_origin.strip().rstrip("/")
    if origin and origin != "*":  # '*' is not a valid origin here; never widen CORS
        if not origin.startswith(("http://", "https://")):
            origin = f"https://{origin}"
        frontend_origins.add(origin)

# Dev defaults are added only outside production; production origins come
# from FRONTEND_ORIGINS env plus the platform regex below (kept so existing
# Vercel/Cloudflare preview deploys keep working).
if IS_PRODUCTION:
    frontend_origins.update({"https://queueless.pages.dev"})
else:
    frontend_origins.update({
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "https://queueless.pages.dev",
        # GitHub Pages project site for the testing branch (dev only).
        "https://warriorxr.github.io",
    })

app.add_middleware(
    CORSMiddleware,
    allow_origins=sorted(frontend_origins),
    allow_origin_regex=r"^https://([a-zA-Z0-9-]+\.)?(pages\.dev|vercel\.app|github\.io)$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-Operations-Policy"],
)


class ApiPrefixMiddleware:
    """Allow FastAPI to seamlessly handle requests whether routed with or without an /api prefix.

    When deployed behind Vercel Services rewrites (e.g. /api/(.*) -> queueless-api),
    incoming requests retain the /api prefix. This middleware normalizes the ASGI path
    so that existing route definitions, docs, and test suites work identically.
    """

    def __init__(self, app=None, asgi_app=None):
        self.asgi_app = app if app is not None else asgi_app

    async def __call__(self, scope, receive, send):
        if scope["type"] in ("http", "websocket"):
            path = scope.get("path", "")
            if path == "/api":
                scope["path"] = "/"
            elif path.startswith("/api/"):
                scope["path"] = path[4:]
        await self.asgi_app(scope, receive, send)


app.add_middleware(ApiPrefixMiddleware)


MAX_BODY_BYTES = 65536


class BodyLimitMiddleware:
    """Reject oversized requests before the handler runs.

    Content-Length requests are refused without reading the body. Chunked
    requests count bytes as they stream and abort once over the limit
    (previously a chunked body bypassed the check entirely).
    """

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope.get("type") == "http":
            # Loop11 chunk D: a bogus/negative/duplicate Content-Length
            # (or CL alongside chunked Transfer-Encoding) previously hit
            # `break` with too_big=False and skipped the streaming count
            # entirely -- an oversized chunked body then surfaced as a
            # handler 400 instead of 413. Any valid CL over the limit
            # still short-circuits; invalid CL or chunked TE falls
            # through to byte counting below.
            _cl_invalid = False
            _chunked = False
            for name, value in scope.get("headers") or []:
                lname = name.lower()
                if lname == b"transfer-encoding" and b"chunked" in value.lower():
                    _chunked = True
                elif lname == b"content-length":
                    try:
                        _cl_val = int(value)
                    except (TypeError, ValueError):
                        _cl_invalid = True
                        continue
                    if _cl_val < 0:
                        _cl_invalid = True
                        continue
                    if _cl_val > MAX_BODY_BYTES:
                        response = JSONResponse(
                            status_code=413,
                            content={"detail": "Request body too large."},
                        )
                        await response(scope, receive, send)
                        return
            if not _cl_invalid and not _chunked:
                await self.app(scope, receive, send)
                return
            if True:
                # No Content-Length (e.g. chunked): count streamed bytes.
                # Starlette's body parsing converts receive() errors into a
                # 400 before app handlers run, so absorb _BodyTooLarge at
                # this ASGI boundary and answer 413 directly if no response
                # has started yet.
                total = 0
                started = False

                async def counted_receive():
                    nonlocal total
                    message = await receive()
                    if message.get("type") == "http.request":
                        total += len(message.get("body") or b"")
                        if total > MAX_BODY_BYTES:
                            raise _BodyTooLarge
                    return message

                async def tracking_send(message):
                    nonlocal started
                    if message.get("type") == "http.response.start":
                        started = True
                        # Body parsing already turned the overflow into a
                        # 400 response; rewrite that one response to 413.
                        if total > MAX_BODY_BYTES:
                            message = dict(message)
                            message["status"] = 413
                            message["headers"] = [
                                (k, v) for k, v in message.get("headers") or []
                                if k.lower() != b"content-length"
                            ]
                    elif message.get("type") == "http.response.body" and total > MAX_BODY_BYTES:
                        message = {"type": "http.response.body",
                                   "body": b'{"detail":"Request body too large."}',
                                   "more_body": False}
                    await send(message)

                try:
                    await self.app(scope, counted_receive, tracking_send)
                except _BodyTooLarge:
                    if not started:
                        response = JSONResponse(
                            status_code=413,
                            content={"detail": "Request body too large."},
                        )
                        await response(scope, receive, send)
                return
        await self.app(scope, receive, send)


class _BodyTooLarge(Exception):
    pass


app.add_middleware(BodyLimitMiddleware)


class SecurityHeadersMiddleware:
    """Add baseline security headers to every HTTP response, including
    framework-generated 404/422/401 and the 413 short-circuits above.
    Pure ASGI wrapper (outermost): strips any spoofed copies of the same
    headers from the inner app and sets exactly one server value.
    CSP is API-appropriate: JSON API serves no documents/scripts, so
    default-src 'none' + frame-ancestors 'none' blocks embedding/sniffing
    without affecting non-browser clients. HSTS only in production."""

    def __init__(self, app):
        self.app = app
        self._headers = [
            (b"x-content-type-options", b"nosniff"),
            (b"x-frame-options", b"DENY"),
            (b"referrer-policy", b"no-referrer"),
            (b"content-security-policy", b"default-src 'none'; frame-ancestors 'none'"),
            (b"permissions-policy", b"camera=(), microphone=(), geolocation=()"),
        ]
        if IS_PRODUCTION:
            self._headers.append((b"strict-transport-security", b"max-age=31536000; includeSubDomains"))
        self._names = {k for k, _v in self._headers}
        # Strip any inner-app Server banner. NOTE: uvicorn prepends its
        # own `Server: uvicorn` at the socket layer even when the app
        # sets Server (verified on a real socket: `uvicorn, queueless`),
        # so the banner is removed by `--no-server-header` on the launch
        # command (render.yaml startCommand), not here. This strip only
        # guarantees the app itself never adds a conflicting Server.
        self._strip = self._names | {b"server"}

    async def __call__(self, scope, receive, send):
        if scope.get("type") != "http":
            await self.app(scope, receive, send)
            return

        async def send_with_headers(message):
            if message.get("type") == "http.response.start":
                message = dict(message)
                kept = [(k, v) for k, v in message.get("headers") or []
                        if k.lower() not in self._strip]
                if scope.get('path', '').startswith(('/aftercare/', '/auth/', '/patients/', '/rooms', '/operations/', '/care/')) and scope['path'] != '/auth/otp-options':
                    kept = [(k, v) for k, v in kept if k.lower() != b'cache-control']
                    kept.append((b'cache-control', b'no-store' if scope['path'].startswith('/rooms') else b'private, no-store'))
                if operations.enabled() and message.get('status') == 403:
                    kept = [(k,v) for k,v in kept if k.lower() != b'x-operations-policy']
                    kept.append((b'x-operations-policy', b'v2'))
                message["headers"] = kept + list(self._headers)
            await send(message)

        await self.app(scope, receive, send_with_headers)


app.add_middleware(SecurityHeadersMiddleware)


class _SecurityHeadersOuter:
    """Outermost ASGI wrapper (loop11-C real bug): Starlette registers
    @app.exception_handler(Exception) on ServerErrorMiddleware, the
    outermost layer -- so generic-500 responses were generated OUTSIDE
    SecurityHeadersMiddleware and shipped WITHOUT the security header
    set (measured: only date/content-length/content-type). This thin
    wrapper reuses the same header logic around the WHOLE app so even
    ServerErrorMiddleware-generated 500s carry the set exactly once
    (strip-by-name makes the inner pass idempotent). Attribute access
    delegates to the wrapped FastAPI app (dependency_overrides, router,
    docs) so existing consumers of main.app keep working."""

    def __init__(self, app):
        object.__setattr__(self, "_wrapped_app", app)
        object.__setattr__(self, "_inner", SecurityHeadersMiddleware(app))

    def __getattr__(self, name):
        return getattr(object.__getattribute__(self, "_wrapped_app"), name)

    def __setattr__(self, name, value):
        setattr(object.__getattribute__(self, "_wrapped_app"), name, value)

    async def __call__(self, scope, receive, send):
        await self._inner(scope, receive, send)


app = _SecurityHeadersOuter(app)
_app_for_handlers = app._wrapped_app


@app.exception_handler(_BodyTooLarge)
async def body_too_large_handler(request: Request, exc: Exception):
    return JSONResponse(status_code=413, content={"detail": "Request body too large."})


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    # Log server-side with traceback; never leak details/body to the client.
    logger.exception("unhandled error on %s %s", request.method, request.url.path)
    return JSONResponse(status_code=500, content={"detail": "Internal server error."})

from rooms_api import router as rooms_router  # noqa: E402

app.include_router(rooms_router)
app.include_router(care.router)
app.include_router(ticket_stream.router)
app.include_router(aftercare.router)
app.include_router(appointments.router)
app.include_router(presence.router)
app.include_router(accounts.router)
app.include_router(operations.router)
app.post('/auth/logout')(sign_out)


# --------------------------------------------------
# CONSTANTS
# --------------------------------------------------

AVERAGE_CONSULTATION_TIME = 8

PRIORITY_ORDER = {
    "emergency": 1,
    "elderly": 2,
    "pregnant": 2,
    "follow_up": 3,
    "regular": 4
}

ACTIVE_STATUSES = ("waiting", "called", "consulting")
# Loop21-A: one-live-visit-per-phone must span both intake surfaces.
# The rooms reception intake (rooms_api.create_reception_visit) mints
# patients in 'awaiting_assignment', which ACTIVE_STATUSES omits, so
# legacy create/requeue previously handed the same phone a second
# live token while a rooms visit was still awaiting assignment.
# LIVE_STATUSES is the cross-surface live set for phone gates and
# by-phone live preference; ACTIVE_STATUSES keeps its legacy meaning
# for queue/room surfaces.
LIVE_STATUSES = ACTIVE_STATUSES + ("awaiting_assignment",)
TERMINAL_STATUSES = ("completed", "skipped", "cancelled")
PHONE_PATTERN = re.compile(r"^[0-9]{10}$")


def today_start_utc() -> datetime:
    """Naive UTC timestamp for midnight today in the hospital's timezone.

    Patient rows store naive UTC datetimes, so day-scoped queries compare
    against this value instead of relying on the server's local timezone.
    """
    local_now = datetime.now(HOSPITAL_TIMEZONE)
    local_midnight = local_now.replace(hour=0, minute=0, second=0, microsecond=0)
    return local_midnight.astimezone(timezone.utc).replace(tzinfo=None)


def get_patient_or_404(db: Session, patient_id: int) -> Patient:
    # Mirror rooms_api._get_patient_or_404 (ladybug lane): ids beyond
    # SQLite int64 overflow the driver (500 via unhandled handler) before
    # the query can miss; no real row can carry such an id, so 404 directly.
    if not isinstance(patient_id, int) or isinstance(patient_id, bool) or not (-2**63 <= patient_id < 2**63):
        raise HTTPException(status_code=404, detail="Patient not found")
    patient = db.query(Patient).filter(Patient.id == patient_id).first()
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found")
    return patient


def require_status(patient: Patient, allowed: tuple[str, ...], action: str) -> None:
    """Reject state changes that make no sense for the current visit status."""
    if patient.status not in allowed:
        raise HTTPException(
            status_code=409,
            detail=(
                f"Cannot {action} token #{patient.token_number}: "
                f"its status is '{patient.status}'. Allowed: {', '.join(allowed)}."
            ),
        )


def require_today(patient: Patient, action: str) -> None:
    """Loop19-A: reject day-crossing transitions on previous-day visits.

    Every queue/room surface is today-scoped, so a 200 on a yesterday
    waiting/called/consulting row mutates state nobody can see (a
    ghost 'called' that never appears as today's room occupant).
    Previous-day rows are historical/frozen; the one sanctioned
    resurrection path is requeue, which re-stamps the row into today
    (Loop17-B) before transitioning, so it never passes through here.
    """
    if patient.created_at is None or patient.created_at < today_start_utc():
        raise HTTPException(
            status_code=409,
            detail=(
                f"Cannot {action} token #{patient.token_number}: "
                "it belongs to a previous hospital day. "
                "Requeue it to bring it into today's queue."
            ),
        )


def transition_status(
    db: Session,
    patient: Patient,
    allowed: tuple[str, ...],
    new_status: str,
    action: str,
) -> Patient:
    """Validate then atomically flip the visit status via compare-and-set.

    require_status + a plain attribute write has a read-check-write window:
    two simultaneous requests (a double click) can both pass validation and
    both commit. The conditional UPDATE re-checks the allowed statuses at
    write time, so a duplicate either becomes a no-op that returns the
    already-transitioned patient (idempotent success) or is rejected with
    the current state.
    """
    require_status(patient, allowed, action)
    if new_status in TERMINAL_STATUSES or (operations.enabled() and new_status == 'called'):
        # Serialize with self-registration placement, which preserves 'waiting'.
        # Recheck after acquiring the write lock, before closing any assignment.
        db.query(Patient).filter(Patient.id == patient.id).update(
            {Patient.status: Patient.status}, synchronize_session=False)
        db.refresh(patient)
        require_status(patient, allowed, action)
        if new_status == 'called':
            operations.require_unassigned(db, patient.id)

    if new_status in TERMINAL_STATUSES:
        # Loop22-B: a terminal legacy transition (complete/skip/cancel)
        # on a rooms-assigned patient must close its active Assignment
        # in the same transaction -- otherwise the room stays held by
        # an orphan 'active' assignment for a finished visit (rooms
        # events close it via _close_assignment; legacy transitions
        # never touched the assignments table). Close-before-CAS keeps
        # it atomic with the status flip below: if the CAS loses, the
        # whole transaction is still uncommitted and rolls back.
        from models.room_twin import Assignment as _Assignment
        from sqlalchemy import update as _sa_update
        db.execute(
            _sa_update(_Assignment)
            .where(
                _Assignment.patient_id == patient.id,
                _Assignment.status == "active",
            )
            .values(status="closed", closed_at=datetime.now(timezone.utc).replace(tzinfo=None))
        )

    updated = (
        db.query(Patient)
        .filter(
            Patient.id == patient.id,
            Patient.status.in_(allowed),
            Patient.status != new_status,
        )
        .update({"status": new_status}, synchronize_session=False)
    )
    if updated and new_status in ('cancelled', 'skipped') and aftercare.has_plan(db, patient.id):
        db.rollback()
        raise HTTPException(409, 'Finish the planned visit instead.')
    db.commit()
    db.refresh(patient)

    if updated == 0 and patient.status != new_status:
        # Lost a race with a different transition — surface the current state.
        require_status(patient, allowed, action)
    return patient


def save(db: Session, patient: Patient) -> Patient:
    db.commit()
    db.refresh(patient)
    return patient


# --------------------------------------------------
# OTP VERIFICATION
# --------------------------------------------------

OTP_TTL_MINUTES = 5
OTP_RESEND_SECONDS = 30
OTP_MAX_ATTEMPTS = 5
OTP_MAX_PROVIDER_FAILURES = 3

# Explicit local debug bypasses the SMS transport. Never enabled in production.
OTP_DEBUG = os.getenv("OTP_DEBUG", "").strip().lower() in {"true", "1", "yes"}
if IS_PRODUCTION and OTP_DEBUG:
    raise RuntimeError("OTP_DEBUG must be false when APP_ENV=production.")
if OTP_DEBUG:
    logger.warning("OTP_DEBUG is enabled (dev-only, NOT for production): OTP dev_code will be exposed in API responses.")


@dataclass(repr=False)
class OtpChallenge:
    issued_at: datetime
    expires_at: datetime
    code: str | None
    sid: str | None = None
    accepted: bool = False
    checking: bool = False
    attempts: int = 0
    provider_failures: int = 0
    destination: str | None = None


class OtpStore:
    """In-memory one-time-password store with expiry, resend and attempt limits."""

    def __init__(self) -> None:
        self._entries: dict[str, OtpChallenge] = {}
        self._lock = Lock()

    def issue(self, phone: str, managed: bool, destination: str | None = None) -> tuple[OtpChallenge | None, int]:
        """Reserve a generation before contacting a provider, without holding the lock over I/O."""
        now = datetime.now(timezone.utc)
        with self._lock:
            # Opportunistic prune (no background thread): drop expired
            # entries so _entries cannot grow without bound.
            expired = [p for p, e in self._entries.items() if now > e.expires_at]
            for p in expired:
                self._entries.pop(p, None)
            entry = self._entries.get(phone)
            if entry and (now - entry.issued_at).total_seconds() < OTP_RESEND_SECONDS:
                retry_after = OTP_RESEND_SECONDS - int((now - entry.issued_at).total_seconds())
                return None, max(retry_after, 1)

            challenge = OtpChallenge(now, now + timedelta(minutes=OTP_TTL_MINUTES),
                                     None if managed else f"{secrets.randbelow(900000) + 100000}")
            challenge.destination = destination
            self._entries[phone] = challenge
            return challenge, 0

    def accept(self, phone: str, challenge: OtpChallenge, sid: str | None) -> bool:
        with self._lock:
            if self._entries.get(phone) is not challenge or (challenge.code is None) != (sid is not None):
                return False
            challenge.sid = sid
            challenge.accepted = True
            return True

    def verify(self, phone: str, code: str, destination: str | None = None) -> None:
        """Raise HTTPException unless the code matches and is still valid."""
        now = datetime.now(timezone.utc)
        with self._lock:
            entry = self._entries.get(phone)
            if not entry or not entry.accepted or entry.destination != destination:
                raise HTTPException(status_code=400, detail="Request an OTP before verifying.")
            if now > entry.expires_at:
                self._entries.pop(phone, None)
                raise HTTPException(status_code=400, detail="This OTP has expired. Request a new one.")
            if entry.checking:
                raise HTTPException(status_code=429, detail="Verification already in progress")
            if entry.provider_failures >= OTP_MAX_PROVIDER_FAILURES:
                raise HTTPException(503, "Verification unavailable. Request a new OTP.")
            if entry.attempts >= OTP_MAX_ATTEMPTS:
                self._entries.pop(phone, None)
                raise HTTPException(
                    status_code=429,
                    detail="Too many incorrect attempts. Request a new OTP.",
                )
            entry.attempts += 1
            if entry.sid is None:
                if not entry.code or not hmac.compare_digest(entry.code, code):
                    remaining = OTP_MAX_ATTEMPTS - entry.attempts
                    raise HTTPException(400, f"Incorrect OTP. {remaining} attempt(s) remaining.")
                self._entries.pop(phone, None)
                return
            entry.checking = True

        # A resend may replace this challenge while the SDK is waiting for a response.
        try:
            verify_sdk.check(phone, entry.sid, code)
            with self._lock:
                if self._entries.get(phone) is not entry or datetime.now(timezone.utc) > entry.expires_at:
                    raise HTTPException(400, "Verification expired or replaced")
                self._entries.pop(phone, None)
        except HTTPException as exc:
            # Infrastructure errors are not bad codes. Bound retries separately per challenge.
            if exc.status_code in (429, 503):
                with self._lock:
                    entry.attempts -= 1
                    entry.provider_failures += 1
            raise
        finally:
            with self._lock:
                entry.checking = False


def otp_store(scope):
    if engine.dialect.name == 'postgresql':
        return pg_otp.PgOtpStore(scope, OtpChallenge, OTP_TTL_MINUTES, OTP_RESEND_SECONDS,
                                 OTP_MAX_ATTEMPTS, OTP_MAX_PROVIDER_FAILURES)
    return OtpStore()


OTP_STORE = otp_store('sms')


class OtpRequest(BaseModel):
    phone: PatientPhone
    channel: Literal["sms", "whatsapp"] = "sms"


class OtpVerify(BaseModel):
    phone: PatientPhone
    code: str = Field(..., pattern=r"^[0-9]{6}$")


# --------------------------------------------------
# PER-IP OTP THROTTLE
#
# The OTP endpoints are anonymous, so the per-phone limits can be sidestepped
# by rotating phone numbers. Share this window across PostgreSQL workers.
# --------------------------------------------------

def _parse_ip_limit(var_name: str, default: int) -> int:
    raw = os.getenv(var_name, str(default))
    try:
        value = int(raw)
    except (TypeError, ValueError):
        logger.warning(
            "Invalid %s=%r; falling back to %d.", var_name, raw, default,
        )
        return default
    if value < 1:
        logger.warning(
            "Invalid %s=%r; clamped to minimum 1 (0 would block all OTP).",
            var_name, raw,
        )
        return 1
    return value


OTP_REQUEST_IP_LIMIT = _parse_ip_limit("OTP_REQUEST_IP_LIMIT", 10)
OTP_VERIFY_IP_LIMIT = _parse_ip_limit("OTP_VERIFY_IP_LIMIT", 30)
OTP_IP_WINDOW_SECONDS = 600
_ip_hits: dict[str, list[float]] = defaultdict(list)
_ip_lock = Lock()

# Serialises the call-next room-check + dispatch so two simultaneous
# "Call Next" requests cannot both pass the empty-room check and call two
# patients into one room. The room guard itself stays DB-level for the
# "Call Now" path and for multi-process deployments.
_call_next_lock = Lock()

# Loop15-A: serialise the active-visit check + insert in create_patient.
# Two concurrent intakes for the same phone (double-tap / retry storm)
# could both pass the check before either committed, minting two live
# visits for one phone; the token-unique retry cannot see that (tokens
# differ, especially cross-department). Same-process lock matching the
# call-next design; multi-process deploys still need a DB guard.
_patient_intake_lock = Lock()


TRUST_PROXY_HEADERS = os.getenv("TRUST_PROXY_HEADERS", "false").strip().lower() in {"true", "1", "yes"}


def _client_ip(request: Request) -> str:
    # X-Forwarded-For is client-spoofable unless a trusted proxy strips/appends it.
    # Only honour it when TRUST_PROXY_HEADERS=true (Render/Vercel setups that
    # terminate at a trusted edge); otherwise fall back to the socket peer so
    # rotating a spoofed XFF cannot mint a fresh rate-limit bucket per request.
    if TRUST_PROXY_HEADERS:
        forwarded = request.headers.get("x-forwarded-for")
        if forwarded:
            first = forwarded.split(",")[0].strip()
            if first:
                return first
            # Whitespace-only XFF (loop2-C probe): fall through to the
            # socket peer instead of minting a shared '' rate-limit bucket.
    return request.client.host if request.client else "unknown"


def _enforce_ip_rate(request: Request, scope: str, limit: int) -> None:
    key = f"{scope}:{_client_ip(request)}"
    if engine.dialect.name == 'postgresql':
        return pg_otp.throttle(key, limit, OTP_IP_WINDOW_SECONDS)
    now = time.time()
    with _ip_lock:
        # Opportunistic prune of keys whose whole window has elapsed.
        stale = [k for k, stamps in _ip_hits.items() if not any(now - t < OTP_IP_WINDOW_SECONDS for t in stamps)]
        for k in stale:
            del _ip_hits[k]
        recent = [t for t in _ip_hits.get(key, []) if now - t < OTP_IP_WINDOW_SECONDS]
        if len(recent) >= limit:
            retry_after = max(
                1, int(OTP_IP_WINDOW_SECONDS - (now - recent[0])) + 1
            )
            raise HTTPException(
                status_code=429,
                detail="Too many requests from this network. Please try again later.",
                headers={"Retry-After": str(retry_after)},
            )
        recent.append(now)
        _ip_hits[key] = recent



# --------------------------------------------------
# HOME
# --------------------------------------------------

@app.get("/")
def home():
    return {
        "message": "QueueLess API is running",
        "status": "success"
    }


@app.get("/live")
def live():
    """Liveness probe: process up (no database dependency)."""
    return {"status": "ok"}


@app.get("/health")
def health(db: Session = Depends(get_db)):
    """Readiness probe: verifies the API and its database connection.

    Loop15 chunk A: with Postgres frozen (docker pause), pool_pre_ping's
    do_ping blocks unboundedly on the dead socket (faulthandler-verified
    stack: health -> checkout -> _do_ping_w_event), so a /ready request
    thread never returns and uvicorn shutdown waits for it forever
    (SIGTERM hang >40s observed). Bound the probe: run SELECT 1 on a
    daemon worker thread with a 3s join; on timeout answer 503 and let
    the daemon thread die with the process / its own connect timeout
    (database.py sets connect_timeout=5). The probe session is used
    only by the worker -- Sessions are not thread-shared here because
    no other thread touches `db` in this handler."""
    import threading as _threading
    _result = {}

    def _ping():
        # Own session, opened and closed on THIS thread: after a join
        # timeout the request thread proceeds to return 503 while this
        # worker may still be inside do_ping. Sharing `db` (the Depends
        # session) made get_db teardown rollback() race the worker and
        # raise InvalidRequestError -> 500 (loop15, verified in logs).
        _s = None
        try:
            _s = SessionLocal()
            _s.execute(text("SELECT 1"))
            _result["ok"] = True
        except Exception as exc:  # noqa: BLE001 - probe must report, not raise
            _result["error"] = exc
        finally:
            if _s is not None:
                try:
                    _s.rollback()
                except Exception:
                    pass
                _s.close()

    _t = _threading.Thread(target=_ping, name="ready-ping", daemon=True)
    _t.start()
    _t.join(timeout=3)
    if _t.is_alive() or "error" in _result:
        logger.warning("health: database unreachable (probe timeout=%s)", _t.is_alive())
        return JSONResponse(status_code=503, content={"status": "error", "database": "unreachable"})
    return {"status": "ok", "database": "reachable"}


@app.get("/ready")
def ready(db: Session = Depends(get_db)):
    """Alias of /health (readiness); /health kept for legacy/Render."""
    return health(db)


# --------------------------------------------------
# MOBILE OTP VERIFICATION
# --------------------------------------------------

def patient_phone_backup():
    return (email_only() and not OTP_DEBUG and sms_provider() == 'infobip'
            and os.getenv('PATIENT_PHONE_BACKUP') == 'true')


@app.get("/auth/otp-options")
def otp_options():
    if email_only():
        options = {'debug': False, 'prefixes': [], 'email_only': True,
                   'email': not OTP_DEBUG and resend_mail.enabled()}
        if patient_phone_backup():
            options.update(email_only=False, phone_backup=True, prefixes=sms_prefixes())
            if options['prefixes'] and infobip_trial.trial_mode():
                options['sms_trial'] = True
            if whatsapp := whatsapp_cloud.prefixes():
                options['whatsapp'] = whatsapp
        return JSONResponse(options, headers={'Cache-Control': 'no-store'})
    # Health/capability probe needs neither a patient identifier nor a paid SMS.
    prefixes = verify_sdk.prefixes() if sms_provider() == "twilio" and verify_sdk.enabled() else sms_prefixes()
    options = {"debug": OTP_DEBUG, "prefixes": [] if OTP_DEBUG else prefixes}
    if not OTP_DEBUG:
        if prefixes and sms_provider() == 'infobip' and infobip_trial.trial_mode():
            options['sms_trial'] = True
        if whatsapp := whatsapp_cloud.prefixes():
            options["whatsapp"] = whatsapp
        if config := firebase_web():
            options["firebase"] = config
        if resend_mail.enabled():
            options["email"] = True
    return JSONResponse(options, headers={"Cache-Control": "no-store"})


def firebase_web():
    project = os.getenv("FIREBASE_PROJECT_ID", "").strip()
    key = os.getenv("FIREBASE_WEB_API_KEY", "").strip()
    app_id = os.getenv("FIREBASE_WEB_APP_ID", "").strip()
    if key and app_id and project and (regions := firebase_phone.prefixes()):
        return {"apiKey": key, "appId": app_id, "projectId": project,
                "authDomain": f"{project}.firebaseapp.com", "prefixes": regions}
    return None


@app.post("/auth/request-otp")
def request_otp(payload: OtpRequest, request: Request):
    if email_only() and not patient_phone_backup():
        raise HTTPException(410, 'Use email sign-in')
    _enforce_ip_rate(request, "otp-request", OTP_REQUEST_IP_LIMIT)
    whatsapp = payload.channel == "whatsapp"
    managed = not OTP_DEBUG and not whatsapp and sms_provider() == "twilio" and verify_sdk.enabled()
    if whatsapp and OTP_DEBUG:
        raise HTTPException(503, "WhatsApp unavailable")
    if not OTP_DEBUG:
        destination = verify_sdk.mobile_destination(payload.phone)
        if whatsapp and not destination.startswith(tuple(whatsapp_cloud.prefixes())):
            raise HTTPException(503, "WhatsApp unavailable")
        if not whatsapp and sms_provider() == 'infobip' and infobip_trial.trial_mode():
            trial = infobip_trial.recipients(check_quota=False)
            if trial and destination not in trial:
                # No message attempted: do not create a challenge or block a manual backup channel.
                raise HTTPException(503, detail='SMS_TRIAL_RESTRICTED')
    challenge, retry_after = OTP_STORE.issue(payload.phone, managed)

    if challenge is None:
        raise HTTPException(
            status_code=429,
            detail=f"Please wait {retry_after}s before requesting another OTP.",
            headers={"Retry-After": str(retry_after)},
        )

    sid = verify_sdk.start(payload.phone) if managed else None
    send = whatsapp_cloud.send if whatsapp else send_sms
    if not managed and not OTP_DEBUG and (not challenge.code or not send(payload.phone, challenge.code)):
        raise HTTPException(status_code=503, detail="SMS unavailable", headers={"Retry-After": str(OTP_RESEND_SECONDS)})
    if not OTP_STORE.accept(payload.phone, challenge, sid):
        raise HTTPException(status_code=503, detail="SMS unavailable", headers={"Retry-After": str(OTP_RESEND_SECONDS)})

    return {
        "delivery": "debug" if OTP_DEBUG else payload.channel,
        "message": "OTP issued locally." if OTP_DEBUG else "Message accepted for delivery.",
        "expires_in_seconds": OTP_TTL_MINUTES * 60,
        "dev_code": challenge.code if OTP_DEBUG else None,
    }


@app.post("/auth/verify-otp")
def verify_otp(payload: OtpVerify, request: Request):
    if email_only() and not patient_phone_backup():
        raise HTTPException(410, 'Use email sign-in')
    _enforce_ip_rate(request, "otp-verify", OTP_VERIFY_IP_LIMIT)
    OTP_STORE.verify(payload.phone, payload.code)
    return _patient_session(payload.phone)


class FirebaseSignIn(BaseModel):
    phone: PatientPhone
    id_token: str = Field(min_length=32, max_length=8192)


@app.post("/auth/firebase")
def firebase_sign_in(payload: FirebaseSignIn, request: Request):
    if email_only():
        raise HTTPException(410, 'Use email sign-in')
    _enforce_ip_rate(request, "otp-verify", OTP_VERIFY_IP_LIMIT)
    config = firebase_web()
    if OTP_DEBUG or not config:
        raise HTTPException(503, "Firebase unavailable")
    destination = verify_sdk.mobile_destination(payload.phone)
    if not destination.startswith(tuple(config["prefixes"])):
        raise HTTPException(400, "Unsupported region")
    firebase_phone.verify(payload.phone, payload.id_token)
    return _patient_session(payload.phone)


EMAIL_STORE = otp_store('email')
EMAIL_LOGIN_STORE = otp_store('email-login')


def _link_owner(claims):
    if email_only():
        raise HTTPException(410, 'Use email sign-in')
    if not claims.get('phone_verified') or datetime.now(timezone.utc).timestamp() - claims['iat'] > 900:
        raise HTTPException(403, 'Verify your phone again before linking an email')
    return claims['phone']


def _email_key(phone):
    return pg_otp.digest('patient-email-owner', phone)


def _email_binding(phone, email):
    return pg_otp.digest('patient-email-address', phone, email)


class EmailRequest(BaseModel):
    email: EmailStr


class EmailVerify(EmailRequest):
    code: str = Field(pattern=r"^[0-9]{6}$")


@app.post("/auth/email/request")
def request_email(payload: EmailRequest, request: Request, claims: dict = Depends(require_patient_token)):
    _enforce_ip_rate(request, "email-request", OTP_REQUEST_IP_LIMIT)
    if OTP_DEBUG or not resend_mail.enabled():
        raise HTTPException(503, "Email unavailable")
    phone = _link_owner(claims)
    challenge, retry = EMAIL_STORE.issue(phone, False, _email_binding(phone, payload.email))
    if not challenge:
        raise HTTPException(429, "Please wait", headers={"Retry-After": str(retry)})
    if not challenge.code or not resend_mail.send(payload.email, challenge.code) or not EMAIL_STORE.accept(phone, challenge, None):
        raise HTTPException(503, "Email unavailable")
    return {"delivery": "email", "expires_in_seconds": OTP_TTL_MINUTES * 60}


@app.post("/auth/email/verify")
def verify_email(payload: EmailVerify, request: Request, claims: dict = Depends(require_patient_token),
                 db: Session = Depends(get_db)):
    _enforce_ip_rate(request, "email-verify", OTP_VERIFY_IP_LIMIT)
    phone = _link_owner(claims)
    if OTP_DEBUG or not resend_mail.enabled():
        raise HTTPException(503, 'Email unavailable')
    binding = _email_binding(phone, payload.email)
    EMAIL_STORE.verify(phone, payload.code, binding)
    db.merge(pg_otp.PatientEmailLink(key=_email_key(phone), binding=binding, generation=secrets.token_hex(16)))
    db.commit()
    return {"email_verified": True}


class EmailLogin(EmailRequest):
    phone: PatientPhone | None = None


class EmailLoginProof(EmailLogin):
    code: str = Field(pattern=r'^[0-9]{6}$')


def _login_owner(db, payload):
    if email_only():
        if payload.phone is not None:
            raise HTTPException(422, 'Use email only')
        if OTP_DEBUG or not resend_mail.enabled():
            raise HTTPException(503, 'Email unavailable')
        owner = mailbox_owner(payload.email)
        return owner, pg_otp.digest('email-only-login', owner)
    if not payload.phone:
        raise HTTPException(422, 'Missing account identifier')
    return payload.phone, _linked_destination(db, payload)


def _linked_destination(db, payload):
    if OTP_DEBUG or not resend_mail.enabled():
        raise HTTPException(503, 'Email unavailable')
    link = db.get(pg_otp.PatientEmailLink, _email_key(payload.phone))
    if link and hmac.compare_digest(link.binding, _email_binding(payload.phone, payload.email)):
        return link.generation
    return None


@app.post('/auth/email/login/request')
def request_email_login(payload: EmailLogin, request: Request, db: Session = Depends(get_db)):
    _enforce_ip_rate(request, 'email-login-request', OTP_REQUEST_IP_LIMIT)
    owner, destination = _login_owner(db, payload)
    db.close()  # never hold a connection across the provider call
    result = {'delivery': 'email', 'expires_in_seconds': OTP_TTL_MINUTES * 60}
    # Unmatched pairs get the same cooldown, but can never displace a real OTP.
    key = owner if destination else _email_binding(payload.phone, payload.email)
    challenge, retry = EMAIL_LOGIN_STORE.issue(key, False, destination)
    if not challenge:
        raise HTTPException(429, 'Please wait', headers={'Retry-After': str(retry)})
    if not destination:
        return result
    if (not challenge.code or not resend_mail.send(payload.email, challenge.code)
            or not EMAIL_LOGIN_STORE.accept(owner, challenge, None)):
        raise HTTPException(503, 'Email unavailable', headers={'Retry-After': str(OTP_RESEND_SECONDS)})
    return result


@app.post('/auth/email/login/verify')
def verify_email_login(payload: EmailLoginProof, request: Request, db: Session = Depends(get_db)):
    _enforce_ip_rate(request, 'email-login-verify', OTP_VERIFY_IP_LIMIT)
    owner, destination = _login_owner(db, payload)
    if not destination:
        raise HTTPException(400, 'Request an OTP before verifying.')
    EMAIL_LOGIN_STORE.verify(owner, payload.code, destination)
    return _patient_session(owner, phone_verified=False)


def _patient_session(phone: str, *, phone_verified: bool = True):
    # This token is the patient's session: it unlocks registration, queue
    # lookups, and self-service cancellation for this mobile number only.
    patient_token = create_token(
        kind="patient", subject=phone, phone=phone, phone_verified=phone_verified
    )
    return {
        "verified": True,
        "phone": phone,
        "patient_token": patient_token,
    }


@app.exception_handler(RequestValidationError)
async def validation_error(request: Request, exc: RequestValidationError):
    if request.url.path.rstrip('/').endswith(('/auth/staff-login', '/auth/staff-verify')):
        return JSONResponse({'detail': 'Invalid sign-in request.'}, status_code=422)
    return await request_validation_exception_handler(request, exc)


class StaffLoginRequest(BaseModel):
    portal: Literal['admin', 'staff', 'hospital'] | None = None
    employee_code: str = Field(..., min_length=4, max_length=40)
    pin: str = Field(..., pattern=r"^[0-9]{4,8}$")


@app.post("/auth/staff-login")
def staff_login(payload: StaffLoginRequest, db: Session = Depends(get_db)):
    """Employee-code + PIN login for the admin, hospital and staff portals."""
    code = payload.employee_code.strip().upper()
    check_login_rate_limit(code)

    row = (db.query(User, accounts.PortalAccess.revision)
           .outerjoin(accounts.PortalAccess, accounts.PortalAccess.user_id == User.id)
           .filter(User.employee_code == code, User.is_active.is_(True)).first())
    user, revision = row if row else (None, 0)
    if engine.dialect.name == 'postgresql':
        if user:
            db.expunge(user)
        db.rollback()  # return the checkout before PIN hashing and the separate limit transaction

    if not user or not verify_pin(payload.pin, user.pin_hash):
        record_login_failure(code)
        raise HTTPException(status_code=401, detail="Invalid employee code or PIN.")

    reset_login_attempts(code)
    if payload.portal and payload.portal != user.role:
        return JSONResponse({'role': user.role}, status_code=403)
    factor = staff_mfa.factor_for(code, user.role, db, user.id)
    if factor:
        return staff_mfa.begin(db, user, revision or 0, factor, firebase_web() if factor.method == 'firebase' else None)
    return _staff_session(user, revision or 0, None)


@app.post('/auth/staff-verify')
def verify_staff(payload: staff_mfa.Proof, db: Session = Depends(get_db)):
    return _staff_session(*staff_mfa.finish(db, payload))


def _staff_session(user, revision, factor_tag):
    token = create_token(
        kind="staff", subject=str(user.id), role=user.role, name=user.name, revision=revision,
        factor_tag=factor_tag
    )
    return {
        "access_token": token,
        "token_type": "bearer",
        "role": user.role,
        "name": user.name,
        "employee_code": user.employee_code,
    }


# --------------------------------------------------
# DEPARTMENTS & DOCTORS
# --------------------------------------------------

@app.get("/departments", response_model=list[DepartmentOut])
def get_departments(db: Session = Depends(get_db)):
    return db.query(Department).filter(Department.is_active == True).all()


import doctor_state


@app.get("/doctors")
def get_doctors(db: Session = Depends(get_db)):
    doctors = (
        db.query(Doctor, Department)
        .outerjoin(Department, Department.id == Doctor.department_id)
        .all()
    )
    return [
        {
            "id": doc.id,
            "name": doc.name,
            "specialization": doc.specialization,
            "room_number": doc.room_number,
            "is_available": doc.is_available,
            "availability_version": doc.availability_version,
            "department_id": doc.department_id,
            "department_name": dept.name if dept else None,
            "department_code": dept.code if dept else None,
        }
        for doc, dept in doctors
    ]


@app.put("/doctors/{doctor_id}/availability")
def set_doctor_availability(
    doctor_id: int,
    payload: doctor_state.Availability,
    db: Session = Depends(get_db),
    claims: dict = Depends(require_role("staff", "hospital", "admin")),
):
    doctor = doctor_state.lookup(db, doctor_id)
    result = doctor_state.set_available(db, claims, doctor, payload)
    db.commit()
    return result


@app.put("/doctors/{doctor_id}/toggle-availability")
def toggle_doctor_availability(
    doctor_id: int,
    db: Session = Depends(get_db),
    claims: dict = Depends(require_role("staff", "hospital", "admin")),
):
    if operations.enabled():
        raise HTTPException(410, "Use the versioned availability endpoint.")
    doctor = doctor_state.lookup(db, doctor_id)
    doctor_state.set_available(db, claims, doctor, doctor_state.Availability(
        is_available=not doctor.is_available, expected_version=doctor.availability_version,
    ))
    db.commit()
    db.refresh(doctor)
    return doctor


def _has_control_chars(value: str) -> bool:
    return any(ord(c) < 32 or ord(c) == 127 for c in value)


# --------------------------------------------------
# CREATE PATIENT
# --------------------------------------------------

@app.post("/patients", status_code=201)
def create_patient(
    patient: PatientCreate,
    claims: dict = Depends(require_patient_token),
    db: Session = Depends(get_db)
):
    with _patient_intake_lock:
        return _create_patient_locked(patient, claims, db)


def _create_patient_locked(patient, claims, db):
    if email_only():
        owner = claims.get("phone", "")
        phone_owner = patient_phone_backup() and claims.get('phone_verified') is True
        if not isinstance(owner, str) or not owner or not (owner.startswith("em_") or phone_owner):
            raise HTTPException(403, "Sign in with email before registering.")
        # Existing clients can still send the account key, but cannot select another owner.
        if patient.phone is None:
            patient = patient.model_copy(update={"phone": owner})
    if claims.get("phone") != patient.phone:
        raise HTTPException(
            status_code=403,
            detail="This OTP session belongs to a different account.",
        )
    dept_code = patient.department.value.lower() if hasattr(patient.department, "value") else str(patient.department).lower()

    department = (
        db.query(Department)
        .filter(Department.code == dept_code, Department.is_active == True)
        .first()
    )
    if department is None:
        raise HTTPException(
            status_code=422,
            detail=f"Department '{dept_code}' is not available for registration.",
        )

    name = patient.name.strip()
    if not name:
        raise HTTPException(status_code=422, detail="Patient name cannot be empty.")
    # Loop5-C: mirror rooms_api's control-char guard (rooms_api.py create_room):
    # names/symptoms carrying C0 controls (incl. tab/newline/NUL) or DEL create
    # garbage rows that break CSV/log rendering downstream. Tab inside a name
    # is rejected here (stricter than rooms names) because legacy patient names
    # never legitimately contain controls; symptoms get the same guard below.
    if any(ord(c) < 32 or ord(c) == 127 for c in name):
        raise HTTPException(status_code=422, detail="Patient name cannot contain control characters.")
    if patient.symptoms and any(ord(c) < 32 or ord(c) == 127 for c in patient.symptoms):
        raise HTTPException(status_code=422, detail="Symptoms cannot contain control characters.")
    if not 1 <= patient.age <= 120:
        raise HTTPException(status_code=422, detail="Age must be between 1 and 120.")

    from database import phone_intake_lock
    from schemas.patient import check_family_intake

    # Token allocation + insert retry on the unique backstop
    # (uq_patients_dept_day_token): two concurrent intakes may read the
    # same max; the loser's commit raises IntegrityError, we rollback,
    # recompute max+1 (now including the winner) and retry a few times.
    # Exhaustion is a clean 409, never a 500.
    from sqlalchemy.exc import IntegrityError as _IntegrityError, OperationalError as _OperationalError
    _created = datetime.now(timezone.utc).replace(tzinfo=None)
    _token_day = _ict_day_of_created(_created)
    new_patient = None
    for _attempt in range(40):  # Loop2: widened from 12 for the locked-retry path below; token-race exhaustion still ends in a clean 409
        # Rollback releases PostgreSQL's transaction lock, so lock and check anew.
        with phone_intake_lock(db, patient.phone):
            check_family_intake(_family_visits(db, patient.phone), name, patient.age, patient.additional_member)
            last_patient = (
                db.query(Patient)
                .filter(
                    Patient.department == dept_code,
                    Patient.created_at >= today_start_utc()
                )
                .order_by(Patient.token_number.desc())
                .first()
            )
            next_token = care.next_number(db, dept_code, today_start_utc(), last_patient.token_number if last_patient else 0)
            new_patient = Patient(
                name=name,
                age=patient.age,
                phone=patient.phone,
                department=dept_code,
                token_number=next_token,
                token_day=_token_day,
                status="waiting",
                symptoms=(patient.symptoms or "").strip() or None,
                priority="regular",
                created_at=_created,
            )
            db.add(new_patient)
            try:
                db.commit()
                break
            except _IntegrityError as _exc:
                db.rollback()
                if not _is_token_violation(_exc):
                    raise
                new_patient = None
                time.sleep(0.02 * (_attempt + 1))
                continue
            except _OperationalError as _exc:
                # Loop2 storm regression: under a 200-intake/20-thread burst the
                # SQLite writer lock can outlast busy_timeout (5s) and surface as
                # OperationalError("database is locked") at COMMIT -- previously
                # uncaught here, so it escaped as a 500. Same contention class as
                # the token-unique race above: rollback and retry the max+1
                # allocation; exhaustion stays a clean 409, never a 500.
                db.rollback()
                if "locked" not in str(_exc).lower() and "busy" not in str(_exc).lower():
                    raise
                new_patient = None
                time.sleep(min(0.05 * (_attempt + 1), 0.5))
                continue
    if new_patient is None:
        raise HTTPException(status_code=409, detail="Token allocation is contended; please retry.")
    db.refresh(new_patient)

    return new_patient


# --------------------------------------------------
# PUBLIC OPD STATUS (FROM DATABASE)
# --------------------------------------------------

@app.get("/opds")
def get_opd_status(db: Session = Depends(get_db)):
    """Public OPD snapshot.

    Every patient client polls this endpoint, so it issues a fixed handful of
    aggregate queries instead of four queries per department.
    """
    active_departments = (
        db.query(Department)
        .filter(Department.is_active == True)
        .order_by(Department.id.asc())
        .all()
    )

    if not active_departments:
        return []

    dept_codes = [dept.code.lower() for dept in active_departments]
    dept_ids = [dept.id for dept in active_departments]
    start_of_day = today_start_utc()

    waiting_by_dept = dict(
        db.query(Patient.department, func.count(Patient.id))
        .filter(
            Patient.department.in_(dept_codes),
            Patient.status == "waiting",
            Patient.created_at >= start_of_day
        )
        .group_by(Patient.department)
        .all()
    )

    # "consulting" sorts after "called", so desc() surfaces the patient in the
    # room ahead of one who has only been announced.
    from models.room_twin import Assignment, Room
    active_by_dept: dict[str, int] = {}
    room_calls: dict[str, list[dict]] = {}
    for dept_code, token_number, assigned_room in (
        db.query(Patient.department, Patient.token_number, Room.code)
        .outerjoin(Assignment, (Assignment.patient_id == Patient.id) & (Assignment.status == 'active'))
        .outerjoin(Room, Room.id == Assignment.room_id)
        .filter(
            Patient.department.in_(dept_codes),
            Patient.status.in_(["called", "consulting"]),
            Patient.created_at >= start_of_day
        )
        .order_by(Patient.status.desc(), Patient.token_number.desc())
        .all()
    ):
        active_by_dept.setdefault(dept_code, token_number)
        if assigned_room and re.fullmatch(r'[pP][0-9]{3}', assigned_room) and token_number and token_number > 0:
            room_calls.setdefault(dept_code, []).append({'room': assigned_room.upper(), 'token': token_number})

    doctors_by_id = {
        doctor.id: doctor
        for doctor in db.query(Doctor)
        .filter(Doctor.department_id.in_(dept_ids))
        .all()
    }

    schedules_by_dept = {
        schedule.department_id: schedule
        for schedule in db.query(OPDSchedule)
        .filter(
            OPDSchedule.department_id.in_(dept_ids),
            OPDSchedule.is_active == True
        )
        .all()
    }

    status_labels = {
        "break": "Doctor on Break",
        "busy": "Busy",
        "available": "Available"
    }

    result = []

    for dept in active_departments:
        dept_code = dept.code.lower()

        schedule = schedules_by_dept.get(dept.id)
        doctor = doctors_by_id.get(schedule.doctor_id) if schedule else None
        if doctor is None:
            doctor = next(
                (doc for doc in doctors_by_id.values() if doc.department_id == dept.id),
                None
            )

        waiting_count = waiting_by_dept.get(dept_code, 0)
        current_token = active_by_dept.get(dept_code)
        estimated_wait = waiting_count * AVERAGE_CONSULTATION_TIME

        if doctor and not doctor.is_available:
            status_code = "break"
        elif waiting_count >= 15:
            status_code = "busy"
        else:
            status_code = "available"

        result.append({
            "department": dept.name,
            "code": dept.code,
            "doctor": doctor.name if doctor else "Attending Specialist",
            "room": doctor.room_number if doctor else "OPD",
            "timing": schedule.timing if schedule else "9 AM - 5 PM",
            "status": status_labels[status_code],
            "status_code": status_code,
            "waiting": waiting_count,
            "wait_time": "No wait" if estimated_wait == 0 else f"{estimated_wait} min",
            "wait_minutes": estimated_wait,
            "current_token": current_token,
            "room_calls": room_calls.get(dept_code, []),
        })

    return result


# --------------------------------------------------
# GET ALL PATIENTS
# --------------------------------------------------

@app.get("/patients")
def get_patients(
    department: str | None = None,
    status: str | None = None,
    today: bool = False,
    limit: int | None = Query(None, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    claims: dict = Depends(require_role("staff", "admin")),
):
    if operations.enabled():
        operations.require_any(db, claims, 'queue', 'intake', 'dispatch', 'priority', 'doctor')
        if department:
            operations.require_department(db, claims, department)
        department = operations.department_code(db, claims)
    # BUILD7 pagination (coordinator-approved BUILD5/6 proposal):
    # no limit -> today's behavior byte-identical (plain list, no
    # count query). With limit -> cut AFTER the existing Python sort
    # below; patients_total only when the cut truly truncates.

    # BUILD6 compact: columns-only fetch instead of ORM entity
    # materialization (6521.9ms vs 867.1ms at 200k rows, BUILD5).
    # Shape/sort/filters preserved exactly (pinned by
    # test_realistic_patients_compact_pin): every Patient column is
    # selected and returned as a plain dict so FastAPI serializes the
    # same JSON without hydrating entities.
    _cols = [c for c in Patient.__table__.columns]
    query = db.query(*_cols)

    if today:
        query = query.filter(Patient.created_at >= today_start_utc())

    if department:
        query = query.filter(
            Patient.department == department.strip().lower()  # Loop9-D: stored codes are stripped at creation
        )

    if status:
        status = status.strip().lower()  # Loop10-A: statuses are stored lowercase vocab
        query = query.filter(
            Patient.status == status
        )

    if limit is not None:
        # BUILD8 pushdown: ORDER BY + LIMIT/OFFSET in SQL, mirroring
        # the Python sort exactly (waiting: priority CASE, token;
        # else token) with id as deterministic tiebreak for equal
        # (priority,token) across departments (pinned by
        # test_realistic_patients_order_pin). Count query only here:
        # the no-limit path below stays byte-identical to BUILD7.
        if status == "waiting":
            from sqlalchemy import case as _case
            _prio = _case(
                (Patient.priority == "emergency", 1),
                (Patient.priority.in_(("elderly", "pregnant")), 2),
                (Patient.priority == "follow_up", 3),
                else_=4,
            )
            query = query.order_by(_prio.asc(), Patient.token_number.asc(), Patient.id.asc())
        else:
            query = query.order_by(Patient.token_number.asc(), Patient.id.asc())
        total = query.count()
        page = [dict(r._mapping) for r in query.limit(limit).offset(offset).all()]
        if total > offset + len(page) or offset > 0:
            return {"patients": page, "patients_total": total}
        return page

    rows = [dict(r._mapping) for r in query.all()]

    # If filtering for waiting patients, sort priority-aware
    if status == "waiting":
        rows.sort(
            key=lambda p: (
                PRIORITY_ORDER.get(p["priority"], 4),
                p["token_number"]
            )
        )
    else:
        rows.sort(key=lambda p: p["token_number"])

    return rows


# --------------------------------------------------
# FIND PATIENT BY PHONE
# --------------------------------------------------

def _family_visits(db, phone):
    start = today_start_utc()
    return (
        db.query(Patient)
        .filter(
            Patient.phone == phone,
            Patient.status.in_(LIVE_STATUSES),
            Patient.created_at >= start,
            Patient.created_at < start + timedelta(days=1),
        )
        .order_by(Patient.id.desc())
        .all()
    )


@app.get("/patients/mine/active")
def my_active_visits(claims: dict = Depends(require_patient_token), db: Session = Depends(get_db)):
    fields = ("id", "name", "age", "department", "status", "token_number")
    return [{field: getattr(row, field) for field in fields} for row in _family_visits(db, claims["phone"])]


@app.get("/patients/mine/history")
def my_visit_history(claims: dict = Depends(require_patient_token), db: Session = Depends(get_db)):
    """Recent inactive tickets for the verified account, never a queue or door grant."""
    start = today_start_utc()
    rows = (db.query(Patient.id, Patient.name, Patient.department, Patient.token_number,
                     Patient.status, Patient.created_at)
            .filter(Patient.phone == claims['phone'], aftercare._retained(),
                    Patient.created_at < start + timedelta(days=1),
                    (Patient.created_at < start) | Patient.status.notin_(LIVE_STATUSES))
            .order_by(Patient.created_at.desc(), Patient.id.desc()).limit(20).all())
    return [dict(id=row.id, name=row.name, department=row.department, token_number=row.token_number,
                 status='expired' if row.status in LIVE_STATUSES else row.status,
                 created_at=row.created_at.replace(tzinfo=timezone.utc).isoformat()) for row in rows]


@app.get("/patients/by-phone/{phone}")
def get_patient_by_phone(
    phone: PatientPhone,
    claims: dict | None = Depends(optional_access_token),
    db: Session = Depends(get_db)
):

    if email_only():
        raise HTTPException(410, "Sign in with email and use /patients/mine/active.")
    # Prefer a visit that is still live over historical records. "Live" means
    # today's hospital day — a stuck waiting/called row from a previous day
    # must not hijack the patient's session or block a new registration.
    patient = (
        db.query(Patient)
        .filter(
            Patient.phone == phone,
            Patient.status.in_(LIVE_STATUSES),
            Patient.created_at >= today_start_utc(),
        )
        .order_by(Patient.id.desc())
        .first()
    )

    if not patient:
        patient = (
            db.query(Patient)
            .filter(Patient.phone == phone)
            .order_by(Patient.id.desc())
            .first()
        )

    if not patient:
        raise HTTPException(
            status_code=404,
            detail="No patient found with this mobile number"
        )

    # Full records require an OTP-verified session for this number (or staff
    # credentials); anonymous callers only learn that a record exists.
    if claims_may_access(claims, patient):
        operations.visit_scope(db, claims, patient)
        return patient

    return {"id": patient.id, "requires_verification": True, "phone": phone}


# --------------------------------------------------
# GET SINGLE PATIENT
# --------------------------------------------------

@app.get("/patients/{patient_id}")
def get_patient(
    patient_id: int,
    claims: dict = Depends(require_patient_or_role("staff", "admin")),
    db: Session = Depends(get_db)
):
    if operations.enabled() and claims.get('kind') == 'staff':
        operations.visit_scope(db, claims, get_patient_or_404(db, patient_id))

    # Via get_patient_or_404 so >int64 route ids 404 cleanly instead of
    # overflowing the SQLite driver (500) on a direct id query.
    patient = get_patient_or_404(db, patient_id)

    if not claims_may_access(claims, patient):
        raise HTTPException(status_code=403, detail="This record belongs to a different patient.")

    return patient


# --------------------------------------------------
# CALL SPECIFIC PATIENT
# --------------------------------------------------

@app.patch("/patients/{patient_id}/priority")
def update_patient_priority(
    patient_id: int,
    change: PriorityUpdate,
    claims: dict = Depends(require_role("staff")),
    db: Session = Depends(get_db),
):
    if operations.enabled():
        operations.visit_scope(db, claims, get_patient_or_404(db, patient_id), 'priority')
    start = today_start_utc()
    # Check eligibility and the staff member's snapshot in the same write.
    updated = db.query(Patient).filter(
        Patient.id == patient_id,
        Patient.status == "waiting",
        Patient.created_at >= start,
        Patient.created_at < start + timedelta(days=1),
        Patient.priority == change.expected_priority.value,
    ).update({Patient.priority: change.priority.value}, synchronize_session=False)
    if not updated:
        db.rollback()
        if db.query(Patient.id).filter(Patient.id == patient_id).first() is None:
            raise HTTPException(status_code=404, detail="Patient not found.")
        raise HTTPException(status_code=409, detail="Queue entry changed or not waiting today. Refresh and retry.")
    db.commit()
    logger.info(
        "priority update staff_id=%s patient_id=%s from=%s to=%s",
        claims["sub"], patient_id, change.expected_priority.value, change.priority.value,
    )
    return {"priority": change.priority.value}


@app.put("/patients/{patient_id}/call", dependencies=[Depends(require_role("staff", "admin"))])
def call_patient(
    patient_id: int,
    db: Session = Depends(get_db),
    claims: dict = Depends(require_role("staff", "admin")),
):
    if operations.enabled():
        operations.visit_scope(db, claims, get_patient_or_404(db, patient_id), 'queue')
        operations.require_unassigned(db, patient_id)
    # Race fix (test_race_queue.py, PG+SQLite): the room-owner check +
    # transition below interleave across concurrent "Call Now" requests for
    # *different* patients - CAS only guards the patient's own row, so both
    # passed the empty-room check and both entered one room. Serialise with
    # the same lock call-next uses. Multi-process deploys still need a DB
    # partial-unique(room) guard; this matches the existing call-next design.
    with _call_next_lock:
        return _call_patient_locked(patient_id, db)


def _call_patient_locked(patient_id: int, db: Session):

    patient = get_patient_or_404(db, patient_id)
    require_today(patient, "call")
    require_status(patient, ("waiting", "called"), "call")

    # Only one patient may occupy the consultation room at a time. Room state
    # is day-scoped: a stuck called/consulting row from a previous hospital
    # day is historical and must not block today's queue.
    room_owner = (
        db.query(Patient)
        .filter(
            Patient.department == patient.department,
            Patient.status.in_(("called", "consulting")),
            Patient.created_at >= today_start_utc(),
            Patient.id != patient.id
        )
        .first()
    )

    if room_owner:
        raise HTTPException(
            status_code=409,
            detail=(
                f"Token #{room_owner.token_number} is still in the room. "
                "Complete or skip that visit first."
            )
        )

    return transition_status(db, patient, ("waiting", "called"), "called", "call")


# --------------------------------------------------
# START CONSULTATION
# --------------------------------------------------

@app.put("/patients/{patient_id}/consult", dependencies=[Depends(require_role("staff", "admin"))])
def consult_patient(
    patient_id: int,
    db: Session = Depends(get_db),
    claims: dict = Depends(require_role("staff", "admin")),
):
    if operations.enabled():
        operations.visit_scope(db, claims, get_patient_or_404(db, patient_id), 'doctor')
        operations.require_unassigned(db, patient_id)

    patient = get_patient_or_404(db, patient_id)
    require_today(patient, "start a consultation for")
    return transition_status(
        db, patient, ("called", "consulting"), "consulting", "start a consultation for"
    )

# --------------------------------------------------
# COMPLETE CONSULTATION
# --------------------------------------------------

@app.put("/patients/{patient_id}/complete", dependencies=[Depends(require_role("staff", "admin"))])
def complete_patient(
    patient_id: int,
    db: Session = Depends(get_db),
    claims: dict = Depends(require_role("staff", "admin")),
):
    if operations.enabled():
        operations.visit_scope(db, claims, get_patient_or_404(db, patient_id), 'doctor')
        operations.require_unassigned(db, patient_id)

    patient = get_patient_or_404(db, patient_id)
    require_today(patient, "complete")
    from models.room_twin import ClinicalStep
    if db.query(ClinicalStep).filter_by(patient_id=patient.id, status="pending").first():
        raise HTTPException(409, "Pending clinical orders.")
    if claims.get('role') != 'staff':
        operations.deny()
    if operations.enabled():
        operations.audit(db, claims, 'visit.complete', patient.id)
    return transition_status(db, patient, ("consulting",), "completed", "complete")


# --------------------------------------------------
# SKIP PATIENT
# --------------------------------------------------

@app.put("/patients/{patient_id}/skip", dependencies=[Depends(require_role("staff", "admin"))])
def skip_patient(
    patient_id: int,
    db: Session = Depends(get_db),
    claims: dict = Depends(require_role("staff", "admin")),
):
    if operations.enabled():
        operations.visit_scope(db, claims, get_patient_or_404(db, patient_id), 'queue')
        operations.require_unassigned(db, patient_id)

    patient = get_patient_or_404(db, patient_id)
    require_today(patient, "skip")
    return transition_status(
        db, patient, ("waiting", "called", "consulting"), "skipped", "skip"
    )


# --------------------------------------------------
# CANCEL PATIENT VISIT
# --------------------------------------------------

@app.put("/patients/{patient_id}/cancel")
def cancel_patient(
    patient_id: int,
    claims: dict = Depends(require_patient_or_role("staff", "admin")),
    db: Session = Depends(get_db)
):
    if operations.enabled() and claims.get('kind') == 'staff':
        operations.visit_scope(db, claims, get_patient_or_404(db, patient_id), 'intake')

    patient = get_patient_or_404(db, patient_id)
    if not claims_may_access(claims, patient):
        raise HTTPException(status_code=403, detail="This record belongs to a different patient.")
    require_today(patient, "cancel")
    return transition_status(db, patient, ("waiting", "called"), "cancelled", "cancel")


# --------------------------------------------------
# REQUEUE A SKIPPED / CANCELLED VISIT
# --------------------------------------------------

@app.put("/patients/{patient_id}/requeue", dependencies=[Depends(require_role("staff", "admin"))])
def requeue_patient(
    patient_id: int,
    db: Session = Depends(get_db),
    claims: dict = Depends(require_role("staff", "admin")),
):
    if operations.enabled():
        operations.visit_scope(db, claims, get_patient_or_404(db, patient_id), 'queue')
        operations.require_unassigned(db, patient_id)
    # Intake lock serialises the cross-day token re-allocation below
    # against concurrent registrations allocating the same token.
    from database import phone_intake_lock

    with _patient_intake_lock:
        phone = get_patient_or_404(db, patient_id).phone
        with phone_intake_lock(db, phone):
            return _requeue_patient_locked(patient_id, db)


def _requeue_patient_locked(patient_id: int, db: Session):

    patient = get_patient_or_404(db, patient_id)
    require_status(patient, ("skipped", "cancelled"), "requeue")

    # Loop20-A: registration refuses inactive/unknown departments with
    # 422, so requeue must not resurrect a visit into a department that
    # is currently disabled (or gone): its queue is hidden from the
    # public OPD surface and new tokens there are refused, leaving a
    # served-nowhere zombie. Clean 409, row untouched; re-enable the
    # department and the same requeue succeeds.
    _dept = (
        db.query(Department)
        .filter(Department.code == patient.department, Department.is_active == True)
        .first()
    )
    if _dept is None:
        raise HTTPException(
            status_code=409,
            detail=(
                f"Cannot requeue token #{patient.token_number}: department "
                f"'{patient.department}' is not available for registration."
            ),
        )

    from schemas.patient import check_family_intake

    check_family_intake(_family_visits(db, patient.phone), patient.name, patient.age, additional_member=True)

    # Loop17-B: a visit skipped/cancelled on a PREVIOUS hospital day that
    # staff requeues today must rejoin TODAY's queue. Its created_at is
    # yesterday, so today-scoped call-next / queue-status / room checks
    # would never see the "waiting" row again -- the requeue looked saved
    # but the patient vanished. Re-stamp it as today's visit with a
    # fresh token from today's department sequence (unique backstop is
    # (department, token_day, token_number)). Same-day requeues keep
    # their original token/created_at (priority order preserved).
    if patient.created_at is None or patient.created_at < today_start_utc():
        _now = datetime.now(timezone.utc).replace(tzinfo=None)
        _last = (
            db.query(Patient)
            .filter(
                Patient.department == patient.department,
                Patient.created_at >= today_start_utc(),
            )
            .order_by(Patient.token_number.desc())
            .first()
        )
        patient.token_number = care.next_number(db, patient.department, today_start_utc(), _last.token_number if _last else 0)
        patient.created_at = _now
        patient.token_day = _ict_day_of_created(_now)
        db.flush()  # Keep the phone lock through the status transition.

    room_owner = (
        db.query(Patient)
        .filter(
            Patient.department == patient.department,
            Patient.status.in_(("called", "consulting")),
            Patient.created_at >= today_start_utc(),
            Patient.id != patient.id
        )
        .first()
    )

    if room_owner:
        raise HTTPException(
            status_code=409,
            detail=(
                f"Token #{room_owner.token_number} is still in the room. "
                "Complete or skip that visit first."
            )
        )

    return transition_status(db, patient, ("skipped", "cancelled"), "waiting", "requeue")


# --------------------------------------------------
# CALL NEXT PATIENT (PRIORITY-AWARE)
# --------------------------------------------------

@app.put("/patients/call-next", dependencies=[Depends(require_role("staff", "admin"))])
def call_next_patient(
    department: str,
    db: Session = Depends(get_db),
    claims: dict = Depends(require_role("staff", "admin")),
):
    if operations.enabled():
        operations.require_cap(db, claims, 'queue')
        operations.require_department(db, claims, department)
    with _call_next_lock:
        return _call_next_patient_locked(department, db)


def _call_next_patient_locked(department: str, db: Session):
    from models.room_twin import Assignment
    in_department_queue = (~db.query(Assignment.id).filter(
        Assignment.patient_id == Patient.id, Assignment.status == 'active').exists()
        if operations.enabled() else True)
    dept = department.strip().lower()  # Loop9-D
    today_start = today_start_utc()

    # Room occupancy is day-scoped: a called/consulting row left over from a
    # previous hospital day is historical and must not block today's queue
    # (it is also invisible in the today-scoped staff console, so a blocking
    # ghost could otherwise never be cleared).
    room_owner = (
        db.query(Patient)
        .filter(
            Patient.department == dept,
            Patient.status.in_(("called", "consulting")),
            Patient.created_at >= today_start,
        )
        .order_by(Patient.id.desc())
        .first()
    )

    if room_owner:
        raise HTTPException(
            status_code=409,
            detail=(
                f"Token #{room_owner.token_number} ({room_owner.name}) is still in the room. "
                "Complete or skip that visit before calling the next patient."
            )
        )

    # Lane DEEP2-4: SQL-side priority ordering + LIMIT 1 (was: load ALL
    # waiting patients and sort in Python). CASE mirrors PRIORITY_ORDER
    # exactly (unknown/regular -> 4), then lowest token_number wins.
    _prio = case(
        (Patient.priority == "emergency", 1),
        (Patient.priority.in_(("elderly", "pregnant")), 2),
        (Patient.priority == "follow_up", 3),
        else_=4,
    )
    patient = (
        db.query(Patient)
        .filter(
            Patient.department == dept,
            Patient.status == "waiting",
            Patient.created_at >= today_start,
            in_department_queue,
        )
        .order_by(_prio.asc(), Patient.token_number.asc())
        .first()
    )

    if patient is None:
        return {
            "message": "No waiting patients"
        }

    operations.require_unassigned(db, patient.id)
    return transition_status(
        db, patient, ("waiting",), "called", "call"
    )


# --------------------------------------------------
# QUEUE STATUS
# --------------------------------------------------

@app.get("/patients/{patient_id}/queue-status")
def get_queue_status(
    patient_id: int,
    claims: dict = Depends(require_patient_or_role("staff", "admin")),
    db: Session = Depends(get_db)
):
    if operations.enabled() and claims.get('kind') == 'staff':
        operations.visit_scope(db, claims, get_patient_or_404(db, patient_id))

    patient = get_patient_or_404(db, patient_id)

    if not claims_may_access(claims, patient):
        raise HTTPException(status_code=403, detail="This record belongs to a different patient.")

    if patient.visit_step == care.HOLD and patient.status == 'awaiting_assignment':
        step = db.query(care.Handoff).filter_by(patient_id=patient.id, returned_at=None).order_by(care.Handoff.id.desc()).first()
        return dict(patient_id=patient.id, your_token=patient.token_number, department=patient.department,
                    status=patient.status, priority=patient.priority, current_token=None,
                    care_target=step.target if step else None, care_remaining=care.future(step), queue_position=None,
                    patients_ahead=None, estimated_wait_minutes=None, message='Functional service in progress.')

    from queue_eta import snapshot
    live = snapshot(db, patient, datetime.now(timezone.utc).replace(tzinfo=None), today_start_utc())
    if live is not None:
        return dict(patient_id=patient.id, your_token=patient.token_number, department=patient.department,
                    status=patient.status, priority=patient.priority, message='Room queue.', **live)

    # Find patient currently being served. Day-scoped so stale called/
    # consulting rows from previous hospital days don't bleed into today's
    # wait estimates.
    current_patient = (
        db.query(Patient)
        .filter(
            Patient.department == patient.department,
            Patient.status.in_(["consulting", "called"]),
            Patient.created_at >= today_start_utc(),
        )
        .order_by(
            Patient.status.desc(),
            Patient.token_number.desc()
        )
        .first()
    )

    current_token = (
        current_patient.token_number
        if current_patient
        else None
    )

    is_today = patient.created_at is not None and patient.created_at >= today_start_utc()

    # Handle already called or consulting (today only; a yesterday ghost is historical)
    if is_today and patient.status in ["called", "consulting"]:
        return {
            "patient_id": patient.id,
            "your_token": patient.token_number,
            "department": patient.department,
            "status": patient.status,
            "priority": patient.priority,
            "queue_position": 1,
            "patients_ahead": 0,
            "current_token": current_token,
            "estimated_wait_minutes": 0,
            "message": "It's your turn! Please proceed to the consultation room."
        }

    # Handle inactive states
    if patient.status in ["completed", "cancelled", "skipped"] or not is_today:
        return {
            "patient_id": patient.id,
            "your_token": patient.token_number,
            "department": patient.department,
            "status": patient.status,
            "priority": patient.priority,
            "queue_position": None,
            "patients_ahead": 0,
            "current_token": current_token,
            "estimated_wait_minutes": 0,
            "message": f"Your visit is currently {patient.status}."
        }

    # Count in SQL instead of materializing and sorting every patient on each refresh.
    position = None
    patients_ahead = 0
    if patient.status == 'waiting':
        rank = case(PRIORITY_ORDER, value=Patient.priority, else_=4)
        mine = PRIORITY_ORDER.get(patient.priority, 4)
        earlier = (Patient.token_number < patient.token_number) | (
            (Patient.token_number == patient.token_number) & (Patient.id < patient.id)
        )
        patients_ahead = db.query(func.count(Patient.id)).filter(
            Patient.department == patient.department,
            Patient.status == 'waiting',
            Patient.created_at >= today_start_utc(),
            (rank < mine) | ((rank == mine) & earlier),
        ).scalar()
        position = patients_ahead + 1

    estimated_wait = (
        patients_ahead *
        AVERAGE_CONSULTATION_TIME
    )

    return {
        "patient_id": patient.id,
        "your_token": patient.token_number,
        "department": patient.department,
        "status": patient.status,
        "priority": patient.priority,
        "queue_position": position,
        "patients_ahead": patients_ahead,
        "current_token": current_token,
        "estimated_wait_minutes": estimated_wait,
        "message": f"You are #{position} in line for {patient.department}." if position else "Waiting in queue."
    }


# --------------------------------------------------
# HOSPITAL ADMIN & ANALYTICS
# --------------------------------------------------

@app.get("/admin/overview", dependencies=[Depends(require_role("admin"))])
def get_admin_overview(db: Session = Depends(get_db)):
    """Operational counters for the current hospital day."""
    start_of_day = today_start_utc()
    todays_filter = Patient.created_at >= start_of_day

    # Single grouped query instead of one count per status.
    status_counts = dict(
        db.query(Patient.status, func.count(Patient.id))
        .filter(todays_filter)
        .group_by(Patient.status)
        .all()
    )

    total_patients = sum(status_counts.values())
    waiting_patients = status_counts.get("waiting", 0)
    consulting_patients = status_counts.get("called", 0) + status_counts.get("consulting", 0)
    completed_patients = status_counts.get("completed", 0)
    skipped_patients = status_counts.get("skipped", 0)
    cancelled_patients = status_counts.get("cancelled", 0)
    emergency_cases = (
        db.query(func.count(Patient.id))
        .filter(
            todays_filter,
            Patient.priority.in_(["emergency", "elderly", "pregnant"])
        )
        .scalar()
        or 0
    )

    total_doctors = db.query(func.count(Doctor.id)).scalar() or 0
    active_doctors = (
        db.query(func.count(Doctor.id)).filter(Doctor.is_available == True).scalar() or 0
    )
    open_opds = (
        db.query(func.count(Department.id))
        .filter(Department.is_active == True)
        .scalar()
        or 0
    )

    avg_wait = (
        round((waiting_patients * AVERAGE_CONSULTATION_TIME) / (open_opds or 1))
        if waiting_patients > 0
        else 0
    )

    return {
        "total_patients": total_patients,
        "waiting_patients": waiting_patients,
        "consulting_patients": consulting_patients,
        "completed_patients": completed_patients,
        "skipped_patients": skipped_patients,
        "cancelled_patients": cancelled_patients,
        "emergency_cases": emergency_cases,
        "total_doctors": total_doctors,
        "active_doctors": active_doctors,
        "open_opds": open_opds,
        "avg_wait_minutes": avg_wait,
        "avg_consultation_time": AVERAGE_CONSULTATION_TIME,
        "day_start_utc": start_of_day.isoformat()
    }


@app.get("/admin/department-load", dependencies=[Depends(require_role("admin"))])
def get_department_load(db: Session = Depends(get_db)):
    departments = db.query(Department).filter(Department.is_active == True).all()
    start_of_day = today_start_utc()

    if not departments:
        return []

    dept_ids = [dept.id for dept in departments]
    dept_codes = [dept.code.lower() for dept in departments]

    doctors_by_dept = {
        doctor.department_id: doctor
        for doctor in db.query(Doctor)
        .filter(Doctor.department_id.in_(dept_ids))
        .all()
    }

    schedules_by_dept = {
        schedule.department_id: schedule
        for schedule in db.query(OPDSchedule)
        .filter(OPDSchedule.department_id.in_(dept_ids), OPDSchedule.is_active == True)
        .all()
    }

    # One grouped query replaces four count queries per department.
    counts: dict[str, dict[str, int]] = {}
    for dept_code, status, visit_count in (
        db.query(Patient.department, Patient.status, func.count(Patient.id))
        .filter(
            Patient.department.in_(dept_codes),
            Patient.created_at >= start_of_day
        )
        .group_by(Patient.department, Patient.status)
        .all()
    ):
        counts.setdefault(dept_code, {})[status or "unknown"] = visit_count

    active_by_dept: dict[str, int] = {}
    for dept_code, token_number in (
        db.query(Patient.department, Patient.token_number)
        .filter(
            Patient.department.in_(dept_codes),
            Patient.status.in_(["called", "consulting"]),
            Patient.created_at >= start_of_day
        )
        .order_by(Patient.status.desc(), Patient.token_number.desc())
        .all()
    ):
        active_by_dept.setdefault(dept_code, token_number)

    results = []

    for dept in departments:
        dept_code = dept.code.lower()
        doctor = doctors_by_dept.get(dept.id)
        schedule = schedules_by_dept.get(dept.id)

        dept_counts = counts.get(dept_code, {})
        waiting = dept_counts.get("waiting", 0)
        consulting = dept_counts.get("called", 0) + dept_counts.get("consulting", 0)
        completed = dept_counts.get("completed", 0)
        total = sum(dept_counts.values())

        est_wait = waiting * AVERAGE_CONSULTATION_TIME

        # Bottleneck & Load Detection
        is_available = doctor.is_available if doctor else True
        if not is_available and waiting > 0:
            load_level = "Critical"
            bottleneck_alert = True
            suggestion = f"Doctor is on break while {waiting} patient(s) are queued. Reassign urgent cases or activate backup specialist."
        elif waiting >= 12:
            load_level = "Critical"
            bottleneck_alert = True
            suggestion = f"Severe queue congestion ({waiting} waiting, est {est_wait}m). Consider activating another doctor for {dept.name}."
        elif waiting >= 6:
            load_level = "Elevated"
            bottleneck_alert = True
            suggestion = f"Queue load elevated above average. Monitor intake velocity."
        else:
            load_level = "Normal"
            bottleneck_alert = False
            suggestion = "Operating within nominal queue capacity."

        results.append({
            "department_id": dept.id,
            "department_name": dept.name,
            "department_code": dept.code,
            "doctor_name": doctor.name if doctor else "Attending Doctor",
            "room_number": doctor.room_number if doctor else "OPD",
            "is_available": is_available,
            "timing": schedule.timing if schedule else "9 AM - 5 PM",
            "waiting": waiting,
            "consulting": consulting,
            "completed": completed,
            "total_registered": total,
            "avg_wait_minutes": est_wait,
            "current_token": active_by_dept.get(dept_code),
            "load_level": load_level,
            "bottleneck_alert": bottleneck_alert,
            "suggestion": suggestion
        })

    return results


@app.get("/admin/analytics", dependencies=[Depends(require_role("admin"))])
def get_admin_analytics(db: Session = Depends(get_db)):
    departments = db.query(Department).filter(Department.is_active == True).all()
    start_of_day = today_start_utc()

    dept_codes = [dept.code.lower() for dept in departments]

    # One grouped query feeds both the department breakdown and doctor utilization.
    counts: dict[str, dict[str, int]] = {}
    if dept_codes:
        for dept_code, status, visit_count in (
            db.query(Patient.department, Patient.status, func.count(Patient.id))
            .filter(
                Patient.department.in_(dept_codes),
                Patient.created_at >= start_of_day
            )
            .group_by(Patient.department, Patient.status)
            .all()
        ):
            counts.setdefault(dept_code, {})[status or "unknown"] = visit_count

    # Department breakdown
    dept_stats = []
    for dept in departments:
        dept_counts = counts.get(dept.code.lower(), {})
        dept_stats.append({
            "name": dept.name,
            "code": dept.code,
            "waiting": dept_counts.get("waiting", 0),
            "completed": dept_counts.get("completed", 0),
            "total": sum(dept_counts.values())
        })

    # Priority distribution for today (one grouped query instead of five)
    priorities = ["emergency", "elderly", "pregnant", "follow_up", "regular"]
    priority_totals = dict(
        db.query(Patient.priority, func.count(Patient.id))
        .filter(Patient.created_at >= start_of_day)
        .group_by(Patient.priority)
        .all()
    )
    priority_counts = [
        {
            "priority": prio.replace("_", " ").title(),
            "count": priority_totals.get(prio, 0)
        }
        for prio in priorities
    ]

    # Hourly volume distribution, bucketed from real registration timestamps
    hours = ["08:00", "09:00", "10:00", "11:00", "12:00", "13:00", "14:00", "15:00", "16:00", "17:00"]
    buckets = {hour: 0 for hour in hours}
    registrations = (
        db.query(Patient.created_at)
        .filter(Patient.created_at >= start_of_day)
        .all()
    )
    for (created_at,) in registrations:
        if created_at is None:
            continue
        local_hour = created_at.replace(tzinfo=timezone.utc).astimezone(HOSPITAL_TIMEZONE).hour
        label = f"{local_hour:02d}:00"
        if label in buckets:
            buckets[label] += 1

    hourly_flow = [
        {"hour": hour, "patients": buckets[hour], "capacity": 15}
        for hour in hours
    ]

    # Doctor utilization, based on today's completions versus remaining queue
    doctors = db.query(Doctor).all()
    department_names = {dept.id: dept.name for dept in departments}
    department_codes = {dept.id: dept.code.lower() for dept in departments}
    doctor_utilization = []
    for doc in doctors:
        dept_counts = counts.get(department_codes.get(doc.department_id, ""), {})
        completed_by_dept = dept_counts.get("completed", 0)
        waiting_for_dept = dept_counts.get("waiting", 0)

        handled = completed_by_dept + waiting_for_dept
        util_rate = round(completed_by_dept / handled * 100) if handled else 0
        if not doc.is_available:
            util_rate = 0

        doctor_utilization.append({
            "id": doc.id,
            "doctor": doc.name,
            "department": department_names.get(doc.department_id, "General"),
            "room": doc.room_number,
            "is_available": doc.is_available,
            "patients_served": completed_by_dept,
            "pending_queue": waiting_for_dept,
            "utilization_pct": util_rate
        })

    return {
        "department_workload": dept_stats,
        "priority_distribution": priority_counts,
        "hourly_patient_flow": hourly_flow,
        "doctor_utilization": doctor_utilization
    }


# --------------------------------------------------
# TODAY'S QUEUE EXPORT (admin)
# --------------------------------------------------

def _csv_cell(value) -> str:
    """Neutralize spreadsheet formula injection for one CSV cell.

    Only the leading-apostrophe guard lives here; quoting/escaping is left
    to ``csv.writer`` in ``export_today_csv`` (RFC 4180). This helper used
    to also wrap cells containing commas/quotes/newlines in quotes, which
    ``csv.writer`` then quoted a second time, corrupting values on parse.
    """
    text = "" if value is None else str(value)
    stripped = text.lstrip(" \t\r\n")
    if stripped[:1] in ("=", "+", "-", "@", "|"):
        text = "'" + text
    return text


@app.get("/admin/export/today.csv", dependencies=[Depends(require_role("admin"))])
def export_today_csv(db: Session = Depends(get_db)):
    """Download today's live queue as CSV for records and reporting."""
    try:
        rows = (
            db.query(Patient)
            .filter(Patient.created_at >= today_start_utc())
            .all()
        )
    except Exception:
        # TEXT created_at breaks the ORM date processor for the whole
        # query; fall back to raw columns (created_at as text) so good
        # rows still export and degenerate rows get an empty ICT cell.
        db.rollback()
        _start = today_start_utc().strftime("%Y-%m-%d %H:%M:%S")
        _raw = db.execute(text(
            "SELECT token_number, department, name, age, phone, priority, status,"
            " symptoms, created_at FROM patients WHERE created_at >= :start"
        ), {"start": _start}).fetchall()
        from types import SimpleNamespace as _NS
        rows = []
        for r in _raw:
            _ca = None
            try:
                _ca = datetime.fromisoformat(str(r[8]))
            except (TypeError, ValueError):
                _ca = None
            rows.append(_NS(token_number=r[0], department=r[1], name=r[2], age=r[3],
                            phone=r[4], priority=r[5], status=r[6], symptoms=r[7],
                            created_at=_ca))
    rows.sort(key=lambda p: (str(p.department or ""), p.token_number if isinstance(p.token_number, (int, float)) and not isinstance(p.token_number, bool) else 0))

    import csv as _csv
    import io as _io

    buffer = _io.StringIO()
    writer = _csv.writer(buffer)
    writer.writerow([
        "token_number", "department", "patient_name", "age", "phone",
        "priority", "status", "symptoms", "registered_at_ict",
    ])
    ict = HOSPITAL_TIMEZONE
    for row in rows:
        # Degenerate created_at (TEXT/date/int in a legacy DB) must not
        # 500 the export: only real datetimes get ICT formatting.
        registered = None
        if isinstance(row.created_at, datetime):
            _ca = row.created_at
            registered = (_ca if _ca.tzinfo else _ca.replace(tzinfo=timezone.utc)).astimezone(ict)
        writer.writerow([
            _csv_cell(row.token_number), _csv_cell(row.department),
            _csv_cell(row.name), _csv_cell(row.age), _csv_cell(row.phone),
            _csv_cell(row.priority), _csv_cell(row.status),
            _csv_cell(row.symptoms or ""),
            _csv_cell(registered.strftime("%Y-%m-%d %H:%M:%S") if registered else ""),
        ])

    filename = f"queueless-today-{datetime.now(ict).strftime('%Y-%m-%d')}.csv"
    from fastapi import Response as FastAPIResponse
    return FastAPIResponse(
        content=buffer.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


# --------------------------------------------------
# HISTORICAL DEMO DATASET (admin analytics)
# --------------------------------------------------

@app.get("/demo/overview", dependencies=[Depends(require_role("admin"))])
def get_demo_overview(db: Session = Depends(get_db)):
    """Aggregated view of the imported historical hospital dataset."""
    # Partial DBs (missing table/column on a legacy schema) must degrade
    # to an empty section, never a 500: each query is isolated and the
    # failed transaction is rolled back so later queries can run.
    def _safe_all(query):
        try:
            return query.all()
        except Exception:
            db.rollback()
            logger.warning("demo/overview: demo table unavailable", exc_info=True)
            return []

    def _finite_number(value):
        """Return value as a finite int/float, or None to skip it.

        Loop4 guards covered float inf/nan only; Decimal('Infinity')
        raised InvalidOperation on += / round-division and Decimal is
        not JSON-serializable, and a huge int (10**400) overflowed
        float conversion in avg division. One helper for every
        overview sum: bool excluded, Decimal converted via float()
        only when finite, huge ints skipped when int->float overflows.
        """
        if isinstance(value, bool) or value is None:
            return None
        if isinstance(value, int):
            try:
                _f = float(value)
            except OverflowError:
                return None
            if not math.isfinite(_f):
                return None
            # Degenerate huge ints (SQLite affinity turned TEXT
            # '999...9' into 10**29) are finite JSON but poison
            # averages; demo satisfaction/volume scales are small,
            # so |value| > 1e15 is treated as degenerate and skipped.
            if abs(value) > 10**15:
                return None
            return value
        if isinstance(value, float):
            return value if math.isfinite(value) and abs(value) <= 1e15 else None
        # Decimal and other numeric types (SQLite NUMERIC affinity);
        # TEXT numbers ('1e3', '999...9') arrive here too -- float()
        # accepts them, so apply the same 1e15 degenerate bound.
        try:
            _f = float(value)
        except (TypeError, ValueError, OverflowError):
            return None
        if not math.isfinite(_f) or abs(_f) > 1e15:
            return None
        return _f

    def _parse_date_raw(value):
        if value is None or isinstance(value, date):
            return value
        try:
            return date.fromisoformat(str(value)[:10])
        except ValueError:
            return None

    def _raw_visit(r):
        from types import SimpleNamespace as _NS
        return _NS(service=r[0], arrival_date=_parse_date_raw(r[1]),
                   departure_date=_parse_date_raw(r[2]), satisfaction=r[3])

    def _raw_weekly(r):
        from types import SimpleNamespace as _NS
        return _NS(week=r[0], patients_request=r[1], patients_admitted=r[2],
                   patients_refused=r[3], patient_satisfaction=r[4], staff_morale=r[5])

    visits = _safe_all(db.query(DemoVisit))
    weekly_rows = _safe_all(db.query(ServiceWeekly).order_by(ServiceWeekly.week.asc()))
    # Degenerate TEXT in a Date column makes the ORM processor raise
    # ValueError for the WHOLE table (caught above -> empty section,
    # silently losing good rows). Fall back to raw text() columns for
    # visits/weekly only when the ORM path came back empty, so good
    # rows still surface and bad rows degrade per-cell. Raw values are
    # normalized to SimpleNamespace-like rows with parsed dates/ints.
    if not visits:
        try:
            _raw = db.execute(text(
                "SELECT service, arrival_date, departure_date, satisfaction FROM demo_visits"
            )).fetchall()
            visits = [_raw_visit(r) for r in _raw]
        except Exception:
            db.rollback()
    if not weekly_rows:
        try:
            _raw = db.execute(text(
                "SELECT week, patients_request, patients_admitted, patients_refused,"
                " patient_satisfaction, staff_morale FROM demo_service_weekly"
            )).fetchall()
            weekly_rows = [_raw_weekly(r) for r in _raw]
        except Exception:
            db.rollback()
    staff = _safe_all(db.query(StaffMember))
    shifts = _safe_all(db.query(StaffShift))

    quality = None
    meta = None
    try:
        meta = db.query(DemoImportMeta).filter(DemoImportMeta.key == "report").first()
    except Exception:
        db.rollback()
        logger.warning("demo/overview: demo meta table unavailable", exc_info=True)
    if meta is not None:
        try:
            quality = json.loads(meta.value)
        except (TypeError, ValueError):
            logger.warning("demo/overview: corrupt DemoImportMeta 'report' value; data_quality unavailable", exc_info=True)
            quality = None

    if not visits and not weekly_rows and not staff and not shifts:
        return {
            "available": False,
            "dataset": None,
            "services": [],
            "weekly": [],
            "staff_attendance": [],
            "data_quality": quality,
        }

    # ---- per-service visit totals -------------------------------------
    service_stats: dict[str, dict] = defaultdict(
        lambda: {"visits": 0, "los_days": 0, "satisfaction_sum": 0, "satisfaction_count": 0}
    )
    for visit in visits:
        stats = service_stats[visit.service]
        stats["visits"] += 1
        # Legacy rows may carry NULL dates; count the visit, skip its LOS.
        # Legacy degenerate rows may carry TEXT in numeric/date columns
        # (SQLite affinity); coerce defensively so overview never 500s
        # on arithmetic/sort -- non-numeric values contribute 0/skipped.
        _arr = _parse_date_raw(visit.arrival_date) if visit.arrival_date is not None else None
        _dep = _parse_date_raw(visit.departure_date) if visit.departure_date is not None else None
        if _dep is not None and _arr is not None:
            stats["los_days"] += (_dep - _arr).days
        if visit.satisfaction is not None:
            _num = _finite_number(visit.satisfaction)
            if _num is not None:
                stats["satisfaction_sum"] += _num
                stats["satisfaction_count"] += 1

    # ---- attendance per staff member ---------------------------------
    attendance: dict[int, list[int]] = defaultdict(lambda: [0, 0])
    for shift in shifts:
        bucket = attendance[shift.staff_id]
        bucket[1] += 1
        if shift.present:
            bucket[0] += 1

    staff_by_service: dict[str, int] = defaultdict(int)
    attendance_by_service: dict[str, list[int]] = defaultdict(lambda: [0, 0])
    staff_payload = []

    for member in staff:
        staff_by_service[member.service] += 1
        present, total = attendance.get(member.id, [0, 0])
        attendance_by_service[member.service][0] += present
        attendance_by_service[member.service][1] += total
        staff_payload.append(
            {
                "name": member.name,
                "role": member.role,
                "service": member.service,
                "present": present,
                "total": total,
                "attendance_pct": round(present * 100 / total, 1) if total else 0.0,
            }
        )

    staff_payload.sort(key=lambda row: (-row["attendance_pct"], row["name"] or ""))

    # ---- weekly trend (summed over the four services) ------------------
    weekly_trend: dict[int, dict] = defaultdict(
        lambda: {"requested": 0, "admitted": 0, "refused": 0, "satisfaction_sum": 0, "morale_sum": 0, "rows": 0}
    )
    for row in weekly_rows:
        bucket = weekly_trend[row.week]
        for _field, _key in (("patients_request", "requested"), ("patients_admitted", "admitted"), ("patients_refused", "refused"), ("patient_satisfaction", "satisfaction_sum"), ("staff_morale", "morale_sum")):
            _val = getattr(row, _field, None)
            _num = _finite_number(getattr(row, _field, None))
            if _num is not None:
                bucket[_key] += _num
        bucket["rows"] += 1

    weekly_payload = [
        {
            "week": week,
            "requested": bucket["requested"],
            "admitted": bucket["admitted"],
            "refused": bucket["refused"],
            "satisfaction": round(bucket["satisfaction_sum"] / bucket["rows"], 1)
            if bucket["rows"]
            else 0,
            "morale": round(bucket["morale_sum"] / bucket["rows"], 1)
            if bucket["rows"]
            else 0,
        }
        for week, bucket in sorted(weekly_trend.items(), key=lambda item: (item[0] is None, item[0] if isinstance(item[0], (int, float)) else 0, str(item[0])))
    ]

    # ---- service payload ----------------------------------------------
    services_payload = []
    for code, stats in sorted(service_stats.items(), key=lambda item: (item[0] is None, str(item[0] or ""))):
        present, total = attendance_by_service.get(code, [0, 0])
        services_payload.append(
            {
                "service": code,
                "visits": stats["visits"],
                "avg_length_of_stay": round(stats["los_days"] / stats["visits"], 1)
                if stats["visits"]
                else 0,
                "avg_satisfaction": round(
                    stats["satisfaction_sum"] / stats["satisfaction_count"], 1
                )
                if stats["satisfaction_count"]
                else 0,
                "staff": staff_by_service.get(code, 0),
                "attendance_pct": round(present * 100 / total, 1) if total else 0.0,
            }
        )

    total_satisfaction = 0
    satisfaction_count = 0
    for v in visits:
        _num = _finite_number(v.satisfaction)
        if _num is not None:
            total_satisfaction += _num
            satisfaction_count += 1
    total_los = 0
    for v in visits:
        _arr = _parse_date_raw(v.arrival_date) if v.arrival_date is not None else None
        _dep = _parse_date_raw(v.departure_date) if v.departure_date is not None else None
        if _dep is not None and _arr is not None:
            total_los += (_dep - _arr).days

    return {
        "available": True,
        "dataset": {
            "visits": len(visits),
            "staff": len(staff),
            "weeks": len(weekly_trend),
            "services": len(service_stats),
            "shifts": len(shifts),
            "avg_length_of_stay": round(total_los / len(visits), 1) if visits else 0,
            "avg_satisfaction": round(total_satisfaction / satisfaction_count, 1)
            if satisfaction_count
            else 0,
        },
        "services": services_payload,
        "weekly": weekly_payload,
        "staff_attendance": staff_payload,
        "data_quality": quality,
    }


# --------------------------------------------------
# HOSPITAL MANAGEMENT (hospital-manager portal)
# --------------------------------------------------

class DepartmentUpdate(BaseModel):
    # Loop7-B: mirror DepartmentCreate ceilings (schemas/department.py) --
    # previously unbounded, so an over-length update silently stored a row
    # the create endpoint would have rejected.
    name: str | None = Field(default=None, min_length=1, max_length=120)
    description: str | None = Field(default=None, max_length=1000)
    is_active: bool | None = None

    @field_validator("name")
    @classmethod
    def _name_not_blank(cls, v):
        if v is not None and not v.strip():
            raise ValueError("name must not be blank")
        return v


class ScheduleUpdate(BaseModel):
    timing: str = Field(..., min_length=3, max_length=60)

    @field_validator("timing")
    @classmethod
    def _timing_not_blank(cls, v):
        if not v.strip():
            raise ValueError("timing must not be blank")
        return v


class DoctorUpdate(BaseModel):
    # Loop7-B: mirror DoctorCreate ceilings (schemas/doctor.py); see above.
    name: str | None = Field(default=None, min_length=1, max_length=120)
    specialization: str | None = Field(default=None, max_length=120)
    room_number: str | None = Field(default=None, min_length=1, max_length=30)
    department_id: int | None = None
    is_available: bool | None = None

    @field_validator("name", "room_number")
    @classmethod
    def _not_blank(cls, v):
        if v is not None and not v.strip():
            raise ValueError("must not be blank")
        return v


@app.get("/hospital/overview")
def get_hospital_overview(
    db: Session = Depends(get_db),
    claims: dict = Depends(require_role("hospital", "admin")),
):
    """Everything the hospital manager edits: departments, hours, doctors."""
    scope = operations.manager_scope(db, claims)
    departments = db.query(Department).order_by(Department.id.asc())
    if scope is not None:
        departments = departments.filter(Department.id == scope)

    timing_by_dept: dict[int, str] = {}
    for schedule in (
        db.query(OPDSchedule).filter(OPDSchedule.is_active == True).all()
    ):
        timing_by_dept.setdefault(schedule.department_id, schedule.timing)

    doctors_by_dept: dict[int, list] = {}
    for doc in db.query(Doctor).order_by(Doctor.id.asc()).all():
        doctors_by_dept.setdefault(doc.department_id, []).append(
            {
                "id": doc.id,
                "name": doc.name,
                "specialization": doc.specialization,
                "room_number": doc.room_number,
                "is_available": doc.is_available,
                "availability_version": doc.availability_version,
            }
        )

    return [
        {
            "id": dept.id,
            "code": dept.code,
            "name": dept.name,
            "description": dept.description,
            "is_active": dept.is_active,
            "timing": timing_by_dept.get(dept.id),
            "doctors": doctors_by_dept.get(dept.id, []),
        }
        for dept in departments
    ]


@app.post(
    "/hospital/departments",
    status_code=201,
)
def create_hospital_department(
    payload: DepartmentCreate,
    db: Session = Depends(get_db),
    claims: dict = Depends(require_role("hospital", "admin")),
):
    code = payload.code.strip().lower()
    if not code or not payload.name.strip():
        raise HTTPException(status_code=422, detail="Department code and name must not be blank.")
    if any(ord(c) < 32 or ord(c) == 127 for c in code) or any(ord(c) < 32 or ord(c) == 127 for c in payload.name):
        raise HTTPException(status_code=422, detail="Department code and name cannot contain control characters.")  # Loop5-C, mirrors rooms_api guard
    if payload.description and _has_control_chars(payload.description):
        raise HTTPException(status_code=422, detail="Department description cannot contain control characters.")  # Loop6-A
    if db.query(Department).filter(Department.code == code).first():
        raise HTTPException(status_code=409, detail=f"Department code '{code}' already exists.")

    operations.manage(db, claims, "department.create", code)
    dept = Department(
        code=code,
        name=payload.name.strip(),
        description=payload.description,
        is_active=True,
    )
    db.add(dept)
    db.commit()
    db.refresh(dept)
    return dept


@app.put(
    "/hospital/departments/{department_id}",
)
def update_hospital_department(
    department_id: int,
    payload: DepartmentUpdate,
    db: Session = Depends(get_db),
    claims: dict = Depends(require_role("hospital", "admin")),
):
    if not (-2**63 <= department_id < 2**63):
        raise HTTPException(status_code=404, detail="Department not found")
    dept = db.query(Department).filter(Department.id == department_id).first()
    if not dept:
        raise HTTPException(status_code=404, detail="Department not found")

    operations.manage(db, claims, "department.update", f"department:{department_id}", department_id)
    if payload.name is not None:
        if any(ord(c) < 32 or ord(c) == 127 for c in payload.name):
            raise HTTPException(status_code=422, detail="Department name cannot contain control characters.")  # Loop5-C
        dept.name = payload.name.strip()
    if payload.description is not None:
        if _has_control_chars(payload.description):
            raise HTTPException(status_code=422, detail="Department description cannot contain control characters.")  # Loop6-A
        dept.description = payload.description.strip() or None
    if payload.is_active is not None:
        if not payload.is_active:
            appointments.protect_bookings(db, dept)
        dept.is_active = payload.is_active

    db.commit()
    db.refresh(dept)
    return dept


@app.put(
    "/hospital/departments/{department_id}/schedule",
)
def update_hospital_schedule(
    department_id: int,
    payload: ScheduleUpdate,
    db: Session = Depends(get_db),
    claims: dict = Depends(require_role("hospital", "admin")),
):
    if not (-2**63 <= department_id < 2**63):
        raise HTTPException(status_code=404, detail="Department not found")
    dept = db.query(Department).filter(Department.id == department_id).first()
    if not dept:
        raise HTTPException(status_code=404, detail="Department not found")
    if _has_control_chars(payload.timing):
        raise HTTPException(status_code=422, detail="Schedule timing cannot contain control characters.")  # Loop6-A

    operations.manage(db, claims, "schedule.update", f"department:{department_id}", department_id)
    appointments.protect_bookings(db, dept, payload.timing)
    schedule = (
        db.query(OPDSchedule)
        .filter(OPDSchedule.department_id == department_id, OPDSchedule.is_active == True)
        .first()
    )

    if schedule:
        schedule.timing = payload.timing.strip()
    else:
        doctor = (
            db.query(Doctor)
            .filter(Doctor.department_id == department_id)
            .order_by(Doctor.id.asc())
            .first()
        )
        if not doctor:
            raise HTTPException(
                status_code=409,
                detail="Add a doctor to this department before setting OPD hours.",
            )
        schedule = OPDSchedule(
            department_id=department_id,
            doctor_id=doctor.id,
            timing=payload.timing.strip(),
            is_active=True,
        )
        db.add(schedule)

    db.commit()
    return {"department_id": department_id, "timing": schedule.timing}


@app.post(
    "/hospital/doctors",
    status_code=201,
)
def create_hospital_doctor(
    payload: DoctorCreate,
    db: Session = Depends(get_db),
    claims: dict = Depends(require_role("hospital", "admin")),
):
    if not payload.name.strip() or not payload.room_number.strip():
        raise HTTPException(status_code=422, detail="Doctor name and room_number must not be blank.")
    if any(ord(c) < 32 or ord(c) == 127 for c in payload.name) or any(ord(c) < 32 or ord(c) == 127 for c in payload.room_number):
        raise HTTPException(status_code=422, detail="Doctor name and room_number cannot contain control characters.")  # Loop5-C
    if payload.specialization and _has_control_chars(payload.specialization):
        raise HTTPException(status_code=422, detail="Doctor specialization cannot contain control characters.")  # Loop6-A
    dept = db.query(Department).filter(Department.id == payload.department_id).first()
    if not dept:
        raise HTTPException(status_code=404, detail="Department not found")

    operations.manage(db, claims, "doctor.create", f"department:{dept.id}", dept.id)
    doctor = Doctor(
        name=payload.name.strip(),
        specialization=(payload.specialization or "").strip() or None,
        room_number=payload.room_number.strip(),
        is_available=True,
        department_id=dept.id,
    )
    db.add(doctor)
    db.commit()
    db.refresh(doctor)
    return doctor


@app.put(
    "/hospital/doctors/{doctor_id}",
)
def update_hospital_doctor(
    doctor_id: int,
    payload: DoctorUpdate,
    db: Session = Depends(get_db),
    claims: dict = Depends(require_role("hospital", "admin")),
):
    doctor = doctor_state.lookup(db, doctor_id)
    operations.manage(db, claims, "doctor.update", f"doctor:{doctor_id}", doctor.department_id)
    if payload.department_id is not None and payload.department_id != doctor.department_id:
        dept = db.query(Department).filter(Department.id == payload.department_id).first()
        if not dept:
            raise HTTPException(status_code=404, detail="Department not found")
        if operations.enabled() and db.query(operations.StaffProfile).filter_by(doctor_id=doctor_id).first():
            raise HTTPException(409, 'Unlink the doctor before moving departments.')
        operations.manage(db, claims, "doctor.transfer", f"doctor:{doctor_id}", dept.id)
        doctor.department_id = dept.id
    if payload.name is not None:
        if any(ord(c) < 32 or ord(c) == 127 for c in payload.name):
            raise HTTPException(status_code=422, detail="Doctor name cannot contain control characters.")  # Loop5-C
        doctor.name = payload.name.strip()
    if payload.specialization is not None:
        if _has_control_chars(payload.specialization):
            raise HTTPException(status_code=422, detail="Doctor specialization cannot contain control characters.")  # Loop6-A
        doctor.specialization = payload.specialization.strip() or None
    if payload.room_number is not None:
        if any(ord(c) < 32 or ord(c) == 127 for c in payload.room_number):
            raise HTTPException(status_code=422, detail="Doctor room_number cannot contain control characters.")  # Loop5-C
        doctor.room_number = payload.room_number.strip()
    if payload.is_available is not None:
        if operations.enabled():
            raise HTTPException(422, "Use the versioned availability endpoint.")
        db.flush()
        doctor_state.set_available(db, claims, doctor, doctor_state.Availability(
            is_available=payload.is_available, expected_version=doctor.availability_version,
        ))

    db.commit()
    db.refresh(doctor)
    return doctor
