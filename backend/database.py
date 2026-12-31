import logging
import os
import threading
import time
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlparse

from sqlalchemy import create_engine, event, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import sessionmaker, declarative_base

logger = logging.getLogger(__name__)


def _load_environment():
    env_path = Path(__file__).resolve().parent / ".env"
    if env_path.exists():
        for raw_line in env_path.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if line.startswith("export "):
                line = line.removeprefix("export ").strip()
            if not line or line.startswith("#") or "=" not in line:
                continue

            key, value = line.split("=", 1)
            key = key.strip()
            value = value.strip()
            # Strip one matching quote pair; .strip('"').strip("'") would also
            # eat mismatched quotes and trailing/leading quote chars.
            if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
                value = value[1:-1]
            elif " #" in value:  # inline comment on an unquoted value
                value = value.split(" #", 1)[0].strip()

            # Skip mask placeholders like "***" but keep real values that
            # merely contain a '*' (e.g. "a*b", "?b=*").
            if key and value and value.strip("*"):
                os.environ.setdefault(key, value)


_load_environment()


ALLOWED_APP_ENVS = frozenset({"dev", "development", "test", "production"})


def resolve_app_env(default: str = "dev") -> str:
    """Normalize APP_ENV and fail fast on unknown values.

    database.py loads backend/.env before any env consumer computes
    APP_ENV, so every module resolves the same value afterwards.
    """
    value = os.getenv("APP_ENV", default).strip().lower() or default
    if value not in ALLOWED_APP_ENVS:
        raise RuntimeError(
            f"APP_ENV={value!r} is not recognized; expected one of "
            f"{sorted(ALLOWED_APP_ENVS)}. Refusing to start with "
            "production guards possibly disabled."
        )
    return value


def _postgres_driver_available():
    try:
        import psycopg2  # noqa: F401
        return True
    except (ModuleNotFoundError, ImportError):
        return False


def _is_postgres_url(candidate: str) -> bool:
    return urlparse(candidate).scheme.split("+")[0] in {"postgres", "postgresql"}


def _sqlite_fallback_url() -> str:
    db_path = Path(__file__).resolve().parent / "queueless.db"
    if os.getenv("VERCEL"):
        import shutil

        tmp_db = Path("/tmp/queueless.db")
        if not tmp_db.exists() and db_path.exists():
            try:
                shutil.copyfile(db_path, tmp_db)
            except Exception:
                pass
        return f"sqlite:///{tmp_db}"
    return f"sqlite:///{db_path}"


def _get_database_url():
    candidate = os.getenv("DATABASE_URL", "").strip().strip('"').strip("'")
    if os.getenv("APP_ENV", "").strip().lower() == "production":
        # Never silently fall back to ephemeral SQLite in production: a
        # missing/placeholder Postgres URL (or a missing psycopg2 driver)
        # would lose every visit on redeploy. Dev keeps the local fallback.
        if not candidate or "*" in candidate or not _is_postgres_url(candidate):
            raise RuntimeError(
                "DATABASE_URL must be a PostgreSQL URL when APP_ENV=production."
            )
        if not _postgres_driver_available():
            raise RuntimeError(
                "DATABASE_URL is PostgreSQL but psycopg2 is not installed "
                "when APP_ENV=production."
            )
    if candidate and "*" not in candidate:
        if _is_postgres_url(candidate):
            # Validate the port here: SQLAlchemy's create_engine would
            # otherwise raise a bare ValueError whose message can echo a
            # password fragment when the password contains ':' (the port
            # parse then sees password text). Fail with a clean,
            # credential-free message instead. Behaviour otherwise unchanged.
            try:
                _port = urlparse(candidate).port
            except ValueError:
                raise RuntimeError(
                    "DATABASE_URL has an invalid port; expected a numeric "
                    "port in 0-65535 (check for unescaped ':'/'@' in the password)."
                ) from None
            if not _postgres_driver_available():
                logger.warning(
                    "DATABASE_URL is a PostgreSQL URL but psycopg2 is not "
                    "installed; falling back to local SQLite (data will "
                    "NOT be in Postgres). Install requirements.txt to run "
                    "against PostgreSQL."
                )
                return _sqlite_fallback_url()
            scheme = urlparse(candidate).scheme
            if scheme == "postgres" or scheme == "postgresql":
                candidate = f"postgresql+psycopg2://{candidate.split('://', 1)[1]}"
            return candidate
        return candidate

    return _sqlite_fallback_url()


DATABASE_URL = _get_database_url()


engine_kwargs = {"future": True}
if DATABASE_URL.startswith("sqlite"):
    engine_kwargs["connect_args"] = {"check_same_thread": False}
elif _is_postgres_url(DATABASE_URL):
    # Recycle stale pooled connections after deploys/idle periods.
    engine_kwargs["pool_pre_ping"] = True
    # DB-3: bound row-lock waits so a contended RoomState reserve/CAS (e.g.
    # create_shift behind another room's in-flight txn) fails fast with
    # LockNotAvailable instead of hanging the request (and its pool slot)
    # indefinitely. 5s mirrors the SQLite busy_timeout=5000 below, keeping
    # both dialects' contention semantics comparable. Deliberately NO
    # statement_timeout: legitimate snapshot/live aggregates may run longer.
    # Each Uvicorn worker has its own pool. No unbounded overflow.
    pool_size = int(os.getenv('DB_POOL_SIZE', '5'))
    overflow = int(os.getenv('DB_MAX_OVERFLOW', '10'))
    if not 1 <= pool_size <= 100 or not 0 <= overflow <= 100:
        raise RuntimeError('Invalid DB_POOL_SIZE or DB_MAX_OVERFLOW')
    engine_kwargs.update(pool_size=pool_size, max_overflow=overflow, hide_parameters=True)
    # loop5-B: bound NEW connection attempts (boot, pool refill/reconnect
    # after a discarded conn) to 5s instead of libpq defaults that left
    # /ready hanging >120s in the paused-PG probe. Note: an already-pooled
    # connection whose server froze mid-query still blocks on socket read
    # (psycopg2 exposes no socket timeout here); that residual case needs
    # a pool/socket redesign owned by the DB lane, not a boot-lane tweak.
    engine_kwargs["connect_args"] = {"options": "-c lock_timeout=5000", "connect_timeout": 5}

engine = create_engine(DATABASE_URL, **engine_kwargs)


if engine.dialect.name == "sqlite":
    # SQLite ignores FK declarations unless enabled per-connection; without
    # this, dangling references are silently accepted (Postgres enforces).
    # busy_timeout prevents immediate "database is locked" under the
    # concurrent writers (SSE snapshot + dispatch writes) this app has.
    @event.listens_for(engine, "connect")
    def _sqlite_pragmas(dbapi_connection, _record):
        cursor = dbapi_connection.cursor()
        try:
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.execute("PRAGMA busy_timeout=5000")
        finally:
            cursor.close()


SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine,
)


Base = declarative_base()


R2_ACTIVE_INDEX_NAME = "uq_assignments_one_active_per_patient"

INTAKE_KEY_INDEX_NAME = "uq_patients_intake_key"

TOKEN_INDEX_NAME = "uq_patients_dept_day_token"

_HOSPITAL_TZ = timezone(timedelta(hours=7))  # ICT


def ict_today():
    """Current ICT calendar day (date) for token_day allocation."""
    return datetime.now(_HOSPITAL_TZ).date()


def ict_day_of(dt):
    """ICT calendar day of a naive-UTC (or aware) datetime, or None.

    A plain ``date`` (e.g. a stored token_day re-read from the DB) is
    already a calendar day: return it unchanged instead of crashing on
    ``replace(tzinfo=...)``, which date does not accept (chunk-5 edge).
    """
    if dt is None:
        return None
    if isinstance(dt, date) and not isinstance(dt, datetime):
        return dt
    if getattr(dt, "tzinfo", None) is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(_HOSPITAL_TZ).date()


# Compatibility for existing callers of the hospital-day helpers.
ist_day_of = ict_day_of
ist_today = ict_today


def _phone_lock_key(phone: str) -> int:
    import hashlib
    return int.from_bytes(hashlib.sha256(phone.encode()).digest()[:8], "big", signed=True)


class _PhoneLocks:
    """Process-local per-phone locks (SQLite path). Refcounted: evicts idle."""
    def __init__(self):
        self._guard = threading.Lock()
        self._locks = {}

    def acquire(self, phone: str):
        with self._guard:
            ent = self._locks.get(phone)
            if ent is None:
                ent = [threading.Lock(), 0]
                self._locks[phone] = ent
            ent[1] += 1
            lock = ent[0]
        lock.acquire()
        return lock

    def release(self, phone: str, lock) -> None:
        try:
            lock.release()
        finally:
            with self._guard:
                ent = self._locks.get(phone)
                if ent is not None and ent[0] is lock:
                    ent[1] -= 1
                    if ent[1] <= 0:
                        del self._locks[phone]


_PHONE_LOCKS = _PhoneLocks()


