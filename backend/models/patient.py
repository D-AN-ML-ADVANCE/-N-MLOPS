from datetime import datetime, timezone

from sqlalchemy import Column, CheckConstraint, Date, DateTime, Index, Integer, String
from database import Base


def _utc_now_naive():
    return datetime.now(timezone.utc).replace(tzinfo=None)


class Patient(Base):
    __tablename__ = "patients"
    # DB-4 additive checks (new tables via create_all; existing DBs are NOT
    # retrofitted by ensure_indexes, which only creates indexes). Each check
    # mirrors an invariant every write path already enforces: PatientCreate
    # ge/le + explicit range guards in main.py/rooms_api.py for age, token
    # generated as max+1 (>=1), status/priority written only from the fixed
    # vocabularies in main.py/rooms_api.py transition tables. Nullable
    # columns keep NULL valid (legacy rows) via `IS NULL OR ...`.
    __table_args__ = (
        CheckConstraint("age BETWEEN 1 AND 120", name="ck_patients_age_range"),
        CheckConstraint("token_number > 0", name="ck_patients_token_positive"),
        CheckConstraint(
            "status IS NULL OR status IN "
            "('waiting','called','consulting','completed','skipped',"
            "'cancelled','absent','awaiting_assignment')",
            name="ck_patients_status_vocab",
        ),
        CheckConstraint(
            "priority IS NULL OR priority IN "
            "('emergency','elderly','pregnant','follow_up','regular')",
            name="ck_patients_priority_vocab",
        ),
        # Day-scoped queue queries filter/sort by created_at plus department,
        Index("ix_patients_day_department", "department", "created_at", "token_number"),
        Index("ix_patients_day_status", "status", "created_at"),
        # DB-1 (EXPLAIN evidence, disposable PG16, 2026-12-14): call-next /
        # queue-status / GET /patients filter (department, status,
        # created_at>=today). Before: bitmap on ix_patients_department
        # alone, 632/834 rows discarded at heap filter (0.96ms). After:
        # bitmap on this index, 202 rows exact (0.31ms). Expected queries:
        # main._call_next_patient_locked, get_queue_status, get_patients.
        Index("ix_patients_dept_status_created_token", "department", "status", "created_at", "token_number"),
        Index("ix_patients_phone_day", "phone", "created_at"),
        # BUILD17 (coordinator-approved perf port, evidence BUILD15-A/
        # BUILD16-A disposable PG16 200k): /patients ORDER BY
        # token_number,id LIMIT page was Parallel Seq Scan + top-N
        # sort (34.268ms clean session); this index -> Index Only
        # 0.316ms, HTTP lim500 -60%. Perf-only, NOT a critical
        # invariant (not in CRITICAL_INDEXES); ensure_indexes()
        # builds it from metadata on existing DBs.
        Index("ix_patients_token_id", "token_number", "id"),
        # Backfills the UNIQUE that fresh tables get from the column
        # definition onto pre-existing DBs: ensure_schema() adds the column
        # first (main.py startup order), and ensure_indexes() skips indexes
        # whose columns are absent, so old DBs without the column stay safe.
        # NULL intake_key rows (all legacy visits) remain valid.
        Index("uq_patients_intake_key", "intake_key", unique=True),
        # Token backstop (concurrent intake race): one token_number per
        # (department, ICT day). token_day is nullable for old DBs; NULLs
        # are distinct in PG/SQLite uniques, so legacy NULL rows never block
        # the index. ensure_indexes() backfills token_day from created_at
        # (ICT) before creating it and skips + logs on dirty DBs.
        Index("uq_patients_dept_day_token", "department", "token_day", "token_number", unique=True),
    )

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    age = Column(Integer, nullable=False)
    # DB-DEEP2 (20k PG16 EXPLAIN + drop-probe, 2026-12-14): single-column
    # indexes on phone/department/status are prefixes of phone_day /
    # dept_status_created_token / day_status composites; with singles
    # dropped every hot query kept the same plan via the composite
    # (medians: callnext 1.08->0.96ms, awaiting 1.47->1.49ms,
    # snapshot roompts 0.45->0.37ms). Removed from metadata only; any
    # physical copies on existing DBs are left for an explicit ops drop.
    phone = Column(String, nullable=False)
    department = Column(String, nullable=False)
    token_number = Column(Integer, nullable=False)
    # ICT calendar day of created_at (UTC+07:00). Nullable: old DBs gain the
    # column via ensure_missing_columns + backfill; writers always set it.
    token_day = Column(Date, nullable=True)
    # Nullable for backward compat with existing rows; server-default fill.
    # DB-DEEP2 Lane 3: NOT NULL tightened -- ensure_indexes() backfills
    # NULL legacy status/priority/created_at rows before anything reads
    # them, and no writer ever sets these NULL explicitly. The DB-4 vocab
    # checks above keep `IS NULL OR ...` harmlessly for old tables.
    status = Column(String, nullable=False, default="waiting")
    symptoms = Column(String, nullable=True)
    priority = Column(String, nullable=False, default="regular", index=True)
    created_at = Column(DateTime, default=_utc_now_naive, nullable=False, index=True)
    # Reception-dispatch milestones (rooms_api). Nullable: legacy self-registered
    # visits never set them, and old rows stay valid.
    # No index=True on called_at/consulted_at/completed_at/visit_step:
    # ensure_indexes() runs against pre-migration DBs (see
    # tests/test_db_models.py) where these columns do not exist yet, and
    # CREATE INDEX on a missing column would fail; ensure_indexes() now
    # skips indexes on absent columns, but these columns have no hot query
    # needing an index. ensure_schema() adds them as plain nullable columns.
    # intake_key instead gets its UNIQUE via the named index above, created
    # by ensure_indexes() after ensure_schema() has added the column.
    intake_key = Column(String, nullable=True, unique=True)
    called_at = Column(DateTime, nullable=True)
    consulted_at = Column(DateTime, nullable=True)
    completed_at = Column(DateTime, nullable=True)
    visit_step = Column(String, nullable=True)