class phone_intake_lock:
    """Serialize intake check+insert per phone (unified scope).

    Acquire BEFORE idempotency/active-visit checks, hold through commit:
    PG = pg_advisory_xact_lock (cross-process, released at txn end) PLUS
    the process lock; SQLite = process lock only. Advisory failure logs
    and falls back to process lock (never 500s intake).
    """
    def __init__(self, db, phone: str):
        self.db = db
        self.phone = phone or ""
        self._lock = None

    def __enter__(self):
        self._lock = _PHONE_LOCKS.acquire(self.phone)
        try:
            bind = getattr(self.db, "bind", None)
            dialect = getattr(getattr(bind, "dialect", None), "name", "")
            if dialect == "postgresql":
                self.db.execute(text("SELECT pg_advisory_xact_lock(:k)"),
                                {"k": _phone_lock_key(self.phone)})
        except Exception:
            logger.warning("phone_intake_lock: advisory lock unavailable; process lock only", exc_info=True)
        return self

    def __exit__(self, exc_type, exc, tb):
        if self._lock is not None:
            _PHONE_LOCKS.release(self.phone, self._lock)
            self._lock = None
        return False


def is_token_unique_violation(exc: BaseException) -> bool:
    msg = str(getattr(exc, "orig", exc)).lower()
    if "uq_patients_dept_day_token" in msg:
        return True
    # SQLite reports columns, not the index name.
    return ("patients.department" in msg and "token_day" in msg
            and "token_number" in msg)


ROOM_SERVICE_INDEX_NAME = "uq_room_services_room_service"

# Critical invariants that must never be silently claimed when the live
# catalog disagrees. Each spec: table, expected columns (ordered), unique,
# and the expected partial predicate (None = no predicate allowed).
CRITICAL_INDEXES = (
    {
        "name": INTAKE_KEY_INDEX_NAME,
        "table": "patients",
        "columns": ["intake_key"],
        "unique": True,
        "predicate": None,
    },
    {
        "name": TOKEN_INDEX_NAME,
        "table": "patients",
        "columns": ["department", "token_day", "token_number"],
        "unique": True,
        "predicate": None,
    },
    {
        "name": R2_ACTIVE_INDEX_NAME,
        "table": "assignments",
        "columns": ["patient_id"],
        "unique": True,
        "predicate": "status = 'active'",
    },
    {
        "name": ROOM_SERVICE_INDEX_NAME,
        "table": "room_services",
        "columns": ["room_id", "service_code"],
        "unique": True,
        "predicate": None,
    },
)
_CRITICAL_BY_NAME = {spec["name"]: spec for spec in CRITICAL_INDEXES}


def _normalize_predicate(value) -> str | None:
    """Normalize an inspector predicate to comparable text (or None)."""
    if value is None:
        return None
    text_value = str(value).strip()
    # Inspector on PG returns e.g. "(status = 'active'::text)"; SQLite returns
    # the DDL text. Collapse whitespace/quotes/casts for comparison only.
    # Loop12 chunk A (order matters): convert double-quoted *literals*
    # (after '=', '(' or ',') and E-strings BEFORE stripping identifier
    # quotes, collapse spaced casts, then remove cast suffixes. Bounded
    # replacements keep values like 'active' (contains e') intact.
    import re as _re
    # Loop22 chunk A: quote-unify + park on the ORIGINAL text first, so
    # lowercasing/whitespace-collapse below never rewrite literal content
    # ('Active' != 'active', 'A  B' != 'A B'). The later transforms then
    # see only placeholders for literals (loop21 park, moved earlier).
    _working = _re.sub(r'([=\(,])\s*"([^"]*)"', r"\1'\2'", text_value)
    # Loop23 chunk D: fold E-string literals to standard form first:
    # E'it\\'s' == 'it''s' and E'a\\\\b' == 'a\\b' in PG; only
    # e-prefixed literals fold, standard literals untouched.
    _working = _re.sub(r"([=(,\s]|^)(?:e)'((?:\\.|''|[^'])*)'", lambda m: m.group(1) + "'" + m.group(2).replace('\\\\', '\x03').replace("\\'", "''").replace('\x03', '\\') + "'", _working, flags=_re.IGNORECASE)
    _working = _re.sub(r"(?<=[=(,\s])e'", "'", _working)
    _lits = []
    def _park(m):
        _lits.append(m.group(0))
        return f"\x01{len(_lits) - 1}\x02"
    _working = _re.sub(r"'(?:[^']|'')*'", _park, _working)
    _working = _working.replace('"', "")
    lowered = " ".join(_working.lower().split())
    lowered = lowered.replace(" ::", "::").replace(":: ", "::")
    # Loop16 chunk A: whitespace INSIDE a cast name ("::char\nacter") is
    # collapsed by the split-join above into "char acter"; remove spaces
    # between letters of the cast token right after :: so the fixpoint
    # regex below sees the real type name.
    lowered = _re.sub(r"::([a-z][a-z ]*?)(?=\s*(?:\(|=|<>|and\b|$|\)))", lambda m: "::" + m.group(1).replace(" ", ""), lowered)
    # Loop17 chunk A: same intra-token whitespace inside the pg_catalog
    # prefix itself ("::pg_\ncatalog.text").
    lowered = lowered.replace("pg_ catalog.", "pg_catalog.")
    # Loop18 chunk A: whitespace around the dot in a schema-qualified
    # cast ("::pg_catalog . text") -- collapse it before the regex.
    lowered = _re.sub(r"::\s*([a-z_]+)\s*\.\s*", r"::\1.", lowered)
    # Loop19 chunk A: combined intra-token + dot-space corruption
    # ("::pg_ catalog . text"): the loop17 'pg_ catalog.' fix above only
    # matches the dot glued to 'catalog', so with a spaced dot it never
    # fires and loop18's dot-collapse leaves 'pg_ catalog.' behind,
    # which the cast regex cannot match. Repeat both collapses to a
    # fixpoint (bounded) so combined variants normalize too.
    for _ in range(3):
        _new = _re.sub(r"::\s*([a-z_]+)\s*\.\s*", r"::\1.", lowered)
        _new = _new.replace("pg_ catalog.", "pg_catalog.")
        # 'pg_ catalog .' (space before dot): dot-collapse cannot match
        # a prefix token containing a space; glue it directly.
        _new = _new.replace("pg_ catalog .", "pg_catalog.")
        if _new == lowered:
            break
        lowered = _new
    # Loop20 chunk A: the loop16 intra-cast glue runs BEFORE the
    # loop18/19 dot-collapse, so '::pg_catalog . characte r varying'
    # reaches it with the type name still space-corrupted AND prefixed
    # behind a spaced dot, and gluing the whole token mangles it to
    # 'acte r varying'. Re-run the glue AFTER dot-collapse, treating
    # an already-collapsed pg_catalog. prefix separately.
    lowered = _re.sub(r"::pg_catalog\.([a-z][a-z ]*?)(?=\s*(?:\(|=|<>|and\b|$|\)))", lambda m: "::pg_catalog." + m.group(1).replace(" ", ""), lowered)
    lowered = _re.sub(r"::(?!pg_catalog\.)([a-z][a-z ]*?)(?=\s*(?:\(|=|<>|and\b|$|\)))", lambda m: "::" + m.group(1).replace(" ", ""), lowered)
    lowered = lowered.replace("::text", "")
    # Loop13 chunk A (single regex, before piecemeal replaces below can
    # partially strip a cast and leave its parameter digits behind):
    # remove whole string casts incl. optional (n) length, multi-layer.
    # Loop14 chunk A: iterate to fixpoint so chained parameterized casts
    # ("::varchar(10)::text") fully collapse, incl. spaced variants.
    for _ in range(5):
        # Loop33 chunk A: do NOT eat trailing whitespace after the cast
        # name (only space before optional (n)): a mid-string cast
        # ``'a'::pg_catalog.text and x=...`` lost the space before AND,
        # gluing conjuncts (``'a'and x=...``) while ``::text``/end-of
        # string casts kept it -- oracle fuzz found the asymmetry.
        _new = _re.sub(r"::\s*(?:pg_catalog\.)?(character varying|charactervarying|character|varchar|bpchar|char|text)(\s*\(\s*\d+\s*\))?", "", lowered)
        if _new == lowered:
            break
        lowered = _new
    lowered = lowered.replace("!=", "<>")
    # Loop14 chunk A: trailing terminator from raw DDL text.
    lowered = lowered.rstrip(";").strip()
    # Loop10 chunk A: same predicate may omit spaces around '=' (SQLite
    # DDL text / hand-written PG DDL) and PG may cast via ::bpchar.
    # Collapse whitespace around '=' so spacing variants compare equal;
    # genuinely different operators/values stay distinct.
    lowered = lowered.replace("::bpchar", "")
    # Loop13 chunk A: parameterized casts (::varchar(10), ::character(5))
    # must be removed whole -- paren-stripping below otherwise leaves
    # their length digits glued to the literal. Also unify != to <>.
    lowered = lowered.replace("!=", "<>")
    lowered = " ".join(lowered.split())
    # (literals already parked at Loop21 chunk D above; operator-spacing
    # and AND transforms below never see inside a literal)
    # not only '=' -- PG inspector returns spaced forms (``status <> 'x'``)
    # while specs/DDL may be glued (``status<>'x'``); operator identity and
    # operands stay distinct.
    lowered = _re.sub(r"\s*(<=|>=|<>|<|>|=)\s*", r"\1", lowered)
    # Loop22 chunk D: whitespace before ',' is spacing outside literals
    # (literals parked) -- 'in ( 'a' , 'x' )' == "in ('a','x')"; comma
    # itself and operand order stay significant.
    lowered = _re.sub(r"\s*,\s*", ",", lowered)
    # only at the ends; stripping ends left "status) = 'active" behind.
    lowered = lowered.replace("(", "").replace(")", "")
    # Loop15 chunk A: paren removal can expose a fresh space after '=';
    # collapse operators/spacing once more before conjunct handling.
    lowered = " ".join(lowered.split()).strip()
    lowered = _re.sub(r"\s*(<=|>=|<>|<|>|=)\s*", r"\1", lowered)
    # Loop11 chunk A: remaining rendering variants of the same predicate:
    # trivially-true conjuncts ("and true" / "true and"), schema-qualified
    # identifiers ("public.assignments.status" -> "status"), and AND
    # conjunct order. Normalize all three; different conjunct sets or
    # operators still compare unequal.
    lowered = lowered.replace(" and true", "").replace("true and ", "")
    lowered = " and ".join(seg.split(".")[-1] if "=" not in seg else seg[: seg.rindex("=")].split(".")[-1] + seg[seg.rindex("="):]
                        for seg in lowered.split(" and "))
    parts = sorted(p.strip() for p in lowered.split(" and ") if p.strip())
    # Loop21 chunk A: a duplicated conjunct ('status=\'active\' AND
    # status=\'active\'', hand-written DDL) is the same predicate as
    # the single form; after sorting, exact duplicates are adjacent,
    # drop them. Different conjunct sets still compare unequal.
    parts = [p for i, p in enumerate(parts) if i == 0 or p != parts[i - 1]]
    lowered = " and ".join(parts)
    # Loop21 chunk A: restore literals verbatim (see park above). Dedup
    # above compares placeholders, so equal literals parked at different
    # indexes survive it; dedup on per-part restored text (never re-split
    # restored text, or a literal containing ' and ' would break apart).
    def _restore_part(p):
        return _re.sub(r"\x01(\d+)\x02", lambda m: _lits[int(m.group(1))], p)
    _rp = sorted(_restore_part(p) for p in parts)
    _rp = [p for i, p in enumerate(_rp) if i == 0 or p != _rp[i - 1]]
    lowered = " and ".join(_rp)
    return lowered or None


def _inspector_index_mismatches(spec, live, dialect_name: str) -> list[str]:
    """Compare one live inspector index dict against a critical spec."""
    problems = []
    if list(live.get("column_names") or []) != list(spec["columns"]):
        problems.append(
            f"columns={live.get('column_names')} expected={spec['columns']}"
        )
    if bool(live.get("unique")) != bool(spec["unique"]):
        problems.append(f"unique={live.get('unique')} expected={spec['unique']}")
    dialect_options = live.get("dialect_options") or {}
    raw_predicate = None
    for key in (f"{dialect_name}_where", "where"):
        if dialect_options.get(key) is not None:
            raw_predicate = dialect_options[key]
            break
    live_predicate = _normalize_predicate(raw_predicate)
    expected_predicate = _normalize_predicate(spec["predicate"])
    if live_predicate != expected_predicate:
        problems.append(
            f"predicate={live_predicate!r} expected={expected_predicate!r}"
        )
    return problems


def verify_critical_indexes(bind=None, inspector=None) -> dict:
    """Read-only verification of CRITICAL_INDEXES against the live catalog.

    Returns {name: {status: ok|missing|mismatch|skipped, problems: [...]}}.
    ``skipped`` = table/columns absent (pre-migration DB; ensure_schema /
    create_all have not run yet) -- not a claim either way. Never writes.
    """
    from sqlalchemy import inspect as _inspect

    bind = bind if bind is not None else engine
    inspector = inspector if inspector is not None else _inspect(bind)
    dialect_name = getattr(bind.dialect, "name", "") if hasattr(bind, "dialect") else ""
    if not dialect_name:
        try:
            dialect_name = _inspect(bind).bind.dialect.name
        except Exception:
            dialect_name = ""
    tables = set(inspector.get_table_names())
    report = {}
    for spec in CRITICAL_INDEXES:
        name, table = spec["name"], spec["table"]
        if table not in tables:
            report[name] = {"status": "skipped", "problems": [f"table {table} missing"]}
            continue
        cols = {c["name"] for c in inspector.get_columns(table)}
        if not set(spec["columns"]) <= cols:
            report[name] = {
                "status": "skipped",
                "problems": [f"{table} missing columns {sorted(set(spec['columns']) - cols)}"],
            }
            continue
        live = next(
            (i for i in inspector.get_indexes(table) if i.get("name") == name), None
        )
        if live is None:
            report[name] = {"status": "missing", "problems": ["index absent"]}
            continue
        problems = _inspector_index_mismatches(spec, live, dialect_name)
        report[name] = {
            "status": "mismatch" if problems else "ok",
            "problems": problems,
        }
    return report


def doctor_report(bind=None) -> dict:
    """Internal read-only schema doctor (no public endpoint).

    Reports: missing columns (declared metadata vs live catalog, per table),
    critical-index status (ok/missing/mismatch/skipped with problems),
    remaining duplicate active assignments per patient, assignments whose
    status is active-like but non-canonical casing (``Active``/``ACTIVE`` --
    they bypass the exact-match partial index and the R2 cleanup),
    rooms with no RoomState row (plus ``rooms_missing_room_state_active``:
    the subset still marked active -- old inactive rooms never block a
    clean report), patients with NULL created_at, NULL counts
    for BACKFILL_NULLABLE_COLUMNS, orphan RoomStaffAssignment.user_id
    values, FK-orphan assignments/room_events (parent room or patient
    deleted; detection-only, never auto-deleted here), normalized
    duplicate (room_id, service_code) RoomService rows (``.strip().lower()``
    -- the shape read paths treat as one service, detection-only: exact
    duplicates keep the long-standing key + cleanup semantics), duplicate
    RoomService rows, and
    duplicate (department, ICT-day, token_number) patient tokens. The
    token check groups by the stored ``token_day`` column when present
    (chunk-D: uses uq_patients_dept_day_token instead of an expression
    seq scan, and reports the day the unique actually enforces); the
    ICT-expression form remains the fallback for pre-token_day DBs. The
    token check is detection-only in this lane (no constraint/backfill
    yet -- see design note in cleanup_duplicate_room_services docs).
    Never writes and never repairs; safe on any DB state.
    """
    from sqlalchemy import inspect as _inspect

    bind = bind if bind is not None else engine
    inspector = _inspect(bind)
    tables = set(inspector.get_table_names())
    missing_columns = {}
    for table in Base.metadata.sorted_tables:
        if table.name not in tables:
            missing_columns[table.name] = ["<table missing>"]
            continue
        live_cols = {c["name"] for c in inspector.get_columns(table.name)}
        missing = sorted(set(table.columns.keys()) - live_cols)
        if missing:
            missing_columns[table.name] = missing
    duplicate_actives = []
    noncanonical_statuses = []
    if "assignments" in tables:
        cols = {c["name"] for c in inspector.get_columns("assignments")}
        if {"patient_id", "status"} <= cols:
            with bind.connect() as conn:
                rows = conn.execute(text(
                    "SELECT patient_id, COUNT(*) FROM assignments "
                    "WHERE LOWER(status) = 'active' GROUP BY patient_id HAVING COUNT(*) > 1 "
                    "ORDER BY patient_id"
                )).all()
                duplicate_actives = [
                    {"patient_id": pid, "active_count": int(count)}
                    for pid, count in rows
                ]
                noncanonical_statuses = [
                    {"status": status, "count": int(count)}
                    for status, count in conn.execute(text(
                        "SELECT status, COUNT(*) FROM assignments "
                        "WHERE LOWER(status) = 'active' AND status <> 'active' "
                        "GROUP BY status ORDER BY status"
                    )).all()
                ]
    rooms_missing_room_state = []
    rooms_missing_room_state_active = []
    if {"rooms", "room_states"} <= tables:
        room_cols = {c["name"] for c in inspector.get_columns("rooms")}
        state_cols = {c["name"] for c in inspector.get_columns("room_states")}
        if {"id"} <= room_cols and "room_id" in state_cols:
            with bind.connect() as conn:
                rooms_missing_room_state = [
                    {"room_id": rid}
                    for (rid,) in conn.execute(text(
                        "SELECT r.id FROM rooms r WHERE NOT EXISTS "
                        "(SELECT 1 FROM room_states s WHERE s.room_id = r.id) ORDER BY r.id"
                    )).all()
                ]
                # Active subset (chunk B): a decommissioned room without a
                # state row is history, not a boot blocker; still-active
                # ones are what dispatch/CAS would trip on. NULL is_active
                # (pre-backfill legacy) counts as active (model default).
                if "is_active" in room_cols:
                    _active_sql = (
                        "SELECT r.id FROM rooms r WHERE NOT EXISTS "
                        "(SELECT 1 FROM room_states s WHERE s.room_id = r.id) "
                        "AND (r.is_active IS NULL OR r.is_active = TRUE) "
                        "ORDER BY r.id"
                    ) if bind.dialect.name == "postgresql" else (
                        "SELECT r.id FROM rooms r WHERE NOT EXISTS "
                        "(SELECT 1 FROM room_states s WHERE s.room_id = r.id) "
                        "AND (r.is_active IS NULL OR r.is_active = 1) "
                        "ORDER BY r.id"
                    )
                    rooms_missing_room_state_active = [
                        {"room_id": rid}
                        for (rid,) in conn.execute(text(_active_sql)).all()
                    ]
                else:
                    rooms_missing_room_state_active = list(rooms_missing_room_state)
    null_created_at_patients = 0
    if "patients" in tables:
        patient_cols = {c["name"] for c in inspector.get_columns("patients")}
        if "created_at" in patient_cols:
            with bind.connect() as conn:
                null_created_at_patients = int(conn.execute(text(
                    "SELECT COUNT(*) FROM patients WHERE created_at IS NULL"
                )).scalar() or 0)
    orphan_room_staff_assignments = []
    if {"room_staff_assignments", "users"} <= tables:
        rsa_cols = {c["name"] for c in inspector.get_columns("room_staff_assignments")}
        user_cols = {c["name"] for c in inspector.get_columns("users")}
        if "user_id" in rsa_cols and "id" in user_cols:
            with bind.connect() as conn:
                orphan_room_staff_assignments = [
                    {"id": int(row_id), "user_id": int(user_id)}
                    for row_id, user_id in conn.execute(text(
                        "SELECT a.id, a.user_id FROM room_staff_assignments a "
                        "WHERE a.user_id IS NOT NULL AND NOT EXISTS "
                        "(SELECT 1 FROM users u WHERE u.id = a.user_id) ORDER BY a.id"
                    )).all()
                ]
    # Chunk B: FK orphans left by deleted rooms/patients (raw-SQL deletes,
    # restored dumps, FK-off SQLite writers). Detection-only: doctor never
    # deletes history here; an operator decides. NULL FKs are valid
    # (room_events.room_id/assignment_id are nullable by design).
    orphan_assignments = []
    if "assignments" in tables:
        a_cols = {c["name"] for c in inspector.get_columns("assignments")}
        if {"id", "patient_id", "room_id"} <= a_cols:
            with bind.connect() as conn:
                sql = (
                    "SELECT a.id, a.patient_id, a.room_id FROM assignments a "
                    "LEFT JOIN patients p ON p.id = a.patient_id "
                    "LEFT JOIN rooms r ON r.id = a.room_id WHERE "
                    "(a.patient_id IS NOT NULL AND p.id IS NULL) OR "
                    "(a.room_id IS NOT NULL AND r.id IS NULL) ORDER BY a.id"
                )
                need_p = "patients" in tables
                need_r = "rooms" in tables
                if need_p and need_r:
                    orphan_assignments = [
                        {"id": int(i), "patient_id": pid, "room_id": rid}
                        for i, pid, rid in conn.execute(text(sql)).all()
                    ]
    orphan_room_events = []
    if "room_events" in tables:
        e_cols = {c["name"] for c in inspector.get_columns("room_events")}
        if {"id", "patient_id", "room_id", "assignment_id"} <= e_cols and {"patients", "rooms", "assignments"} <= tables:
            with bind.connect() as conn:
                orphan_room_events = [
                    {"id": int(i), "patient_id": pid, "room_id": rid, "assignment_id": aid}
                    for i, pid, rid, aid in conn.execute(text(
                        "SELECT e.id, e.patient_id, e.room_id, e.assignment_id FROM room_events e "
                        "LEFT JOIN patients p ON p.id = e.patient_id "
                        "LEFT JOIN rooms r ON r.id = e.room_id "
                        "LEFT JOIN assignments a ON a.id = e.assignment_id WHERE "
                        "(e.patient_id IS NOT NULL AND p.id IS NULL) OR "
                        "(e.room_id IS NOT NULL AND r.id IS NULL) OR "
                        "(e.assignment_id IS NOT NULL AND a.id IS NULL) "
                        "ORDER BY e.id"
                    )).all()
                ]
    null_counts = {}
    for table_name, column_name, _fill in BACKFILL_NULLABLE_COLUMNS:
        if table_name in tables and column_name in {
            c["name"] for c in inspector.get_columns(table_name)
        }:
            with bind.connect() as conn:
                count = int(conn.execute(text(
                    f"SELECT COUNT(*) FROM {table_name} WHERE {column_name} IS NULL"
                )).scalar() or 0)
            if count:
                null_counts[f"{table_name}.{column_name}"] = count
    duplicate_room_services = []
    if "room_services" in tables:
        rs_cols = {c["name"] for c in inspector.get_columns("room_services")}
        if {"id", "room_id", "service_code"} <= rs_cols:
            with bind.connect() as conn:
                duplicate_room_services = [
                    {
                        "room_id": rid,
                        "service_code": code,
                        "count": int(count),
                        "keep_id": int(keep_id),
                    }
                    for rid, code, count, keep_id in conn.execute(text(
                        "SELECT room_id, service_code, COUNT(*), MIN(id) "
                        "FROM room_services GROUP BY room_id, service_code "
                        "HAVING COUNT(*) > 1 ORDER BY room_id, service_code"
                    )).all()
                ]
    # Chunk B (detection-only): duplicates under strip().lower() -- the
    # shape read paths treat as one service (rooms_api._normalize_service
    # minus its alias map). Exact dupes above keep locked cleanup
    # semantics; this group only adds mixed-stored-form groups (pure
    # exact groups are already reported there) and blocks ok on its own.
    duplicate_room_services_normalized = []
    if "room_services" in tables:
        rs_cols = {c["name"] for c in inspector.get_columns("room_services")}
        if {"id", "room_id", "service_code"} <= rs_cols:
            with bind.connect() as conn:
                norm_sql = (
                    "SELECT room_id, LOWER(TRIM(service_code)) AS code, COUNT(*), "
                    "MIN(id), COUNT(DISTINCT service_code) FROM room_services "
                    "GROUP BY room_id, LOWER(TRIM(service_code)) "
                    "HAVING COUNT(*) > 1 ORDER BY room_id, code"
                )
                for rid, code, count, keep_id, distinct_forms in conn.execute(text(norm_sql)).all():
                    if int(distinct_forms) <= 1:
                        continue  # pure exact-dup group: reported above
                    duplicate_room_services_normalized.append({
                        "room_id": rid, "service_code": code,
                        "count": int(count), "keep_id": int(keep_id),
                    })
    duplicate_tokens = []
    if "patients" in tables:
        patient_cols = {c["name"] for c in inspector.get_columns("patients")}
        # Chunk D: when the stored token_day column exists it is the day
        # the unique index enforces. Grouping by it can use
        # uq_patients_dept_day_token (measured 772ms seq/hash -> index-only
        # group aggregate path on 100k PG) and never disagrees with the
        # constraint. Pre-token_day DBs keep the ICT-expression fallback.
        if {"department", "token_number", "token_day"} <= patient_cols:
            with bind.connect() as conn:
                duplicate_tokens = [
                    {
                        "department": dept,
                        "token_day": str(day),
                        "token_number": int(token),
                        "count": int(count),
                    }
                    for dept, day, token, count in conn.execute(text(
                        "SELECT department, token_day, token_number, COUNT(*) "
                        "FROM patients WHERE token_day IS NOT NULL "
                        "GROUP BY department, token_day, token_number "
                        "HAVING COUNT(*) > 1 ORDER BY department, token_number"
                    )).all()
                ]
        elif {"department", "token_number", "created_at"} <= patient_cols:
            # Hospital day is ICT (UTC+7): a token belongs to the ICT
            # calendar day of created_at, matching _today_start_utc() in
            # main.py/rooms_api.py. Portable: shift by +25200s in SQL.
            with bind.connect() as conn:
                duplicate_tokens = [
                    {
                        "department": dept,
                        "token_day": str(day),
                        "token_number": int(token),
                        "count": int(count),
                    }
                    for dept, day, token, count in conn.execute(text(
                        "SELECT department, "
                        "DATE(substr(created_at,1,19), '+25200 seconds'), token_number, COUNT(*) "
                        "FROM patients WHERE created_at IS NOT NULL "
                        "GROUP BY department, DATE(substr(created_at,1,19), '+25200 seconds'), token_number "
                        "HAVING COUNT(*) > 1 ORDER BY department, token_number"
                    )).all()
                ] if bind.dialect.name == "sqlite" else []
                if bind.dialect.name == "postgresql":
                    with bind.connect() as conn2:
                        duplicate_tokens = [
                            {
                                "department": dept,
                                "token_day": str(day),
                                "token_number": int(token),
                                "count": int(count),
                            }
                            for dept, day, token, count in conn2.execute(text(
                                "SELECT department, "
                                "(created_at + INTERVAL '25200 seconds')::date, token_number, COUNT(*) "
                                "FROM patients WHERE created_at IS NOT NULL "
                                "GROUP BY department, (created_at + INTERVAL '25200 seconds')::date, token_number "
                                "HAVING COUNT(*) > 1 ORDER BY department, token_number"
                            )).all()
                        ]
    critical = verify_critical_indexes(bind=bind, inspector=inspector)
    # Loop6 chunk B: `ok` only reflects groups with a safe remediation
    # path in this module (backfill/cleanup/ensure + operator renumber
    # for tokens). Detection-only groups below are still reported in
    # full but must not pin ok=False forever with no supported fix:
    # noncanonical_active_statuses (no normalizer exists),
    # orphan_assignments / orphan_room_events /
    # orphan_room_staff_assignments (history; deletion is an operator
    # policy decision), duplicate_room_services_normalized (mixed-form
    # rows; exact-form cleanup semantics are locked, see loop2).
    ok = (
        not missing_columns
        and all(v["status"] == "ok" for v in critical.values())
        and not duplicate_actives
        and not rooms_missing_room_state_active
        and not null_created_at_patients
        and not null_counts
        and not duplicate_room_services
        and not duplicate_tokens
    )
    return {
        "ok": ok,
        "dialect": getattr(bind.dialect, "name", None) if hasattr(bind, "dialect") else None,
        "missing_columns": missing_columns,
        "critical_indexes": critical,
        "duplicate_active_assignments": duplicate_actives,
        "noncanonical_active_statuses": noncanonical_statuses,
        "rooms_missing_room_state": rooms_missing_room_state,
        "rooms_missing_room_state_active": rooms_missing_room_state_active,
        "orphan_assignments": orphan_assignments,
        "orphan_room_events": orphan_room_events,
        "null_created_at_patients": null_created_at_patients,
        "null_counts": null_counts,
        "orphan_room_staff_assignments": orphan_room_staff_assignments,
        "duplicate_room_services": duplicate_room_services,
        "duplicate_room_services_normalized": duplicate_room_services_normalized,
        "duplicate_tokens": duplicate_tokens,
    }


def cleanup_duplicate_active_assignments(bind=None) -> int:
    """R2 startup cleanup (idempotent): for each patient with >1 active
    Assignment, keep the newest (max assigned_at, then max id) active and
    close every older duplicate (status='closed', closed_at=now,
    reason='duplicate_active_cleanup'). Nothing is deleted. Runs inside a
    single transaction. Returns the number of rows closed.

    Call BEFORE creating ``uq_assignments_one_active_per_patient`` on a
    pre-existing DB; safe no-op when there are no duplicates or the
    assignments table/columns do not exist yet.
    """
    bind = bind if bind is not None else engine
    from sqlalchemy import inspect as _inspect

    inspector = _inspect(bind)
    if "assignments" not in inspector.get_table_names():
        return 0
    cols = {c["name"] for c in inspector.get_columns("assignments")}
    if not {"patient_id", "status", "assigned_at", "closed_at", "reason"} <= cols:
        return 0
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    closed = 0
    with bind.begin() as conn:
        dup_patients = conn.execute(text(
            "SELECT patient_id FROM assignments WHERE status = 'active' "
            "GROUP BY patient_id HAVING COUNT(*) > 1"
        )).scalars().all()
        for pid in dup_patients:
            rows = conn.execute(text(
                "SELECT id FROM assignments WHERE patient_id = :pid "
                # Portable NULLS LAST: PG sorts NULLs FIRST on DESC, SQLite
                # LAST here -- a legacy NULL assigned_at must never be kept
                # as 'newest' over a dated row on either dialect (chunk 5).
                "AND status = 'active' ORDER BY (assigned_at IS NULL), "
                "assigned_at DESC, id DESC"
            ), {"pid": pid}).scalars().all()
            for old_id in rows[1:]:  # rows[0] is the newest: keep it active
                result = conn.execute(text(
                    "UPDATE assignments SET status = 'closed', closed_at = :now, "
                    "reason = 'duplicate_active_cleanup' "
                    "WHERE id = :id AND status = 'active'"
                ), {"now": now, "id": old_id})
                closed += result.rowcount or 0
    if closed:
        logger.warning("R2 cleanup: closed %d duplicate active assignment(s)", closed)
    return closed


# Additive columns ensure_schema (main.py) does NOT cover: rooms columns
# added with the twin that carry a NOT NULL server-side expectation
# (is_active) or map/created fields, plus patients.created_at backfill.
# (table, column, DDL) -- every DDL is nullable or carries a constant
# default, so adding to a populated old table never fails on data.
_ENSURE_COLUMN_ADDITIONS = (
    ("rooms", "department_code", "ALTER TABLE rooms ADD COLUMN department_code VARCHAR"),
    ("rooms", "map_x", "ALTER TABLE rooms ADD COLUMN map_x FLOAT"),
    ("rooms", "map_y", "ALTER TABLE rooms ADD COLUMN map_y FLOAT"),
    ("rooms", "is_active", "ALTER TABLE rooms ADD COLUMN is_active BOOLEAN"),
    ("rooms", "created_at", "ALTER TABLE rooms ADD COLUMN created_at TIMESTAMP"),
    ("patients", "token_day", "ALTER TABLE patients ADD COLUMN token_day DATE"),
)


def ensure_missing_columns(bind=None) -> int:
    """Additively backfill columns main.ensure_schema misses. Idempotent
    and concurrent-safe (inspect-per-column, one transaction per column,
    re-inspect on error like main.ensure_schema). Returns columns added.

    Also backfills NULL marker values introduced by the ADD itself:
    rooms.is_active NULL -> true (1/TRUE per dialect via Python-side value
    bound as parameter would need dialect typing; use SQL literals tried
    in order), patients.created_at NULL -> CURRENT_TIMESTAMP -- every run,
    not only when the column was just added (a crash between ADD and
    backfill in an earlier boot must still heal).
    """
    from sqlalchemy import inspect as _inspect

    bind = bind if bind is not None else engine
    # Loop6 chunk A: the first reflection read can itself hit SQLite
    # 'database is locked' while a concurrent boot holds the write txn;
    # previously that escaped ensure_missing_columns, was swallowed by
    # the caller's guard as a warning, and boot continued on a stale
    # catalog (full-file concurrent test flake). Retry briefly here so
    # the catalog snapshot is trustworthy; the outer ensure_indexes
    # wrapper still retries whole passes on locked errors.
    tables = set()
    for _attempt in range(20):
        try:
            tables = set(_inspect(bind).get_table_names())
            break
        except Exception as _exc:
            if "locked" not in str(_exc).lower() or _attempt == 19:
                raise
            time.sleep(0.25)
    inspector = _inspect(bind)
    added = 0
    for table_name, col_name, ddl in _ENSURE_COLUMN_ADDITIONS:
        if table_name not in tables:
            continue
        # Loop11 chunk A: this per-table reflection sat OUTSIDE any
        # guard -- a locked read here escaped before the DDL try below
        # and crashed the whole ensure pass (outer wrapper retries it,
        # but 6-thread boots hit it repeatedly in full-file runs).
        cols = set()
        for _col_attempt in range(20):
            try:
                cols = {c["name"] for c in inspector.get_columns(table_name)}
                break
            except Exception as _col_exc:
                if "locked" not in str(_col_exc).lower() or _col_attempt == 19:
                    raise
                time.sleep(0.25)
        if col_name in cols:
            continue
        try:
            with bind.begin() as conn:
                conn.execute(text(ddl))
            added += 1
        except Exception:
            # Loop8 chunk A: this re-inspect can itself hit locked while
            # the winning boot's ALTER txn is open; retry briefly before
            # deciding race-vs-real-failure (same shape as loop6/7).
            fresh = set()
            for _re_attempt in range(20):
                try:
                    fresh = {c["name"] for c in _inspect(bind).get_columns(table_name)}
                    break
                except Exception as _re_exc:
                    if "locked" not in str(_re_exc).lower() or _re_attempt == 19:
                        raise
                    time.sleep(0.25)
            if col_name not in fresh:
                raise
            logger.warning(
                "ensure_missing_columns: %s.%s raced another boot; re-checked present",
                table_name, col_name,
            )
    # NULL backfills (run every time; no-op when nothing is NULL).
    # Loop8 chunk A: same locked-retry for this second snapshot; the
    # UPDATE txn below must not run against a stale/failed catalog.
    inspector = _inspect(bind)
    tables = set()
    for _attempt2 in range(20):
        try:
            tables = set(inspector.get_table_names())
            break
        except Exception as _exc2:
            if "locked" not in str(_exc2).lower() or _attempt2 == 19:
                raise
            time.sleep(0.25)
    with bind.begin() as conn:
        if "rooms" in tables and "is_active" in {c["name"] for c in inspector.get_columns("rooms")}:
            # BOOLEAN storage differs: PG stores true/false, SQLite 1/0
            # (and legacy SQLite may hold either). Set via CASE-free pair
            # of dialect literals.
            lit = "TRUE" if bind.dialect.name == "postgresql" else "1"
            conn.execute(text(f"UPDATE rooms SET is_active = {lit} WHERE is_active IS NULL"))
        if "patients" in tables and "created_at" in {c["name"] for c in inspector.get_columns("patients")}:
            conn.execute(text(
                "UPDATE patients SET created_at = CURRENT_TIMESTAMP WHERE created_at IS NULL"
            ))
        # token_day backfill (every run): ICT day of created_at. NULL
        # created_at was just healed to CURRENT_TIMESTAMP above in this
        # txn, so residual NULL token_day falls back to current ICT day
        # (deterministic rule, documented in TOKEN_UNIQUENESS_DESIGN).
        patient_cols = {c["name"] for c in inspector.get_columns("patients")}
        if "patients" in tables and "token_day" in patient_cols:
            if "created_at" in patient_cols:
                if bind.dialect.name == "postgresql":
                    conn.execute(text(
                        "UPDATE patients SET token_day = ((created_at + INTERVAL '25200 seconds')::date) "
                        "WHERE token_day IS NULL AND created_at IS NOT NULL"
                    ))
                else:
                    conn.execute(text(
                        "UPDATE patients SET token_day = DATE(substr(created_at,1,19), '+25200 seconds') "
                        "WHERE token_day IS NULL AND created_at IS NOT NULL"
                    ))
            # Residual NULLs (no created_at column at all on very old DBs,
            # or created_at still NULL) heal to current ICT day instead of
            # staying NULL forever behind the token unique (chunk 5).
            if bind.dialect.name == "postgresql":
                conn.execute(text(
                    "UPDATE patients SET token_day = ((now() + INTERVAL '25200 seconds')::date) "
                    "WHERE token_day IS NULL"
                ))
            else:
                conn.execute(text(
                    "UPDATE patients SET token_day = DATE('now', '+25200 seconds') WHERE token_day IS NULL"
                ))
    return added


def _try_safe_repair_critical_index(spec, live_problems, connection) -> bool:
    """Repair a mismatch ONLY when safe: the squatting index is on the
    correct columns AND the underlying data already satisfies the intended
    invariant. Then DROP+recreate is lossless. Wrong columns (or dirty
    data) => leave untouched (caller logs ERROR). Returns True if repaired.
    Runs inside the caller's transaction/savepoint.
    """
    from sqlalchemy import inspect as _inspect

    insp = _inspect(connection)
    live = next((i for i in insp.get_indexes(spec["table"]) if i.get("name") == spec["name"]), None)
    if live is None:
        return False
    if list(live.get("column_names") or []) != list(spec["columns"]):
        return False
    # Data must already satisfy the invariant, else a unique rebuild fails.
    if spec["name"] == INTAKE_KEY_INDEX_NAME:
        dupes = connection.execute(text(
            "SELECT COUNT(*) FROM (SELECT intake_key FROM patients "
            "WHERE intake_key IS NOT NULL GROUP BY intake_key HAVING COUNT(*) > 1)"
        )).scalar()
        if dupes:
            return False
    if spec["name"] == TOKEN_INDEX_NAME:
        dupes = connection.execute(text(
            "SELECT COUNT(*) FROM (SELECT department, token_day, token_number FROM patients "
            "WHERE token_day IS NOT NULL GROUP BY department, token_day, token_number HAVING COUNT(*) > 1)"
        )).scalar()
        if dupes:
            return False
    if spec["name"] == R2_ACTIVE_INDEX_NAME:
        dupes = connection.execute(text(
            "SELECT COUNT(*) FROM (SELECT patient_id FROM assignments "
            "WHERE status = 'active' GROUP BY patient_id HAVING COUNT(*) > 1)"
        )).scalar()
        if dupes:
            return False
    # Loop4 chunk D: this branch was missing for uq_room_services_* -- a
    # same-columns non-unique squatter on a dirty DB passed the column
    # check, got DROPped, then the unique recreate failed on dupes
    # (savepoint rolled back, but every boot logged a traceback repair
    # attempt instead of a clean refusal).
    if spec["name"] == ROOM_SERVICE_INDEX_NAME:
        dupes = connection.execute(text(
            "SELECT COUNT(*) FROM (SELECT room_id, service_code FROM room_services "
            "GROUP BY room_id, service_code HAVING COUNT(*) > 1)"
        )).scalar()
        if dupes:
            return False
    # Correct columns + clean data: drop squatter, recreate per metadata.
    table = Base.metadata.tables[spec["table"]]
    index = next(i for i in table.indexes if i.name == spec["name"])
    index.drop(bind=connection, checkfirst=True)
    index.create(bind=connection, checkfirst=False)
    logger.warning(
        "ensure_indexes: safely repaired critical index %s "
        "(was %s; correct columns + clean data, recreated per metadata)",
        spec["name"], "; ".join(live_problems),
    )
    return True


# DB-DEEP2 Lane 3: legacy nullable columns whose NULLs are pure absence of
# a value every current writer always sets (status/priority defaults in the
# models, booleans default True, created_at default now). Fill value is a
# SQL literal per dialect family resolved at runtime ("__bool_true__" and
# "__current_timestamp__" are tokens, everything else is a quoted literal).
BACKFILL_NULLABLE_COLUMNS = (
    ("patients", "status", "'waiting'"),
    ("patients", "priority", "'regular'"),
    ("patients", "created_at", "__current_timestamp__"),
    ("departments", "is_active", "__bool_true__"),
    ("users", "is_active", "__bool_true__"),
    ("doctors", "is_available", "__bool_true__"),
    ("opd_schedules", "is_active", "__bool_true__"),
    ("rooms", "is_active", "__bool_true__"),
)


def _backfill_literal(fill: str, dialect_name: str) -> str:
    if fill == "__bool_true__":
        return "TRUE" if dialect_name == "postgresql" else "1"
    if fill == "__current_timestamp__":
        return "CURRENT_TIMESTAMP"
    return fill


def backfill_null_markers(bind=None) -> dict:
    """Fill NULLs in BACKFILL_NULLABLE_COLUMNS (idempotent, one txn).

    Returns {"table.column": rows_changed}. Missing tables/columns are
    skipped silently (pre-migration DBs); the caller (ensure path) runs
    this BEFORE tighten_not_null_columns so the ALTER sees clean data.
    """
    from sqlalchemy import inspect as _inspect

    bind = bind if bind is not None else engine
    inspector = _inspect(bind)
    tables = set(inspector.get_table_names())
    changed = {}
    with bind.begin() as conn:
        for table_name, column_name, fill in BACKFILL_NULLABLE_COLUMNS:
            if table_name not in tables:
                continue
            cols = {c["name"] for c in inspector.get_columns(table_name)}
            if column_name not in cols:
                continue
            literal = _backfill_literal(fill, bind.dialect.name)
            result = conn.execute(text(
                f"UPDATE {table_name} SET {column_name} = {literal} "
                f"WHERE {column_name} IS NULL"
            ))
            if result.rowcount:
                changed[f"{table_name}.{column_name}"] = result.rowcount
    if changed:
        logger.warning("backfill_null_markers: filled %s", changed)
    return changed


def tighten_not_null_columns(bind=None) -> dict:
    """Best-effort SET NOT NULL on backfilled columns, Postgres only.

    SQLite cannot ALTER COLUMN (would need a table rebuild -- out of
    scope, never attempted here); there the model metadata governs new
    tables and old tables are logged once as skipped. On Postgres each
    column is re-counted first: any remaining NULL (e.g. a concurrent
    writer inserted after backfill) logs ERROR and skips that column
    instead of crashing boot. Returns {"table.column": status} with
    status in {tightened, already_not_null, skipped_sqlite,
    skipped_remaining_nulls, skipped_missing}.
    """
    from sqlalchemy import inspect as _inspect

    bind = bind if bind is not None else engine
    inspector = _inspect(bind)
    tables = set(inspector.get_table_names())
    result = {}
    dialect = bind.dialect.name
    for table_name, column_name, _fill in BACKFILL_NULLABLE_COLUMNS:
        key = f"{table_name}.{column_name}"
        if table_name not in tables:
            result[key] = "skipped_missing"
            continue
        col = next(
            (c for c in inspector.get_columns(table_name)
             if c["name"] == column_name),
            None,
        )
        if col is None:
            result[key] = "skipped_missing"
            continue
        if not col.get("nullable", True):
            result[key] = "already_not_null"
            continue
        if dialect != "postgresql":
            result[key] = "skipped_sqlite"
            continue
        with bind.begin() as conn:
            remaining = int(conn.execute(text(
                f"SELECT COUNT(*) FROM {table_name} WHERE {column_name} IS NULL"
            )).scalar() or 0)
            if remaining:
                logger.error(
                    "tighten_not_null_columns: %s still has %d NULL(s) "
                    "after backfill; skipping SET NOT NULL",
                    key, remaining,
                )
                result[key] = "skipped_remaining_nulls"
                continue
            conn.execute(text(
                f"ALTER TABLE {table_name} ALTER COLUMN {column_name} SET NOT NULL"
            ))
            result[key] = "tightened"
    return result


TOKEN_UNIQUENESS_DESIGN = (
    "Implemented: patients.token_day (DATE, nullable) = ICT day of created_at, "
    "backfilled in ensure_missing_columns (NULL created_at first healed to "
    "CURRENT_TIMESTAMP, then ICT day; any residual NULL -> current ICT day). "
    "Unique uq_patients_dept_day_token(department, token_day, token_number) "
    "is CRITICAL: dirty DBs with pre-existing duplicates skip it + ERROR log "
    "in ensure_indexes (no crash boot, no silent renumber). Both writers "
    "set token_day and retry allocation on token-unique IntegrityError "
    "(bounded), then 409."
)


def cleanup_duplicate_room_services(bind=None) -> int:
    """Explicit-only RoomService dedupe (DB-DEEP2 Lane 2). Idempotent.

    RoomService has no archived/reason/status column, so there is no
    no-delete freeze available without a schema change; true exact
    duplicates (same room_id + stored service_code) are therefore
    DELETED, keeping the smallest id per group (the representative row
    every read path already effectively sees first). Distinct avg_minutes
    on a deleted duplicate is lost -- that is precisely why this never
    runs at boot: an operator runs it deliberately after doctor_report
    shows duplicate_room_services, then ensure_indexes() can build
    uq_room_services_room_service. Returns rows deleted.
    """
    bind = bind if bind is not None else engine
    from sqlalchemy import inspect as _inspect

    inspector = _inspect(bind)
    if "room_services" not in inspector.get_table_names():
        return 0
    cols = {c["name"] for c in inspector.get_columns("room_services")}
    if not {"id", "room_id", "service_code"} <= cols:
        return 0
    deleted = 0
    with bind.begin() as conn:
        rows = conn.execute(text(
            "SELECT room_id, service_code, MIN(id) FROM room_services "
            "GROUP BY room_id, service_code HAVING COUNT(*) > 1"
        )).all()
        for room_id, service_code, keep_id in rows:
            # NULL service_code groups together in GROUP BY, but
            # ``service_code = NULL`` never matches -- legacy NULL-code
            # rows would be reported by doctor forever yet deleted by
            # nobody (loop3 chunk D). IS NULL branch keeps cleanup
            # convergent/idempotent for those groups too.
            if service_code is None:
                result = conn.execute(text(
                    "DELETE FROM room_services WHERE room_id = :rid "
                    "AND service_code IS NULL AND id <> :keep"
                ), {"rid": room_id, "keep": keep_id})
            else:
                result = conn.execute(text(
                    "DELETE FROM room_services WHERE room_id = :rid "
                    "AND service_code = :code AND id <> :keep"
                ), {"rid": room_id, "code": service_code, "keep": keep_id})
            deleted += result.rowcount or 0
    if deleted:
        logger.warning("RoomService cleanup: deleted %d duplicate row(s)", deleted)
    return deleted


def _ensure_indexes_once():
    """Create declared indexes on pre-existing tables.

    ``Base.metadata.create_all`` only creates indexes for tables it creates,
    so composite indexes added later never appear on an existing
    ``queueless.db``. CREATE INDEX IF NOT EXISTS is additive and safe to
    re-run: it never drops or alters columns/data.

    Safe to call at any time: tables that do not exist yet are skipped,
    indexes that already exist are left alone (checkfirst=True), and
    indexes declared on columns a pre-migration DB does not have yet are
    skipped too (CREATE INDEX on a missing column would fail; run
    ensure_schema() first, as main.py startup does). Not called
    automatically here because models are imported after this module, so
    ``Base.metadata`` is still empty at import time.

    Call site (one line, after models are imported and tables exist):
    ``ensure_indexes()`` right after ``Base.metadata.create_all(...)`` /
    ``ensure_schema()`` in main.py (and likewise in import_demo_data.py).
    """
    from sqlalchemy import inspect

    inspector = inspect(engine)
    existing_tables = set(inspector.get_table_names())
    existing_columns = {
        name: {col["name"] for col in inspector.get_columns(name)}
        for name in existing_tables
    }
    # DB-2: backfill columns main.ensure_schema misses (rooms twin cols)
    # and NULL markers, before any index work needs them. Guarded: a
    # failure here must not crash boot before indexes are even attempted.
    try:
        ensure_missing_columns(bind=engine)
    except Exception as _emc_exc:  # never crash startup on column backfill
        # Loop11 chunk A: locked must not be swallowed here either --
        # continuing means indexes on just-added columns are silently
        # skipped this boot. Re-raise locked for the wrapper retry.
        if "locked" in str(_emc_exc).lower():
            raise
        logger.warning("ensure_missing_columns skipped", exc_info=True)
    # Loop8 chunk A: previously the catalog refresh shared that guard,
    # so a locked refresh was swallowed and the stale pre-backfill
    # catalog drove the rest of this pass (the loop7 refresh below
    # usually rescues it, but two locked reads in a row silently
    # skipped indexes on just-added columns). Refresh is now its own
    # step: locked errors propagate to the ensure_indexes wrapper
    # retry; other errors keep the historical warn-and-continue.
    try:
        inspector = inspect(engine)
        existing_tables = set(inspector.get_table_names())
        existing_columns = {
            name: {col["name"] for col in inspector.get_columns(name)}
            for name in existing_tables
        }
    except Exception as _refresh1_exc:
        if "locked" in str(_refresh1_exc).lower():
            raise
        logger.warning("ensure_indexes: catalog refresh after ensure_missing_columns failed", exc_info=True)
    # DB-DEEP2 Lane 3: fill legacy NULL markers, then tighten NOT NULL
    # where the dialect supports ALTER COLUMN (Postgres). Both guarded:
    # a failure logs and boot continues with indexes untouched by it.
    try:
        backfill_null_markers(bind=engine)
    except Exception as _bf_exc:
        # Loop8 chunk A: a locked backfill must not be swallowed here --
        # tighten below would then run against un-backfilled data (on
        # PG it re-counts and skips with ERROR, on SQLite it no-ops,
        # but the pass would silently continue). Locked re-raises so
        # the wrapper retries the whole pass; other errors keep the
        # historical warn-and-continue.
        if "locked" in str(_bf_exc).lower():
            raise
        logger.warning("backfill_null_markers skipped", exc_info=True)
    try:
        tighten_not_null_columns(bind=engine)
    except Exception as _tn_exc:
        # Loop9 chunk A: same shape as backfill above -- a locked
        # tighten must not be swallowed and forgotten; re-raise so the
        # outer wrapper retries the pass (next boot would also heal,
        # but silent-skip is the bug class loop6-8 has been closing).
        if "locked" in str(_tn_exc).lower():
            raise
        logger.warning("tighten_not_null_columns skipped", exc_info=True)
    # Loop7 chunk A: the catalog refresh below had the same swallow-and-
    # continue-on-stale-catalog shape as the loop6 first-inspect bug: a
    # locked read was logged and boot proceeded with pre-backfill
    # columns (indexes on just-added columns silently skipped this
    # boot). Retry the refresh briefly on locked; non-locked errors keep
    # the historical warn-and-continue, and a still-locked refresh
    # re-raises so the outer ensure_indexes wrapper retries the pass.
    _catalog_refreshed = False
    for _refresh_attempt in range(20):
        try:
            inspector = inspect(engine)
            existing_tables = set(inspector.get_table_names())
            existing_columns = {
                name: {col["name"] for col in inspector.get_columns(name)}
                for name in existing_tables
            }
            _catalog_refreshed = True
            break
        except Exception as _refresh_exc:
            if "locked" not in str(_refresh_exc).lower():
                logger.warning("ensure_indexes: catalog refresh after backfill failed", exc_info=True)
                break
            if _refresh_attempt == 19:
                raise
            time.sleep(0.25)
    if not _catalog_refreshed and "locked" in str(locals().get("_refresh_exc", "")).lower():
        raise RuntimeError("ensure_indexes: catalog refresh still locked after retries")
    # R2: run duplicate-active cleanup (own transaction on ``engine``)
    # BEFORE attempting the partial unique index, so a dirty historical DB
    # does not fail startup. Idempotent; only closes (never deletes) older
    # duplicates, keeping the newest active per patient. Guarded: any
    # failure logs and continues - the index guard below then skips the
    # partial index instead of crashing startup.
    try:
        # Cleanup whenever the partial index is missing OR wrong: a
        # same-name squatter (mismatch) previously suppressed cleanup
        # entirely, leaving duplicates invisible to the guard below.
        _r2_status = None
        if "assignments" in existing_tables:
            _r2_status = verify_critical_indexes(bind=engine, inspector=inspector)[R2_ACTIVE_INDEX_NAME]["status"]
        if _r2_status in {"missing", "mismatch"}:
            cleanup_duplicate_active_assignments(bind=engine)
    except Exception as _r2_exc:  # never crash startup on cleanup/index guard
        # Loop9 chunk A: locked here previously meant verify/cleanup was
        # skipped silently and the partial index then also failed/skipped
        # with only a warning -- a boot could finish claiming nothing
        # about the invariant. Locked re-raises for wrapper retry;
        # other errors keep warn-and-continue (guard below still
        # protects the index create).
        if "locked" in str(_r2_exc).lower():
            raise
        logger.warning("R2: duplicate-active cleanup skipped", exc_info=True)
    with engine.begin() as connection:
        # Chunk A (loop3, measured on 100k PG): index.create(checkfirst=True)
        # re-reflects get_indexes per index -- 81 indexes cost ~2.5s of a
        # ~3.0s warm ensure. Snapshot live index names ONCE per table
        # (inside this txn) and skip the create for ordinary indexes
        # already present. Critical indexes keep their live definition
        # check below (fresh inspect), and a concurrent-boot loser still
        # hits the savepoint/retry guard if its snapshot answer raced.
        _live_index_names = {}
        for table in Base.metadata.sorted_tables:
            if table.name not in existing_tables:
                continue
            try:
                _live_index_names[table.name] = {
                    i["name"] for i in inspect(connection).get_indexes(table.name)
                }
            except Exception as _snap_exc:
                # Empty snapshot is the safe direction (falls through to
                # checkfirst create + race guards), but never silent:
                # log which table/why so a locked snapshot is visible.
                logger.warning(
                    "ensure_indexes: index snapshot for %s unavailable "
                    "(%s); falling back to per-index create",
                    table.name, _snap_exc)
                _live_index_names[table.name] = set()
        for table in Base.metadata.sorted_tables:
            if table.name not in existing_tables:
                continue
            for index in table.indexes:
                if not set(index.columns.keys()) <= existing_columns[table.name]:
                    continue
                # Critical-index definition check BEFORE checkfirst create:
                # a same-named live index with wrong columns/unique/predicate
                # must NOT be claimed as the invariant. Log ERROR and skip;
                # never drop/recreate blindly (dirty DBs need human review).
                # Safe repair = only create when entirely absent (below).
                _critical_spec = _CRITICAL_BY_NAME.get(index.name)
                if _critical_spec is None and index.name in _live_index_names.get(table.name, set()):
                    continue  # present per snapshot; create would be a no-op
                if _critical_spec is not None:
                    _insp = inspect(connection)
                    _live = next(
                        (i for i in _insp.get_indexes(table.name) if i.get("name") == index.name),
                        None,
                    )
                    if _live is None and index.name == ROOM_SERVICE_INDEX_NAME and index.unique:
                        # DB-DEEP2: never build the RoomService unique on a
                        # dirty DB (cleanup is explicit-only, never boot):
                        # skip with a clear log instead of crashing startup
                        # on IntegrityError. Next boot after an operator-run
                        # cleanup_duplicate_room_services() will create it.
                        _dupes = connection.execute(text(
                            "SELECT COUNT(*) FROM (SELECT room_id, service_code "
                            "FROM room_services GROUP BY room_id, service_code "
                            "HAVING COUNT(*) > 1)"
                        )).scalar()
                        if _dupes:
                            logger.error(
                                "ensure_indexes: skipping %s (%d duplicate "
                                "(room_id, service_code) groups remain; run "
                                "cleanup_duplicate_room_services() explicitly)",
                                index.name, int(_dupes),
                            )
                            continue
                    if _live is None and index.name == TOKEN_INDEX_NAME and index.unique:
                        _cols_now = {c["name"] for c in _insp.get_columns(table.name)}
                        if {"department", "token_day", "token_number"} <= _cols_now:
                            _dupes = connection.execute(text(
                                "SELECT COUNT(*) FROM (SELECT department, token_day, token_number FROM patients "
                                "WHERE token_day IS NOT NULL GROUP BY department, token_day, token_number HAVING COUNT(*) > 1)"
                            )).scalar()
                            if _dupes:
                                logger.error(
                                    "ensure_indexes: skipping %s (%d duplicate "
                                    "(department, token_day, token_number) groups remain; "
                                    "doctor_report.duplicate_tokens lists them -- operator must renumber)",
                                    index.name, int(_dupes),
                                )
                                continue
                    if _live is not None:
                        _problems = _inspector_index_mismatches(
                            _critical_spec, _live, connection.dialect.name
                        )
                        if _problems:
                            # Safe repair ONLY (correct columns + clean
                            # data): drop+recreate inside this savepoint.
                            # Wrong columns/dirty data: leave untouched.
                            try:
                                with connection.begin_nested():
                                    _repaired = _try_safe_repair_critical_index(
                                        _critical_spec, _problems, connection
                                    )
                            except Exception:
                                _repaired = False
                                logger.warning(
                                    "ensure_indexes: safe repair of %s failed; "
                                    "leaving existing index in place",
                                    index.name, exc_info=True,
                                )
                            if _repaired:
                                continue
                            logger.error(
                                "ensure_indexes: CRITICAL index %s exists with WRONG "
                                "definition (%s); invariant NOT claimed -- manual "
                                "repair required (not auto-dropped/recreated)",
                                index.name, "; ".join(_problems),
                            )
                            continue
                        continue  # correct index already present; checkfirst no-op anyway
                # One transaction per index (SAVEPOINT): concurrent boots
                # race CREATE INDEX (checkfirst is check-then-act); the
                # loser gets a duplicate-index error which must roll back
                # only this index, not abort the whole loop/boot.
                try:
                    with connection.begin_nested():
                        index.create(bind=connection, checkfirst=True)
                except IntegrityError:
                    # R2 guard: partial unique active-assignment index cannot
                    # be built while duplicate actives remain (cleanup above
                    # normally prevents this; a concurrent writer can race
                    # it, or cleanup was skipped). The SAVEPOINT rollback
                    # above already cleared the failed statement on both
                    # dialects; just skip this index until next boot.
                    if index.name == R2_ACTIVE_INDEX_NAME:
                        logger.warning(
                            "ensure_indexes: skipping %s (duplicate active "
                            "assignments remain; run "
                            "cleanup_duplicate_active_assignments)", index.name,
                        )
                        continue
                    if index.name == TOKEN_INDEX_NAME:
                        logger.warning(
                            "ensure_indexes: skipping %s (duplicate tokens remain; see doctor_report.duplicate_tokens)",
                            index.name,
                        )
                        continue
                    # Concurrent-boot race (duplicate index name) is benign:
                    # the winner created it. Distinguish it from real
                    # errors by re-checking catalog visibility.
                    try:
                        names = {
                            i["name"] for i in inspect(connection).get_indexes(table.name)
                        }
                    except Exception:
                        names = set()
                    if index.name in names:
                        continue
                    raise
                except Exception as _idx_exc:
                    # psycopg2 raises DuplicateTable/UniqueViolation wrapped
                    # as sqlalchemy.exc.ProgrammingError/IntegrityError
                    # depending on version; treat a now-existing index as
                    # success, otherwise propagate.
                    # SQLite same-boot race surfaces differently: a loser
                    # CREATE INDEX gets OperationalError 'database is locked'
                    # (busy_timeout expires) or 'index ... already exists'
                    # while the winner's txn is still committing, and the
                    # catalog check inside this txn cannot see it yet.
                    # Retry the create a few times (SAVEPOINT rollback above
                    # cleared the failed statement); a concurrent boot
                    # finishing in between makes checkfirst a no-op success.
                    # Genuine errors still propagate after retries.
                    _exc_text = str(_idx_exc).lower()
                    _is_benign_race = connection.dialect.name == "postgresql" or "locked" in _exc_text or "already exists" in _exc_text
                    if _is_benign_race:
                        names = set()
                        for _attempt in range(40):
                            time.sleep(0.25)
                            try:
                                names = {
                                    i["name"] for i in inspect(connection).get_indexes(table.name)
                                }
                            except Exception:
                                names = set()
                            if index.name in names:
                                break
                            try:
                                with connection.begin_nested():
                                    index.create(bind=connection, checkfirst=True)
                                names = {index.name}
                                break
                            except Exception:
                                continue
                        if index.name in names:
                            continue
                    raise

def ensure_indexes():
    """Concurrent-boot-safe wrapper: on SQLite, N workers booting together
    can exhaust busy_timeout at CREATE INDEX / COMMIT ('database is locked')
    even though the winning boot creates every index moments later; the
    SAVEPOINT retry inside _ensure_indexes_once cannot outwait it because
    the loser's own open txn holds a SHARED lock. Roll the whole pass back
    (exception propagates out of engine.begin()) and redo it from a fresh
    catalog snapshot on a fresh connection. Bounded retries; genuine
    errors (incl. all Postgres errors) propagate unchanged.
    """
    from sqlalchemy.exc import OperationalError as _OpErr

    for _attempt in range(30):
        try:
            return _ensure_indexes_once()
        except _OpErr as _exc:
            if "locked" not in str(_exc).lower() or _attempt == 29:
                raise
            logger.warning(
                "ensure_indexes: database locked by concurrent boot "
                "(attempt %d/30); retrying", _attempt + 1,
            )
            time.sleep(0.5)
        except Exception as _exc:
            # Loop18 chunk: _ensure_indexes_once re-raises locked errors
            # from its inner catalog/backfill/R2 guards and raises a plain
            # RuntimeError when the catalog refresh stays locked (:1335).
            # Those are not OperationalError, so they escaped this wrapper
            # (the residual concurrent-dirty-boot 'database is locked' /
            # 'still locked' escape at test_realistic_db.py:1094) while
            # the same pass wrapped in OperationalError retried fine.
            # Retry any locked-carrying error the same bounded way;
            # genuine non-locked errors propagate unchanged.
            if "locked" not in str(_exc).lower() or _attempt == 29:
                raise
            logger.warning(
                "ensure_indexes: locked pass escaped inner guards "
                "(attempt %d/30); retrying whole pass", _attempt + 1,
            )
            time.sleep(0.5)



def get_db():
    db = SessionLocal()

    try:
        yield db
    finally:
        # DB-3: explicit rollback-on-close for handlers that raise mid-txn
        # with flushed-but-uncommitted writes. Pool rollback-on-return
        # already discards them (probed on PG + SQLite), but explicit
        # rollback keeps the guarantee independent of pool behavior/
        # dialect and leaves no dirty txn if a future handler catches an
        # exception and reuses the session. Never mask the original error.
        try:
            db.rollback()
        except Exception:
            logger.warning("get_db: rollback on close failed", exc_info=True)
        db.close()
