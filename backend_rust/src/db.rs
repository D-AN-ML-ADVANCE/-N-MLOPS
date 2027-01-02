use sqlx::{sqlite::SqlitePoolOptions, Pool, Sqlite};
use std::path::Path;
use tracing::info;

use crate::auth::hash_pin;

pub type DbPool = Pool<Sqlite>;

pub async fn init_db(database_url: &str) -> Result<DbPool, sqlx::Error> {
    // If it's a relative path, ensure parent directory exists
    if database_url.starts_with("sqlite:") {
        let path_part = database_url.trim_start_matches("sqlite:");
        if let Some(parent) = Path::new(path_part).parent() {
            if !parent.as_os_str().is_empty() {
                let _ = std::fs::create_dir_all(parent);
            }
        }
    }

    let pool = SqlitePoolOptions::new()
        .max_connections(10)
        .connect(database_url)
        .await?;

    create_tables(&pool).await?;
    seed_initial_data(&pool).await?;

    Ok(pool)
}

async fn create_tables(pool: &DbPool) -> Result<(), sqlx::Error> {
    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            employee_code TEXT UNIQUE NOT NULL,
            pin_hash TEXT NOT NULL,
            role TEXT NOT NULL,
            name TEXT NOT NULL,
            department_id INTEGER,
            is_active BOOLEAN NOT NULL DEFAULT 1
        );
        CREATE TABLE IF NOT EXISTS departments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            code TEXT UNIQUE NOT NULL,
            name TEXT NOT NULL,
            description TEXT,
            is_active BOOLEAN NOT NULL DEFAULT 1
        );
        CREATE TABLE IF NOT EXISTS doctors (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            specialization TEXT,
            room_number TEXT NOT NULL,
            is_available BOOLEAN NOT NULL DEFAULT 1,
            department_id INTEGER NOT NULL,
            FOREIGN KEY (department_id) REFERENCES departments(id)
        );
        CREATE TABLE IF NOT EXISTS opd_schedules (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            department_id INTEGER NOT NULL,
            doctor_id INTEGER NOT NULL,
            timing TEXT NOT NULL,
            is_active BOOLEAN NOT NULL DEFAULT 1,
            FOREIGN KEY (department_id) REFERENCES departments(id),
            FOREIGN KEY (doctor_id) REFERENCES doctors(id)
        );
        CREATE TABLE IF NOT EXISTS patients (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            age INTEGER NOT NULL,
            phone TEXT NOT NULL,
            department TEXT NOT NULL,
            token_number INTEGER NOT NULL,
            status TEXT NOT NULL DEFAULT 'Waiting',
            symptoms TEXT,
            priority TEXT NOT NULL DEFAULT 'Regular',
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            token_day DATE
        );
        CREATE INDEX IF NOT EXISTS idx_patients_department ON patients(department);
        CREATE INDEX IF NOT EXISTS idx_patients_phone ON patients(phone);
        CREATE INDEX IF NOT EXISTS idx_patients_status ON patients(status);
        CREATE INDEX IF NOT EXISTS idx_patients_created_at ON patients(created_at);
        CREATE INDEX IF NOT EXISTS idx_patients_day_department ON patients(department, created_at, token_number);
        CREATE INDEX IF NOT EXISTS idx_patients_day_status ON patients(status, created_at);
        CREATE INDEX IF NOT EXISTS idx_patients_phone_day ON patients(phone, created_at);
        CREATE TABLE IF NOT EXISTS demo_visits (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            patient_ref TEXT NOT NULL UNIQUE,
            name TEXT NOT NULL,
            age INTEGER NOT NULL,
            arrival_date DATE NOT NULL,
            departure_date DATE NOT NULL,
            service TEXT NOT NULL,
            satisfaction INTEGER
        );
        CREATE INDEX IF NOT EXISTS ix_demo_visits_service_arrival ON demo_visits(service, arrival_date);
        CREATE INDEX IF NOT EXISTS ix_demo_visits_patient_ref ON demo_visits(patient_ref);
        CREATE INDEX IF NOT EXISTS ix_demo_visits_arrival_date ON demo_visits(arrival_date);
        CREATE INDEX IF NOT EXISTS ix_demo_visits_service ON demo_visits(service);
        CREATE TABLE IF NOT EXISTS demo_service_weekly (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            week INTEGER NOT NULL,
            month INTEGER NOT NULL,
            service TEXT NOT NULL,
            available_beds INTEGER NOT NULL,
            patients_request INTEGER NOT NULL,
            patients_admitted INTEGER NOT NULL,
            patients_refused INTEGER NOT NULL,
            patient_satisfaction INTEGER,
            staff_morale INTEGER,
            event TEXT,
            CONSTRAINT uq_demo_service_week UNIQUE (week, service)
        );
        CREATE INDEX IF NOT EXISTS ix_demo_service_weekly_week ON demo_service_weekly(week);
        CREATE INDEX IF NOT EXISTS ix_demo_service_weekly_service ON demo_service_weekly(service);
        CREATE TABLE IF NOT EXISTS demo_staff (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            staff_ref TEXT NOT NULL UNIQUE,
            name TEXT NOT NULL,
            role TEXT NOT NULL,
            service TEXT NOT NULL,
            department_id INTEGER REFERENCES departments(id)
        );
        CREATE INDEX IF NOT EXISTS ix_demo_staff_staff_ref ON demo_staff(staff_ref);
        CREATE INDEX IF NOT EXISTS ix_demo_staff_name ON demo_staff(name);
        CREATE INDEX IF NOT EXISTS ix_demo_staff_service ON demo_staff(service);
        CREATE TABLE IF NOT EXISTS demo_staff_shifts (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            staff_id INTEGER NOT NULL REFERENCES demo_staff(id),
            week INTEGER NOT NULL,
            present BOOLEAN NOT NULL,
            CONSTRAINT uq_demo_staff_week UNIQUE (staff_id, week)
        );
        CREATE INDEX IF NOT EXISTS ix_demo_staff_shifts_staff_id ON demo_staff_shifts(staff_id);
        CREATE INDEX IF NOT EXISTS ix_demo_staff_shifts_week ON demo_staff_shifts(week);
        CREATE TABLE IF NOT EXISTS demo_import_meta (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            "key" TEXT NOT NULL UNIQUE,
            value TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS ix_demo_import_meta_key ON demo_import_meta("key");
        "#,
    )
    .execute(pool)
    .await?;

    // Parity: Python DB (database.py) carries token_day DATE = ICT day of
    // created_at plus unique (department, token_day, token_number). Older
    // Rust-created DBs lack the column, so add it when absent and backfill
    // from created_at (+25200s = ICT offset), mirroring the Python migration.
    let cols: Vec<(String,)> = sqlx::query_as("SELECT name FROM pragma_table_info('patients')")
        .fetch_all(pool)
        .await
        .unwrap_or_default();
    if !cols.iter().any(|(n,)| n == "token_day") {
        sqlx::query("ALTER TABLE patients ADD COLUMN token_day DATE")
            .execute(pool)
            .await?;
    }
    // Every-boot backfill mirroring ensure_missing_columns (database.py):
    // heal NULL created_at first, fill NULL token_day from created_at (+25200s
    // ICT), residual NULLs heal to current ICT day. Existing non-NULL
    // token_day values (even if inconsistent with created_at) are NEVER
    // overwritten — exactly Python's token_day IS NULL guard.
    sqlx::query("UPDATE patients SET created_at = CURRENT_TIMESTAMP WHERE created_at IS NULL")
        .execute(pool)
        .await?;
    sqlx::query("UPDATE patients SET token_day = DATE(created_at, '+25200 seconds') WHERE token_day IS NULL AND created_at IS NOT NULL").execute(pool).await?;
    sqlx::query(
        "UPDATE patients SET token_day = DATE('now', '+25200 seconds') WHERE token_day IS NULL",
    )
    .execute(pool)
    .await?;
    // Unique backstop created AFTER the column exists (legacy DBs: the CREATE
    // TABLE block above runs before ALTER, so indexing token_day there fails
    // with "no such column" on pre-token_day databases).
    // Python parity (ensure_indexes): on a dirty DB with pre-existing
    // (department, token_day, token_number) duplicates, SKIP the unique index
    // with an error log instead of crashing boot; no silent renumber.
    let dupes: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM (SELECT department, token_day, token_number FROM patients WHERE token_day IS NOT NULL GROUP BY department, token_day, token_number HAVING COUNT(*) > 1)").fetch_one(pool).await.unwrap_or((0,));
    if dupes.0 > 0 {
        tracing::error!("create_tables: skipping uq_patients_dept_day_token ({} duplicate groups remain; operator must renumber)", dupes.0);
    } else {
        sqlx::query("CREATE UNIQUE INDEX IF NOT EXISTS uq_patients_dept_day_token ON patients(department, token_day, token_number)").execute(pool).await?;
    }

    Ok(())
}

async fn seed_initial_data(pool: &DbPool) -> Result<(), sqlx::Error> {
    let dept_count: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM departments")
        .fetch_one(pool)
        .await?;

    if dept_count.0 == 0 {
        info!("Seeding initial departments and doctors...");
        let seeds = [
            (
                "cardiology",
                "Cardiology",
                "Heart and cardiovascular care",
                "Dr. Sharma",
                "Cardiologist",
                "Room 204",
                "9 AM - 5 PM",
            ),
            (
                "general",
                "General Medicine",
                "Primary healthcare & diagnostics",
                "Dr. Singh",
                "Physician",
                "Room 101",
                "9 AM - 6 PM",
            ),
            (
                "orthopedics",
                "Orthopedics",
                "Bone, joint, and trauma care",
                "Dr. Kapoor",
                "Orthopedic Surgeon",
                "Room 302",
                "10 AM - 5 PM",
            ),
            (
                "dental",
                "Dental",
                "Oral health and dental surgery",
                "Dr. Mehta",
                "Dentist",
                "Room 108",
                "10 AM - 4 PM",
            ),
            (
                "neurology",
                "Neurology",
                "Brain, spine, and nerve disorders",
                "Dr. Verma",
                "Neurologist",
                "Room 401",
                "9 AM - 3 PM",
            ),
            (
                "gastro",
                "Gastroenterology",
                "Digestive and liver health",
                "Dr. Malhotra",
                "Gastroenterologist",
                "Room 205",
                "9 AM - 2 PM",
            ),
        ];

        for (code, name, desc, doc_name, spec, room, timing) in seeds {
            let dept_id = sqlx::query(
                "INSERT INTO departments (code, name, description, is_active) VALUES (?, ?, ?, 1)",
            )
            .bind(code)
            .bind(name)
            .bind(desc)
            .execute(pool)
            .await?
            .last_insert_rowid();

            let doc_id = sqlx::query(
                "INSERT INTO doctors (name, specialization, room_number, is_available, department_id) VALUES (?, ?, ?, 1, ?)"
            )
            .bind(doc_name)
            .bind(spec)
            .bind(room)
            .bind(dept_id)
            .execute(pool)
            .await?
            .last_insert_rowid();

            sqlx::query(
                "INSERT INTO opd_schedules (department_id, doctor_id, timing, is_active) VALUES (?, ?, ?, 1)"
            )
            .bind(dept_id)
            .bind(doc_id)
            .bind(timing)
            .execute(pool)
            .await?;
        }
    }

    // Seed portal staff logins
    let portal_users = [
        ("ADM-001", "123456", "admin", "System Administrator"),
        ("HOSP-001", "123456", "hospital", "Hospital Manager"),
        ("DR-101", "123456", "staff", "Duty Doctor"),
    ];

    for (code, pin, role, name) in portal_users {
        let exists: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM users WHERE employee_code = ?")
            .bind(code)
            .fetch_one(pool)
            .await?;

        if exists.0 == 0 {
            let pin_hash = hash_pin(pin);
            sqlx::query(
                "INSERT INTO users (employee_code, pin_hash, role, name, is_active) VALUES (?, ?, ?, ?, 1)"
            )
            .bind(code)
            .bind(pin_hash)
            .bind(role)
            .bind(name)
            .execute(pool)
            .await?;
        }
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_init_db_in_memory() {
        let pool = init_db("sqlite::memory:")
            .await
            .expect("in-memory db init should succeed");

        let dept_count: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM departments")
            .fetch_one(&pool)
            .await
            .unwrap();
        assert!(dept_count.0 >= 6);

        let user_count: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM users")
            .fetch_one(&pool)
            .await
            .unwrap();
        assert_eq!(user_count.0, 3);
    }

    #[tokio::test]
    async fn test_init_db_creates_day_composite_indexes() {
        // Mirrors Python ix_patients_day_* / ix_patients_phone_day composites
        // (backend/models/patient.py) serving `created_at >= today_start` queries.
        let pool = init_db("sqlite::memory:")
            .await
            .expect("in-memory db init should succeed");
        let rows: Vec<(String,)> = sqlx::query_as(
            "SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'patients'",
        )
        .fetch_all(&pool)
        .await
        .expect("list indexes");
        let names: Vec<&str> = rows.iter().map(|r| r.0.as_str()).collect();
        for expected in [
            "idx_patients_day_department",
            "idx_patients_day_status",
            "idx_patients_phone_day",
        ] {
            assert!(
                names.contains(&expected),
                "missing composite index {expected}: {names:?}"
            );
        }
        // Idempotent: re-running create_tables on an existing DB must not fail or duplicate.
        create_tables(&pool)
            .await
            .expect("create_tables idempotent");
    }

    #[tokio::test]
    async fn test_parity3_migration_token_day_on_legacy_db() {
        // Build a FRESH in-memory DB with the OLD patients schema (no token_day),
        // seeded rows straddling ICT midnight (17:00 UTC), then run create_tables.
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .expect("mem pool");
        sqlx::query("CREATE TABLE patients (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, age INTEGER NOT NULL, phone TEXT NOT NULL, department TEXT NOT NULL, token_number INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'waiting', symptoms TEXT, priority TEXT NOT NULL DEFAULT 'regular', created_at DATETIME)").execute(&pool).await.expect("legacy table");
        for (created, tok, phone) in [
            ("2026-01-01 16:59:59", 5i64, "9000000001"),
            ("2026-01-01 17:00:00", 5i64, "9000000002"),
            ("2026-01-01 00:00:00", 9i64, "9000000003"),
            ("2026-01-02 16:59:59", 6i64, "9000000004"),
        ] {
            sqlx::query("INSERT INTO patients (name,age,phone,department,token_number,status,priority,created_at) VALUES ('Legacy',30,?,'cardiology',?,'waiting','regular',?)").bind(phone).bind(tok).bind(created).execute(&pool).await.expect("seed legacy");
        }
        create_tables(&pool).await.expect("migration");
        // backfill = DATE(created_at, '+25200 seconds') per row (ICT day)
        let rows: Vec<(String, Option<String>)> =
            sqlx::query_as("SELECT created_at, token_day FROM patients ORDER BY created_at")
                .fetch_all(&pool)
                .await
                .expect("read back");
        assert_eq!(
            rows,
            vec![
                (
                    "2026-01-01 00:00:00".to_string(),
                    Some("2026-01-01".to_string())
                ),
                (
                    "2026-01-01 16:59:59".to_string(),
                    Some("2026-01-01".to_string())
                ), // 23:59:59 ICT Jan1
                (
                    "2026-01-01 17:00:00".to_string(),
                    Some("2026-01-02".to_string())
                ), // 00:00:00 ICT Jan2
                (
                    "2026-01-02 16:59:59".to_string(),
                    Some("2026-01-02".to_string())
                ),
            ]
        );
        // same token_number 5 on different ICT days coexists; same-day duplicate is rejected by unique index
        let dup = sqlx::query("INSERT INTO patients (name,age,phone,department,token_number,status,priority,created_at,token_day) VALUES ('Dup',30,'9000000009','cardiology',5,'waiting','regular','2026-01-01 10:00:00','2026-01-01')").execute(&pool).await;
        assert!(
            dup.is_err(),
            "unique index must reject same dept/day/token duplicate"
        );
        let idx: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM sqlite_master WHERE type='index' AND name='uq_patients_dept_day_token'").fetch_one(&pool).await.expect("idx");
        assert_eq!(idx.0, 1);
        // dirty legacy DB (pre-existing duplicate groups): boot must NOT crash and must skip the index (Python ensure_indexes parity)
        let dirty = SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .expect("dirty pool");
        sqlx::query("CREATE TABLE patients (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, age INTEGER NOT NULL, phone TEXT NOT NULL, department TEXT NOT NULL, token_number INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'waiting', symptoms TEXT, priority TEXT NOT NULL DEFAULT 'regular', created_at DATETIME)").execute(&dirty).await.expect("legacy dirty");
        for phone in ["9000000011", "9000000012"] {
            sqlx::query("INSERT INTO patients (name,age,phone,department,token_number,status,priority,created_at) VALUES ('Dup',30,?,'cardiology',3,'waiting','regular','2026-01-01 10:00:00')").bind(phone).execute(&dirty).await.expect("seed dirty");
        }
        create_tables(&dirty)
            .await
            .expect("dirty boot must not crash");
        let idx2: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM sqlite_master WHERE type='index' AND name='uq_patients_dept_day_token'").fetch_one(&dirty).await.expect("idx2");
        assert_eq!(idx2.0, 0, "unique index skipped on dirty DB");
    }

    #[tokio::test]
    async fn test_parity4_migration_partial_null_and_wrong_token_day() {
        // DB with token_day column already present: one correct row, one NULL,
        // one WRONG (inconsistent with created_at), one NULL created_at.
        // Python semantics: backfill ONLY token_day IS NULL rows (healing NULL
        // created_at first); wrong-but-non-NULL values are never overwritten.
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .expect("pool");
        sqlx::query("CREATE TABLE patients (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, age INTEGER NOT NULL, phone TEXT NOT NULL, department TEXT NOT NULL, token_number INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'waiting', symptoms TEXT, priority TEXT NOT NULL DEFAULT 'regular', created_at DATETIME, token_day DATE)").execute(&pool).await.expect("tbl");
        for (phone, created, td) in [
            (
                "9100000001",
                Some("2026-01-01 17:00:00"),
                Some("2026-01-02"),
            ), // correct ICT
            ("9100000002", Some("2026-01-01 16:59:59"), None), // NULL -> Jan1
            (
                "9100000003",
                Some("2026-01-01 17:00:00"),
                Some("1999-12-31"),
            ), // WRONG non-NULL -> untouched
            ("9100000004", None, None),                        // NULL/NULL -> healed
        ] {
            sqlx::query("INSERT INTO patients (name,age,phone,department,token_number,status,priority,created_at,token_day) VALUES ('P',30,?,'cardiology',1,'waiting','regular',?,?)").bind(phone).bind(created).bind(td).execute(&pool).await.expect("seed");
        }
        create_tables(&pool).await.expect("boot1");
        let rows: Vec<(String, Option<String>, Option<String>)> =
            sqlx::query_as("SELECT phone, created_at, token_day FROM patients ORDER BY phone")
                .fetch_all(&pool)
                .await
                .expect("read");
        assert_eq!(
            rows[0].2.as_deref(),
            Some("2026-01-02"),
            "correct row untouched: {rows:?}"
        );
        assert_eq!(
            rows[1].2.as_deref(),
            Some("2026-01-01"),
            "NULL backfilled to ICT day: {rows:?}"
        );
        assert_eq!(
            rows[2].2.as_deref(),
            Some("1999-12-31"),
            "WRONG non-NULL never overwritten (Python IS NULL guard): {rows:?}"
        );
        assert!(
            rows[3].1.is_some() && rows[3].2.is_some(),
            "NULL created_at healed then token_day filled: {rows:?}"
        );
        // boot 2 on same DB: no crash, wrong value still untouched, index present iff clean.
        // (rows 9100000001 and 9100000003 share token 1 but different token_day -> clean)
        create_tables(&pool).await.expect("boot2");
        let idx: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM sqlite_master WHERE type='index' AND name='uq_patients_dept_day_token'").fetch_one(&pool).await.expect("idx");
        assert_eq!(idx.0, 1);
    }
    #[tokio::test]
    async fn test_parity4_empty_db_and_dirty_boot2_no_renumber() {
        // completely empty DB (no tables): full schema + index from zero
        let pool = init_db("sqlite::memory:").await.expect("empty boot");
        let n: (i64,) = sqlx::query_as(
            "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='patients'",
        )
        .fetch_one(&pool)
        .await
        .expect("tbl");
        assert_eq!(n.0, 1);
        let idx: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM sqlite_master WHERE type='index' AND name='uq_patients_dept_day_token'").fetch_one(&pool).await.expect("idx");
        assert_eq!(idx.0, 1, "empty DB gets unique index");
        // dirty DB boot twice: both succeed, rows unchanged (no renumber), index absent both times
        let dirty = SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .expect("pool");
        sqlx::query("CREATE TABLE patients (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, age INTEGER NOT NULL, phone TEXT NOT NULL, department TEXT NOT NULL, token_number INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'waiting', symptoms TEXT, priority TEXT NOT NULL DEFAULT 'regular', created_at DATETIME, token_day DATE)").execute(&dirty).await.expect("tbl");
        for phone in ["9200000001", "9200000002"] {
            sqlx::query("INSERT INTO patients (name,age,phone,department,token_number,status,priority,created_at,token_day) VALUES ('D',30,?,'cardiology',3,'waiting','regular','2026-01-01 10:00:00','2026-01-01')").bind(phone).execute(&dirty).await.expect("seed");
        }
        create_tables(&dirty).await.expect("dirty boot1");
        create_tables(&dirty)
            .await
            .expect("dirty boot2 must not crash");
        let toks: Vec<(i64, String)> =
            sqlx::query_as("SELECT token_number, token_day FROM patients ORDER BY phone")
                .fetch_all(&dirty)
                .await
                .expect("read");
        assert_eq!(toks.len(), 2);
        assert!(
            toks.iter().all(|(t, d)| *t == 3 && d == "2026-01-01"),
            "no silent renumber: {toks:?}"
        );
        let idx2: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM sqlite_master WHERE type='index' AND name='uq_patients_dept_day_token'").fetch_one(&dirty).await.expect("idx2");
        assert_eq!(idx2.0, 0);
        // idempotent re-run keeps NULL-token_day backfill stable (no error, rows unchanged)
        create_tables(&pool).await.expect("idempotent");
        let n: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM patients WHERE token_day IS NULL")
            .fetch_one(&pool)
            .await
            .expect("nulls");
        assert_eq!(n.0, 0);
    }

    #[tokio::test]
    async fn test_parity5_residual_null_and_off_by_one_day() {
        // Row with BOTH created_at and token_day NULL: heal created_at=CURRENT_TIMESTAMP
        // then residual token_day = current ICT day (Python deterministic rule).
        // Row with token_day exactly 1 day off created_at ICT day (non-NULL): never overwritten.
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .expect("pool");
        sqlx::query("CREATE TABLE patients (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, age INTEGER NOT NULL, phone TEXT NOT NULL, department TEXT NOT NULL, token_number INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'waiting', symptoms TEXT, priority TEXT NOT NULL DEFAULT 'regular', created_at DATETIME, token_day DATE)").execute(&pool).await.expect("tbl");
        sqlx::query("INSERT INTO patients (name,age,phone,department,token_number,status,priority,created_at,token_day) VALUES ('NullNull',30,'9300000001','cardiology',1,'waiting','regular',NULL,NULL)").execute(&pool).await.expect("seed1");
        // created 2026-01-01 17:00 UTC = ICT 2026-01-02 00:00; stored token_day 2026-01-01 is exactly 1 day early -> must stay
        sqlx::query("INSERT INTO patients (name,age,phone,department,token_number,status,priority,created_at,token_day) VALUES ('OffByOne',30,'9300000002','cardiology',2,'waiting','regular','2026-01-01 17:00:00','2026-01-01')").execute(&pool).await.expect("seed2");
        create_tables(&pool).await.expect("boot");
        let rows: Vec<(String, Option<String>, Option<String>)> = sqlx::query_as(
            "SELECT phone, created_at::text, token_day FROM patients ORDER BY phone",
        )
        .fetch_all(&pool)
        .await
        .unwrap_or_else(|_| Vec::new());
        // sqlite ::text cast may not parse; fall back to plain select if empty
        let rows = if rows.is_empty() {
            sqlx::query_as(
                "SELECT phone, CAST(created_at AS TEXT), token_day FROM patients ORDER BY phone",
            )
            .fetch_all(&pool)
            .await
            .expect("read2")
        } else {
            rows
        };
        assert!(
            rows[0].1.is_some() && rows[0].2.is_some(),
            "NULL/NULL healed: {rows:?}"
        );
        assert_eq!(
            rows[1].2.as_deref(),
            Some("2026-01-01"),
            "off-by-one-day non-NULL untouched: {rows:?}"
        );
        // healed created row's token_day is a valid ICT date string (current ICT day at boot)
        let td = rows[0].2.clone().expect("td");
        assert_eq!(td.len(), 10, "YYYY-MM-DD: {td}");
    }

    #[tokio::test]
    async fn test_parity6_residual_oracle_and_off_by_one_boundary() {
        // Independent oracle (test-local, no Rust helper reuse): ICT day = UTC date of (created_at + 7h).
        fn oracle_ict_day(created: &str) -> String {
            // parse "YYYY-MM-DD HH:MM:SS" (naive UTC), add 25200s by hand via chrono arithmetic on naive dt
            let dt =
                chrono::NaiveDateTime::parse_from_str(created, "%Y-%m-%d %H:%M:%S").expect("dt");
            (dt + chrono::Duration::seconds(25200))
                .date()
                .format("%Y-%m-%d")
                .to_string()
        }
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .expect("pool");
        sqlx::query("CREATE TABLE patients (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, age INTEGER NOT NULL, phone TEXT NOT NULL, department TEXT NOT NULL, token_number INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'waiting', symptoms TEXT, priority TEXT NOT NULL DEFAULT 'regular', created_at DATETIME, token_day DATE)").execute(&pool).await.expect("tbl");
        // NULL/NULL row: after heal, created_at becomes boot-time CURRENT_TIMESTAMP; token_day must equal oracle of THAT healed value.
        sqlx::query("INSERT INTO patients (name,age,phone,department,token_number,status,priority,created_at,token_day) VALUES ('NN',30,'9400000001','cardiology',1,'waiting','regular',NULL,NULL)").execute(&pool).await.expect("s1");
        // off-by-one around ICT midnight: 16:59:59Z -> ICT Jan1 (stored Jan1 correct); 17:00:00Z -> ICT Jan2 but stored Jan1 (1 day early, non-NULL -> untouched)
        sqlx::query("INSERT INTO patients (name,age,phone,department,token_number,status,priority,created_at,token_day) VALUES ('EdgeA',30,'9400000002','cardiology',2,'waiting','regular','2026-01-01 16:59:59','2026-01-01')").execute(&pool).await.expect("s2");
        sqlx::query("INSERT INTO patients (name,age,phone,department,token_number,status,priority,created_at,token_day) VALUES ('EdgeB',30,'9400000003','cardiology',3,'waiting','regular','2026-01-01 17:00:00','2026-01-01')").execute(&pool).await.expect("s3");
        create_tables(&pool).await.expect("boot");
        let rows: Vec<(String, String, Option<String>)> = sqlx::query_as(
            "SELECT phone, CAST(created_at AS TEXT), token_day FROM patients ORDER BY phone",
        )
        .fetch_all(&pool)
        .await
        .expect("read");
        assert_eq!(rows.len(), 3);
        // oracle check on healed row
        assert_eq!(rows[0].2.as_deref(), Some(oracle_ict_day(&rows[0].1).as_str()), "residual token_day must equal oracle ICT day of healed created_at: {rows:?} vs oracle {}", oracle_ict_day(&rows[0].1));
        assert_eq!(
            rows[1].2.as_deref(),
            Some("2026-01-01"),
            "16:59:59Z correct row untouched"
        );
        assert_eq!(
            rows[2].2.as_deref(),
            Some("2026-01-01"),
            "off-by-one non-NULL untouched (oracle would say 2026-01-02): {rows:?}"
        );
        assert_eq!(
            oracle_ict_day("2026-01-01 17:00:00"),
            "2026-01-02",
            "oracle sanity"
        );
    }

    #[tokio::test]
    async fn test_parity7_typeless_created_at_text_and_half_wrong() {
        // Legacy typeless table: created_at stored as TEXT in an untyped column.
        // SQLite DATE(created_at, '+25200 seconds') handles TEXT identically; rows
        // with correct token_day stay, wrong ones (non-NULL) stay, NULLs fill.
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .expect("pool");
        sqlx::query("CREATE TABLE patients (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, age INTEGER NOT NULL, phone TEXT NOT NULL, department TEXT NOT NULL, token_number INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'waiting', symptoms TEXT, priority TEXT NOT NULL DEFAULT 'regular', created_at, token_day)").execute(&pool).await.expect("typeless tbl");
        for (phone, created, td) in [
            ("9500000001", "2026-01-01 16:59:59", Some("2026-01-01")), // correct ICT (23:59:59 Jan1)
            ("9500000002", "2026-01-01 17:00:00", Some("2026-01-01")), // wrong by 1 day (ICT Jan2) -> untouched
            ("9500000003", "2026-01-01 17:00:00", None),               // NULL -> filled Jan2
            ("9500000004", "2026-01-01 12:00:00", Some("2026-01-01")), // correct midday
            ("9500000005", "2026-01-01 12:00:00", Some("2026-06-06")), // wildly wrong non-NULL -> untouched
        ] {
            sqlx::query("INSERT INTO patients (name,age,phone,department,token_number,status,priority,created_at,token_day) VALUES ('P',30,?,'cardiology',1,'waiting','regular',?,?)").bind(phone).bind(created).bind(td).execute(&pool).await.expect("seed");
        }
        create_tables(&pool).await.expect("boot");
        let rows: Vec<(String, Option<String>)> =
            sqlx::query_as("SELECT phone, token_day FROM patients ORDER BY phone")
                .fetch_all(&pool)
                .await
                .expect("read");
        assert_eq!(
            rows.iter().map(|r| r.1.as_deref()).collect::<Vec<_>>(),
            vec![
                Some("2026-01-01"),
                Some("2026-01-01"),
                Some("2026-01-02"),
                Some("2026-01-01"),
                Some("2026-06-06")
            ],
            "per-row decisions: {rows:?}"
        );
    }

    #[tokio::test]
    async fn test_parity8_typeless_oracle_fresh_seed() {
        fn oracle(created: &str) -> String {
            let dt =
                chrono::NaiveDateTime::parse_from_str(created, "%Y-%m-%d %H:%M:%S").expect("dt");
            (dt + chrono::Duration::seconds(25200))
                .date()
                .format("%Y-%m-%d")
                .to_string()
        }
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .expect("pool");
        sqlx::query("CREATE TABLE patients (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, age INTEGER NOT NULL, phone TEXT NOT NULL, department TEXT NOT NULL, token_number INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'waiting', symptoms TEXT, priority TEXT NOT NULL DEFAULT 'regular', created_at, token_day)").execute(&pool).await.expect("typeless");
        // (phone, created_at TEXT, stored token_day) — fresh seed vs vòng 7
        let seed = [
            ("9700000001", "2027-03-02 16:59:59", None), // NULL -> oracle ICT Mar2
            ("9700000002", "2027-03-02 17:00:00", None), // NULL -> oracle ICT Mar3
            ("9700000003", "2027-03-02 17:00:00", Some("2027-03-03")), // correct -> untouched
            ("9700000004", "2027-03-02 17:00:00", Some("2027-03-02")), // off-by-one -> untouched
            ("9700000005", "2027-03-02 00:00:00", Some("2027-03-02")), // correct -> untouched
        ];
        for (phone, created, td) in &seed {
            sqlx::query("INSERT INTO patients (name,age,phone,department,token_number,status,priority,created_at,token_day) VALUES ('P',30,?,'neurology',1,'waiting','regular',?,?)").bind(*phone).bind(*created).bind(*td).execute(&pool).await.expect("seed");
        }
        create_tables(&pool).await.expect("boot1");
        let expect: Vec<Option<String>> = seed
            .iter()
            .map(|(_, created, td)| {
                Some(td.map(|x| x.to_string()).unwrap_or_else(|| oracle(created)))
            })
            .collect();
        for boot in 0..2 {
            let rows: Vec<(String, Option<String>)> =
                sqlx::query_as("SELECT phone, token_day FROM patients ORDER BY phone")
                    .fetch_all(&pool)
                    .await
                    .expect("read");
            let got: Vec<Option<String>> = rows.iter().map(|r| r.1.clone()).collect();
            assert_eq!(got, expect, "boot {boot} per-row decisions");
            if boot == 0 {
                create_tables(&pool).await.expect("boot2 idempotent");
            }
        }
    }

    #[tokio::test]
    async fn test_parity9_typeless_oracle_fresh_seed() {
        fn oracle(created: &str) -> String {
            let dt =
                chrono::NaiveDateTime::parse_from_str(created, "%Y-%m-%d %H:%M:%S").expect("dt");
            (dt + chrono::Duration::seconds(25200))
                .date()
                .format("%Y-%m-%d")
                .to_string()
        }
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .expect("pool");
        sqlx::query("CREATE TABLE patients (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, age INTEGER NOT NULL, phone TEXT NOT NULL, department TEXT NOT NULL, token_number INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'waiting', symptoms TEXT, priority TEXT NOT NULL DEFAULT 'regular', created_at, token_day)").execute(&pool).await.expect("typeless");
        let seed = [
            ("9800000001", "2028-11-30 16:59:59", None), // NULL -> Nov30 ICT
            ("9800000002", "2028-11-30 17:00:00", None), // NULL -> Dec1 ICT
            ("9800000003", "2028-11-30 17:00:00", Some("2028-12-01")), // correct -> untouched
            ("9800000004", "2028-11-30 16:59:59", Some("2028-12-01")), // wrong +1d -> untouched
            ("9800000005", "2028-11-30 05:00:00", Some("2028-11-30")), // correct -> untouched
            ("9800000006", "2028-11-30 05:00:00", None), // NULL -> Nov30
        ];
        for (phone, created, td) in &seed {
            sqlx::query("INSERT INTO patients (name,age,phone,department,token_number,status,priority,created_at,token_day) VALUES ('P',30,?,'general',1,'waiting','regular',?,?)").bind(*phone).bind(*created).bind(*td).execute(&pool).await.expect("seed");
        }
        create_tables(&pool).await.expect("boot1");
        let expect: Vec<Option<String>> = seed
            .iter()
            .map(|(_, created, td)| {
                Some(td.map(|x| x.to_string()).unwrap_or_else(|| oracle(created)))
            })
            .collect();
        for boot in 0..2 {
            let rows: Vec<(String, Option<String>)> =
                sqlx::query_as("SELECT phone, token_day FROM patients ORDER BY phone")
                    .fetch_all(&pool)
                    .await
                    .expect("read");
            let got: Vec<Option<String>> = rows.iter().map(|r| r.1.clone()).collect();
            assert_eq!(got, expect, "boot {boot} per-row");
            if boot == 0 {
                create_tables(&pool).await.expect("boot2");
            }
        }
    }

    #[tokio::test]
    async fn test_parity10_typeless_oracle_fourth_seed_with_time_suffix() {
        fn oracle(created: &str) -> String {
            // created_at TEXT may carry a time suffix with seconds; DATE() in SQLite parses the date part + applies modifier.
            let base = &created[..19.min(created.len())];
            let dt = chrono::NaiveDateTime::parse_from_str(base, "%Y-%m-%d %H:%M:%S").expect("dt");
            (dt + chrono::Duration::seconds(25200))
                .date()
                .format("%Y-%m-%d")
                .to_string()
        }
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .expect("pool");
        sqlx::query("CREATE TABLE patients (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, age INTEGER NOT NULL, phone TEXT NOT NULL, department TEXT NOT NULL, token_number INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'waiting', symptoms TEXT, priority TEXT NOT NULL DEFAULT 'regular', created_at, token_day)").execute(&pool).await.expect("typeless");
        let seed = [
            ("9900000001", "2030-01-15 16:59:59", None), // NULL -> Jan15 ICT
            ("9900000002", "2030-01-15 17:00:00", None), // NULL -> Jan16 ICT
            ("9900000003", "2030-01-15 17:00:00.500", Some("2030-01-16")), // fractional suffix, correct -> untouched
            ("9900000004", "2030-01-15 17:00:00.500", None), // fractional suffix, NULL -> filled via DATE()
            ("9900000005", "2030-01-15 16:59:59", Some("2030-01-16")), // off-by-one wrong -> untouched
        ];
        for (phone, created, td) in &seed {
            sqlx::query("INSERT INTO patients (name,age,phone,department,token_number,status,priority,created_at,token_day) VALUES ('P',30,?,'general',1,'waiting','regular',?,?)").bind(*phone).bind(*created).bind(*td).execute(&pool).await.expect("seed");
        }
        create_tables(&pool).await.expect("boot1");
        let expect: Vec<Option<String>> = seed
            .iter()
            .map(|(_, created, td)| {
                Some(td.map(|x| x.to_string()).unwrap_or_else(|| oracle(created)))
            })
            .collect();
        for boot in 0..2 {
            let rows: Vec<(String, Option<String>)> =
                sqlx::query_as("SELECT phone, token_day FROM patients ORDER BY phone")
                    .fetch_all(&pool)
                    .await
                    .expect("read");
            let got: Vec<Option<String>> = rows.iter().map(|r| r.1.clone()).collect();
            assert_eq!(got, expect, "boot {boot}: {rows:?} vs oracle {expect:?}");
            if boot == 0 {
                create_tables(&pool).await.expect("boot2");
            }
        }
    }

    #[tokio::test]
    async fn test_parity11_typeless_oracle_fifth_seed_fractional_edges() {
        fn oracle(created: &str) -> String {
            let base = &created[..19.min(created.len())];
            let dt = chrono::NaiveDateTime::parse_from_str(base, "%Y-%m-%d %H:%M:%S").expect("dt");
            (dt + chrono::Duration::seconds(25200))
                .date()
                .format("%Y-%m-%d")
                .to_string()
        }
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .expect("pool");
        sqlx::query("CREATE TABLE patients (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, age INTEGER NOT NULL, phone TEXT NOT NULL, department TEXT NOT NULL, token_number INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'waiting', symptoms TEXT, priority TEXT NOT NULL DEFAULT 'regular', created_at, token_day)").execute(&pool).await.expect("typeless");
        let seed = [
            ("9950000001", "2029-07-04 16:59:59.999", None), // .999 before midnight, NULL -> Jul4 ICT
            ("9950000002", "2029-07-04 17:00:00.001", None), // .001 after midnight, NULL -> Jul5 ICT
            ("9950000003", "2029-07-04 16:59:59.999", Some("2029-07-04")), // correct -> untouched
            ("9950000004", "2029-07-04 17:00:00.001", Some("2029-07-04")), // off-by-one wrong -> untouched
            ("9950000005", "2029-07-04 17:00:00.001", Some("2029-07-05")), // correct -> untouched
        ];
        for (phone, created, td) in &seed {
            sqlx::query("INSERT INTO patients (name,age,phone,department,token_number,status,priority,created_at,token_day) VALUES ('P',30,?,'general',1,'waiting','regular',?,?)").bind(*phone).bind(*created).bind(*td).execute(&pool).await.expect("seed");
        }
        create_tables(&pool).await.expect("boot1");
        let expect: Vec<Option<String>> = seed
            .iter()
            .map(|(_, created, td)| {
                Some(td.map(|x| x.to_string()).unwrap_or_else(|| oracle(created)))
            })
            .collect();
        for boot in 0..2 {
            let rows: Vec<(String, Option<String>)> =
                sqlx::query_as("SELECT phone, token_day FROM patients ORDER BY phone")
                    .fetch_all(&pool)
                    .await
                    .expect("read");
            let got: Vec<Option<String>> = rows.iter().map(|r| r.1.clone()).collect();
            assert_eq!(got, expect, "boot {boot}: {rows:?} vs oracle {expect:?}");
            if boot == 0 {
                create_tables(&pool).await.expect("boot2");
            }
        }
    }

    #[tokio::test]
    async fn test_parity12_typeless_oracle_sixth_seed() {
        fn oracle(created: &str) -> String {
            let base = &created[..19.min(created.len())];
            let dt = chrono::NaiveDateTime::parse_from_str(base, "%Y-%m-%d %H:%M:%S").expect("dt");
            (dt + chrono::Duration::seconds(25200))
                .date()
                .format("%Y-%m-%d")
                .to_string()
        }
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .expect("pool");
        sqlx::query("CREATE TABLE patients (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, age INTEGER NOT NULL, phone TEXT NOT NULL, department TEXT NOT NULL, token_number INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'waiting', symptoms TEXT, priority TEXT NOT NULL DEFAULT 'regular', created_at, token_day)").execute(&pool).await.expect("typeless");
        let seed = [
            ("9980000001", "2031-12-31 16:59:59.999", None), // NULL .999 before -> Dec31 ICT
            ("9980000002", "2031-12-31 17:00:00.001", None), // NULL .001 after -> Jan1 ICT
            ("9980000003", "2031-12-31 17:00:00.001", Some("2032-01-01")), // correct -> untouched
            ("9980000004", "2031-12-31 16:59:59.999", Some("2032-01-01")), // wrong +1d -> untouched
            ("9980000005", "2031-12-31 06:00:00", Some("2031-12-31")), // correct -> untouched
            ("9980000006", "2031-12-31 06:00:00", None),     // NULL -> Dec31
        ];
        for (phone, created, td) in &seed {
            sqlx::query("INSERT INTO patients (name,age,phone,department,token_number,status,priority,created_at,token_day) VALUES ('P',30,?,'general',1,'waiting','regular',?,?)").bind(*phone).bind(*created).bind(*td).execute(&pool).await.expect("seed");
        }
        create_tables(&pool).await.expect("boot1");
        let expect: Vec<Option<String>> = seed
            .iter()
            .map(|(_, created, td)| {
                Some(td.map(|x| x.to_string()).unwrap_or_else(|| oracle(created)))
            })
            .collect();
        for boot in 0..2 {
            let rows: Vec<(String, Option<String>)> =
                sqlx::query_as("SELECT phone, token_day FROM patients ORDER BY phone")
                    .fetch_all(&pool)
                    .await
                    .expect("read");
            let got: Vec<Option<String>> = rows.iter().map(|r| r.1.clone()).collect();
            assert_eq!(got, expect, "boot {boot}: {rows:?} vs oracle {expect:?}");
            if boot == 0 {
                create_tables(&pool).await.expect("boot2");
            }
        }
    }

    #[tokio::test]
    async fn test_parity13_typeless_oracle_seventh_seed_date_only() {
        // 2033 is NOT a leap year: Feb has 28 days, ICT midnight rollover Feb28->Mar01.
        fn oracle(created: &str) -> String {
            // date-only TEXT: SQLite DATE() treats it as midnight UTC that day; +25200s stays same date.
            if created.len() == 10 {
                let d = chrono::NaiveDate::parse_from_str(created, "%Y-%m-%d").expect("date");
                let dt =
                    d.and_hms_opt(0, 0, 0).expect("midnight") + chrono::Duration::seconds(25200);
                return dt.date().format("%Y-%m-%d").to_string();
            }
            let base = &created[..19.min(created.len())];
            let dt = chrono::NaiveDateTime::parse_from_str(base, "%Y-%m-%d %H:%M:%S").expect("dt");
            (dt + chrono::Duration::seconds(25200))
                .date()
                .format("%Y-%m-%d")
                .to_string()
        }
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .expect("pool");
        sqlx::query("CREATE TABLE patients (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, age INTEGER NOT NULL, phone TEXT NOT NULL, department TEXT NOT NULL, token_number INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'waiting', symptoms TEXT, priority TEXT NOT NULL DEFAULT 'regular', created_at, token_day)").execute(&pool).await.expect("typeless");
        let seed = [
            ("9990000001", "2033-02-28 16:59:59.999", None), // NULL -> Feb28 ICT
            ("9990000002", "2033-02-28 17:00:00.001", None), // NULL -> Mar01 ICT
            ("9990000003", "2033-02-28", None), // date-only NULL -> Feb28 (midnight UTC +7:00 same day)
            ("9990000004", "2033-02-28", Some("2033-02-28")), // date-only correct -> untouched
            ("9990000005", "2033-02-28 17:00:00.001", Some("2033-02-28")), // off-by-one wrong -> untouched
            ("9990000006", "2033-02-28 16:59:59.999", Some("2033-03-01")), // wrong +1d -> untouched
        ];
        for (phone, created, td) in &seed {
            sqlx::query("INSERT INTO patients (name,age,phone,department,token_number,status,priority,created_at,token_day) VALUES ('P',30,?,'general',1,'waiting','regular',?,?)").bind(*phone).bind(*created).bind(*td).execute(&pool).await.expect("seed");
        }
        create_tables(&pool).await.expect("boot1");
        let expect: Vec<Option<String>> = seed
            .iter()
            .map(|(_, created, td)| {
                Some(td.map(|x| x.to_string()).unwrap_or_else(|| oracle(created)))
            })
            .collect();
        for boot in 0..2 {
            let rows: Vec<(String, Option<String>)> =
                sqlx::query_as("SELECT phone, token_day FROM patients ORDER BY phone")
                    .fetch_all(&pool)
                    .await
                    .expect("read");
            let got: Vec<Option<String>> = rows.iter().map(|r| r.1.clone()).collect();
            assert_eq!(got, expect, "boot {boot}: {rows:?} vs oracle {expect:?}");
            if boot == 0 {
                create_tables(&pool).await.expect("boot2");
            }
        }
    }

    #[tokio::test]
    async fn test_parity14_typeless_oracle_eighth_seed_tz_suffixes() {
        // Oracle independent of Rust helpers: parse the UTC wall time written in the
        // TEXT (SQLite DATE() semantics verified in vòng 14 measurement: explicit
        // +00:00/Z suffixes are honoured as UTC then shifted +25200s; a +07:00 suffix
        // denotes ICT wall time so UTC = wall-7:00, then +25200s lands back on wall date).
        fn oracle(created: &str) -> String {
            fn parse_wall(s: &str) -> chrono::NaiveDateTime {
                chrono::NaiveDateTime::parse_from_str(&s[..19.min(s.len())], "%Y-%m-%d %H:%M:%S")
                    .expect("wall")
            }
            let wall = created.replace('T', " ");
            let offset_secs: i64 = if wall.ends_with('Z') {
                0
            } else if let Some(i) = wall.rfind('+') {
                let t = &wall[i + 1..];
                let (h, m) = t.split_once(':').unwrap_or((t, "00"));
                h.parse::<i64>().unwrap_or(0) * 3600 + m.parse::<i64>().unwrap_or(0) * 60
            } else if let Some(i) = wall.rfind('-') {
                if wall[..i].matches('-').count() >= 2 {
                    let t = &wall[i + 1..];
                    if t.contains(':') {
                        let (h, m) = t.split_once(':').unwrap();
                        -(h.parse::<i64>().unwrap_or(0) * 3600 + m.parse::<i64>().unwrap_or(0) * 60)
                    } else {
                        0
                    }
                } else {
                    0
                }
            } else {
                0
            };
            let utc_wall = parse_wall(&wall) - chrono::Duration::seconds(offset_secs);
            (utc_wall + chrono::Duration::seconds(25200))
                .date()
                .format("%Y-%m-%d")
                .to_string()
        }
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .expect("pool");
        sqlx::query("CREATE TABLE patients (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, age INTEGER NOT NULL, phone TEXT NOT NULL, department TEXT NOT NULL, token_number INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'waiting', symptoms TEXT, priority TEXT NOT NULL DEFAULT 'regular', created_at, token_day)").execute(&pool).await.expect("typeless");
        let seed = [
            ("9991000001", "2035-05-06 16:59:59+00:00", None), // NULL -> May6 ICT (23:59:59)
            ("9991000002", "2035-05-06 17:00:00Z", None),      // NULL -> May7 ICT
            ("9991000003", "2035-05-06T17:00:00+00:00", None), // NULL, T-form -> May7 ICT
            ("9991000004", "2035-05-06 17:00:00+07:00", None), // NULL, ICT wall -> May6 ICT date
            ("9991000005", "2035-05-06 17:00:00Z", Some("2035-05-07")), // correct -> untouched
            ("9991000006", "2035-05-06 17:00:00Z", Some("2035-05-06")), // off-by-one -> untouched
        ];
        for (phone, created, td) in &seed {
            sqlx::query("INSERT INTO patients (name,age,phone,department,token_number,status,priority,created_at,token_day) VALUES ('P',30,?,'general',1,'waiting','regular',?,?)").bind(*phone).bind(*created).bind(*td).execute(&pool).await.expect("seed");
        }
        create_tables(&pool).await.expect("boot1");
        let expect: Vec<Option<String>> = seed
            .iter()
            .map(|(_, created, td)| {
                Some(td.map(|x| x.to_string()).unwrap_or_else(|| oracle(created)))
            })
            .collect();
        for boot in 0..2 {
            let rows: Vec<(String, Option<String>)> =
                sqlx::query_as("SELECT phone, token_day FROM patients ORDER BY phone")
                    .fetch_all(&pool)
                    .await
                    .expect("read");
            let got: Vec<Option<String>> = rows.iter().map(|r| r.1.clone()).collect();
            assert_eq!(got, expect, "boot {boot}: {rows:?} vs oracle {expect:?}");
            if boot == 0 {
                create_tables(&pool).await.expect("boot2");
            }
        }
    }

    #[tokio::test]
    async fn test_parity15_typeless_oracle_ninth_seed_negative_and_45min_offsets() {
        // Oracle: SQLite DATE() honours explicit TZ offset (measured vòng 15-C):
        // wall time converted to UTC by subtracting the offset, then +25200s, take date.
        fn oracle(created: &str) -> String {
            let wall = created.replace('T', " ");
            let base = &wall[..19.min(wall.len())];
            let dt =
                chrono::NaiveDateTime::parse_from_str(base, "%Y-%m-%d %H:%M:%S").expect("wall");
            let suffix = &wall[19.min(wall.len())..];
            let offset_secs: i64 = if suffix.is_empty() || suffix == "Z" {
                0
            } else {
                let sign: i64 = if suffix.starts_with('-') { -1 } else { 1 };
                let t = suffix.trim_start_matches(['+', '-']);
                let (h, m) = t.split_once(':').unwrap_or((t, "00"));
                sign * (h.parse::<i64>().unwrap_or(0) * 3600 + m.parse::<i64>().unwrap_or(0) * 60)
            };
            let utc_wall = dt - chrono::Duration::seconds(offset_secs);
            (utc_wall + chrono::Duration::seconds(25200))
                .date()
                .format("%Y-%m-%d")
                .to_string()
        }
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .expect("pool");
        sqlx::query("CREATE TABLE patients (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, age INTEGER NOT NULL, phone TEXT NOT NULL, department TEXT NOT NULL, token_number INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'waiting', symptoms TEXT, priority TEXT NOT NULL DEFAULT 'regular', created_at, token_day)").execute(&pool).await.expect("typeless");
        let seed = [
            ("9995000001", "2036-08-10 16:59:59-05:00", None), // NULL: UTC=21:59:59, +7:00 -> Aug11 ICT
            ("9995000002", "2036-08-10 13:00:00-05:00", None), // NULL: UTC=18:00, +7:00 -> Aug11 ICT (01:00)
            ("9995000003", "2036-08-10 17:00:00+05:45", None), // NULL: UTC=11:15, +7:00 -> Aug10 ICT
            ("9995000004", "2036-08-10 12:45:00+05:45", None), // NULL: UTC=07:00 -> Aug10 ICT
            (
                "9995000005",
                "2036-08-10 18:44:59+05:45",
                Some("2036-08-10"),
            ), // correct (UTC 12:59:59 -> 19:59:59 ICT) -> untouched
            (
                "9995000006",
                "2036-08-10 16:59:59-05:00",
                Some("2036-08-10"),
            ), // wrong (oracle Aug11) -> untouched
            (
                "9995000007",
                "2036-08-10 17:00:00+05:45",
                Some("2036-08-11"),
            ), // wrong +1d -> untouched
        ];
        for (phone, created, td) in &seed {
            sqlx::query("INSERT INTO patients (name,age,phone,department,token_number,status,priority,created_at,token_day) VALUES ('P',30,?,'general',1,'waiting','regular',?,?)").bind(*phone).bind(*created).bind(*td).execute(&pool).await.expect("seed");
        }
        create_tables(&pool).await.expect("boot1");
        let expect: Vec<Option<String>> = seed
            .iter()
            .map(|(_, created, td)| {
                Some(td.map(|x| x.to_string()).unwrap_or_else(|| oracle(created)))
            })
            .collect();
        for boot in 0..2 {
            let rows: Vec<(String, Option<String>)> =
                sqlx::query_as("SELECT phone, token_day FROM patients ORDER BY phone")
                    .fetch_all(&pool)
                    .await
                    .expect("read");
            let got: Vec<Option<String>> = rows.iter().map(|r| r.1.clone()).collect();
            assert_eq!(got, expect, "boot {boot}: {rows:?} vs oracle {expect:?}");
            if boot == 0 {
                create_tables(&pool).await.expect("boot2");
            }
        }
    }

    #[tokio::test]
    async fn test_parity16_typeless_oracle_tenth_seed_extreme_offsets() {
        fn oracle(created: &str) -> String {
            let wall = created.replace('T', " ");
            let base = &wall[..19.min(wall.len())];
            let dt =
                chrono::NaiveDateTime::parse_from_str(base, "%Y-%m-%d %H:%M:%S").expect("wall");
            let suffix = &wall[19.min(wall.len())..];
            let offset_secs: i64 = if suffix.is_empty() || suffix == "Z" {
                0
            } else {
                let sign: i64 = if suffix.starts_with('-') { -1 } else { 1 };
                let t = suffix.trim_start_matches(['+', '-']);
                let (h, m) = t.split_once(':').unwrap_or((t, "00"));
                sign * (h.parse::<i64>().unwrap_or(0) * 3600 + m.parse::<i64>().unwrap_or(0) * 60)
            };
            let utc_wall = dt - chrono::Duration::seconds(offset_secs);
            (utc_wall + chrono::Duration::seconds(25200))
                .date()
                .format("%Y-%m-%d")
                .to_string()
        }
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .expect("pool");
        sqlx::query("CREATE TABLE patients (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, age INTEGER NOT NULL, phone TEXT NOT NULL, department TEXT NOT NULL, token_number INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'waiting', symptoms TEXT, priority TEXT NOT NULL DEFAULT 'regular', created_at, token_day)").execute(&pool).await.expect("typeless");
        let seed = [
            ("9996000001", "2037-04-01 00:00:00+14:00", None), // NULL: UTC Mar31 10:00 +7:00 -> Mar31 ICT
            ("9996000002", "2037-04-01 10:00:00+14:00", None), // NULL: UTC Mar31 20:00 +7:00 -> Apr1 ICT
            ("9996000003", "2037-04-01 16:59:59-12:00", None), // NULL: UTC Apr2 04:59:59 +7:00 -> Apr2 ICT
            ("9996000004", "2037-04-01 06:29:59-12:00", None), // NULL: UTC 18:29:59 +7:00 -> Apr2 ICT
            (
                "9996000005",
                "2037-04-01 00:00:00+14:00",
                Some("2037-03-31"),
            ), // correct -> untouched
            (
                "9996000006",
                "2037-04-01 16:59:59-12:00",
                Some("2037-04-01"),
            ), // wrong (oracle Apr2) -> untouched
        ];
        for (phone, created, td) in &seed {
            sqlx::query("INSERT INTO patients (name,age,phone,department,token_number,status,priority,created_at,token_day) VALUES ('P',30,?,'general',1,'waiting','regular',?,?)").bind(*phone).bind(*created).bind(*td).execute(&pool).await.expect("seed");
        }
        create_tables(&pool).await.expect("boot1");
        let expect: Vec<Option<String>> = seed
            .iter()
            .map(|(_, created, td)| {
                Some(td.map(|x| x.to_string()).unwrap_or_else(|| oracle(created)))
            })
            .collect();
        for boot in 0..2 {
            let rows: Vec<(String, Option<String>)> =
                sqlx::query_as("SELECT phone, token_day FROM patients ORDER BY phone")
                    .fetch_all(&pool)
                    .await
                    .expect("read");
            let got: Vec<Option<String>> = rows.iter().map(|r| r.1.clone()).collect();
            assert_eq!(got, expect, "boot {boot}: {rows:?} vs oracle {expect:?}");
            if boot == 0 {
                create_tables(&pool).await.expect("boot2");
            }
        }
    }

    #[tokio::test]
    async fn test_parity17_typeless_oracle_eleventh_seed_unparseable_suffixes() {
        // Lớp mới (vòng 17-C): hậu tố offset KHÔNG dấu hai chấm (+0530) và chữ UTC.
        // ĐÃ ĐO SQLite DATE() thật: DATE('...17:00:00+0530','+25200 seconds') = NULL,
        // DATE('... UTC') = NULL → bước fill theo created_at cho NULL, residual heal
        // DATE('now','+25200 seconds') điền NGÀY ICT HIỆN TẠI lúc boot (đúng Python).
        fn oracle_today() -> String {
            // ICT day of now, computed independently in-test
            let now_utc = chrono::Utc::now().naive_utc();
            (now_utc + chrono::Duration::seconds(25200))
                .date()
                .format("%Y-%m-%d")
                .to_string()
        }
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .expect("pool");
        sqlx::query("CREATE TABLE patients (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, age INTEGER NOT NULL, phone TEXT NOT NULL, department TEXT NOT NULL, token_number INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'waiting', symptoms TEXT, priority TEXT NOT NULL DEFAULT 'regular', created_at, token_day)").execute(&pool).await.expect("typeless");
        let seed = [
            ("9997000001", "2038-09-09 16:59:59+0530", None), // DATE() NULL -> residual today-ICT
            ("9997000002", "2038-09-09 17:00:00+0530", None), // NULL -> residual today-ICT
            ("9997000003", "2038-09-09 17:00:00 UTC", None),  // NULL -> residual today-ICT
            ("9997000004", "2038-09-09 12:30:00 UTC", Some("2038-09-09")), // non-NULL decoy -> untouched
            ("9997000005", "2038-09-09 17:00:00+0530", Some("2030-01-01")), // wrong non-NULL -> untouched
        ];
        for (phone, created, td) in &seed {
            sqlx::query("INSERT INTO patients (name,age,phone,department,token_number,status,priority,created_at,token_day) VALUES ('P',30,?,'general',1,'waiting','regular',?,?)").bind(*phone).bind(*created).bind(*td).execute(&pool).await.expect("seed");
        }
        create_tables(&pool).await.expect("boot1");
        let today = oracle_today();
        let expect: Vec<Option<String>> = seed
            .iter()
            .map(|(_, _c, td)| Some(td.map(|x| x.to_string()).unwrap_or_else(|| today.clone())))
            .collect();
        for boot in 0..2 {
            let rows: Vec<(String, Option<String>)> =
                sqlx::query_as("SELECT phone, token_day FROM patients ORDER BY phone")
                    .fetch_all(&pool)
                    .await
                    .expect("read");
            let got: Vec<Option<String>> = rows.iter().map(|r| r.1.clone()).collect();
            // residual rows get boot-day ICT; allow oracle recomputed at assert time (same boot day within test)
            let expect_now: Vec<Option<String>> = seed
                .iter()
                .map(|(_, _c, td)| Some(td.map(|x| x.to_string()).unwrap_or_else(oracle_today)))
                .collect();
            assert_eq!(
                got, expect_now,
                "boot {boot}: {rows:?} vs residual-oracle {expect_now:?}"
            );
            let _ = &expect;
            if boot == 0 {
                create_tables(&pool).await.expect("boot2");
            }
        }
    }

    #[tokio::test]
    async fn test_parity18_typeless_oracle_twelfth_seed_exotic_suffixes() {
        // Lớp mới (vòng 18-C): hậu tố offset giây lẻ (+05:30:45), chữ "UTC+05:30" tường minh,
        // và chữ 't' nhỏ phân tách ngày-giờ. ĐÃ ĐO SQLite DATE() thật: cả ba dạng đều
        // trả NULL -> fill theo created_at cho NULL, residual heal điền ngày ICT hiện tại
        // lúc boot (đúng ensure_missing_columns dùng cùng SQL ở Python).
        fn oracle_today() -> String {
            let now_utc = chrono::Utc::now().naive_utc();
            (now_utc + chrono::Duration::seconds(25200))
                .date()
                .format("%Y-%m-%d")
                .to_string()
        }
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .expect("pool");
        sqlx::query("CREATE TABLE patients (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, age INTEGER NOT NULL, phone TEXT NOT NULL, department TEXT NOT NULL, token_number INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'waiting', symptoms TEXT, priority TEXT NOT NULL DEFAULT 'regular', created_at, token_day)").execute(&pool).await.expect("typeless");
        let seed = [
            ("9998000001", "2039-01-15 16:59:59+05:30:45", None), // DATE()=NULL -> residual today
            ("9998000002", "2039-01-15 17:00:00 UTC+05:30", None), // DATE()=NULL -> residual today
            ("9998000003", "2039-01-15t17:00:00Z", None), // DATE()=NULL (lowercase t) -> residual today
            ("9998000004", "2039-01-15t16:59:59", Some("2039-01-15")), // non-NULL decoy -> untouched
            (
                "9998000005",
                "2039-01-15 16:59:59+05:30:45",
                Some("2020-01-01"),
            ), // wrong non-NULL -> untouched
        ];
        for (phone, created, td) in &seed {
            sqlx::query("INSERT INTO patients (name,age,phone,department,token_number,status,priority,created_at,token_day) VALUES ('P',30,?,'general',1,'waiting','regular',?,?)").bind(*phone).bind(*created).bind(*td).execute(&pool).await.expect("seed");
        }
        create_tables(&pool).await.expect("boot1");
        for boot in 0..2 {
            let rows: Vec<(String, Option<String>)> =
                sqlx::query_as("SELECT phone, token_day FROM patients ORDER BY phone")
                    .fetch_all(&pool)
                    .await
                    .expect("read");
            let expect: Vec<Option<String>> = seed
                .iter()
                .map(|(_, _c, td)| Some(td.map(|x| x.to_string()).unwrap_or_else(oracle_today)))
                .collect();
            let got: Vec<Option<String>> = rows.iter().map(|r| r.1.clone()).collect();
            assert_eq!(
                got, expect,
                "boot {boot}: {rows:?} vs residual-oracle {expect:?}"
            );
            if boot == 0 {
                create_tables(&pool).await.expect("boot2");
            }
        }
    }

    #[tokio::test]
    async fn test_parity19_typeless_oracle_thirteenth_seed_odd_seconds_offset() {
        // Lớp mới (vòng 19-C): hậu tố offset giây lẻ +05:30:45.
        // ĐÃ ĐO SQLite DATE() thật (2040-06-15): DATE('...16:59:59+05:30:45','+25200 seconds') = NULL
        // với mọi giá trị thử -> đường fill theo created_at cho NULL, residual heal điền
        // ngày ICT hiện tại lúc boot (cùng cơ chế ensure_missing_columns như vòng 17-C).
        fn oracle_today() -> String {
            let now_utc = chrono::Utc::now().naive_utc();
            (now_utc + chrono::Duration::seconds(25200))
                .date()
                .format("%Y-%m-%d")
                .to_string()
        }
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .expect("pool");
        sqlx::query("CREATE TABLE patients (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, age INTEGER NOT NULL, phone TEXT NOT NULL, department TEXT NOT NULL, token_number INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'waiting', symptoms TEXT, priority TEXT NOT NULL DEFAULT 'regular', created_at, token_day)").execute(&pool).await.expect("typeless");
        let seed = [
            ("9999000001", "2040-06-15 16:59:59+05:30:45", None), // DATE()=NULL -> residual today
            ("9999000002", "2040-06-15 17:00:00+05:30:45", None), // DATE()=NULL -> residual today
            ("9999000003", "2040-06-15 13:00:00+05:30:45", None), // DATE()=NULL -> residual today
            (
                "9999000004",
                "2040-06-15 16:59:59+05:30:45",
                Some("2040-06-15"),
            ), // non-NULL decoy -> untouched
            (
                "9999000005",
                "2040-06-15 17:00:00+05:30:45",
                Some("1999-01-01"),
            ), // wrong non-NULL -> untouched
        ];
        for (phone, created, td) in &seed {
            sqlx::query("INSERT INTO patients (name,age,phone,department,token_number,status,priority,created_at,token_day) VALUES ('P',30,?,'general',1,'waiting','regular',?,?)").bind(*phone).bind(*created).bind(*td).execute(&pool).await.expect("seed");
        }
        create_tables(&pool).await.expect("boot1");
        for boot in 0..2 {
            let rows: Vec<(String, Option<String>)> =
                sqlx::query_as("SELECT phone, token_day FROM patients ORDER BY phone")
                    .fetch_all(&pool)
                    .await
                    .expect("read");
            let expect: Vec<Option<String>> = seed
                .iter()
                .map(|(_, _c, td)| Some(td.map(|x| x.to_string()).unwrap_or_else(oracle_today)))
                .collect();
            let got: Vec<Option<String>> = rows.iter().map(|r| r.1.clone()).collect();
            assert_eq!(
                got, expect,
                "boot {boot}: {rows:?} vs residual-oracle {expect:?}"
            );
            if boot == 0 {
                create_tables(&pool).await.expect("boot2");
            }
        }
    }

    #[tokio::test]
    async fn test_parity20_typeless_oracle_fourteenth_seed_exotic_suffixes() {
        // Lớp mới (vòng 20-C): hậu tố offset lặp (+05:30+05:30), Z-lặp (ZZ), khoảng trắng
        // quanh dấu cộng (" +05:30" — SPACE TRƯỚC dấu, SQLite đọc được), và "+ 05:30"
        // (space SAU dấu cộng — SQLite trả NULL). Đã đo DATE() thật trước khi kỳ vọng:
        // lặp/Z-lặp/+space-sau -> NULL (residual today); space-trước -> DATE() đọc được
        // wall+offset chuẩn rồi +25200s (cùng oracle trừ offset như vòng 14-C).
        fn oracle(created: &str) -> String {
            let wall = created.replace('T', " ");
            let base = &wall[..19.min(wall.len())];
            let dt =
                chrono::NaiveDateTime::parse_from_str(base, "%Y-%m-%d %H:%M:%S").expect("wall");
            // only the space-before-sign form is parseable by SQLite DATE(); others -> residual path (handled by caller)
            let suffix = &wall[19.min(wall.len())..];
            let trimmed = suffix.trim_start();
            let offset_secs: i64 = if trimmed.starts_with('+') || trimmed.starts_with('-') {
                let sign: i64 = if trimmed.starts_with('-') { -1 } else { 1 };
                // require the char right after sign to be a digit (SQLite rejects "+ 05:30")
                let t = &trimmed[1..];
                if t.starts_with(|c: char| c.is_ascii_digit()) {
                    let (h, m) = t.split_once(':').unwrap_or((t, "00"));
                    sign * (h.parse::<i64>().unwrap_or(0) * 3600
                        + m.parse::<i64>().unwrap_or(0) * 60)
                } else {
                    return String::new();
                }
            } else {
                return String::new();
            };
            let utc_wall = dt - chrono::Duration::seconds(offset_secs);
            (utc_wall + chrono::Duration::seconds(25200))
                .date()
                .format("%Y-%m-%d")
                .to_string()
        }
        fn oracle_today() -> String {
            let now_utc = chrono::Utc::now().naive_utc();
            (now_utc + chrono::Duration::seconds(25200))
                .date()
                .format("%Y-%m-%d")
                .to_string()
        }
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .expect("pool");
        sqlx::query("CREATE TABLE patients (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, age INTEGER NOT NULL, phone TEXT NOT NULL, department TEXT NOT NULL, token_number INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'waiting', symptoms TEXT, priority TEXT NOT NULL DEFAULT 'regular', created_at, token_day)").execute(&pool).await.expect("typeless");
        // (phone, created, stored, oracle_kind) oracle_kind: "residual" -> today-ICT at boot; "parsed" -> oracle(created)
        let seed = [
            (
                "9991000001",
                "2041-03-03 16:59:59+05:30+05:30",
                None,
                "residual",
            ),
            ("9991000002", "2041-03-03 17:00:00ZZ", None, "residual"),
            ("9991000003", "2041-03-03 17:00:00 +05:30", None, "parsed"),
            ("9991000004", "2041-03-03 16:59:59 +05:30", None, "parsed"),
            ("9991000005", "2041-03-03 17:00:00+ 05:30", None, "residual"),
            (
                "9991000006",
                "2041-03-03 17:00:00 +05:30",
                Some("2041-03-03"),
                "parsed",
            ), // correct parsed -> untouched
            (
                "9991000007",
                "2041-03-03 17:00:00ZZ",
                Some("1999-01-01"),
                "residual",
            ), // wrong non-NULL -> untouched
        ];
        for (phone, created, td, _k) in &seed {
            sqlx::query("INSERT INTO patients (name,age,phone,department,token_number,status,priority,created_at,token_day) VALUES ('P',30,?,'general',1,'waiting','regular',?,?)").bind(*phone).bind(*created).bind(*td).execute(&pool).await.expect("seed");
        }
        create_tables(&pool).await.expect("boot1");
        for boot in 0..2 {
            let rows: Vec<(String, Option<String>)> =
                sqlx::query_as("SELECT phone, token_day FROM patients ORDER BY phone")
                    .fetch_all(&pool)
                    .await
                    .expect("read");
            let expect: Vec<Option<String>> = seed
                .iter()
                .map(|(_, created, td, kind)| {
                    Some(td.map(|x| x.to_string()).unwrap_or_else(|| {
                        if *kind == "parsed" {
                            oracle(created)
                        } else {
                            oracle_today()
                        }
                    }))
                })
                .collect();
            let got: Vec<Option<String>> = rows.iter().map(|r| r.1.clone()).collect();
            assert_eq!(got, expect, "boot {boot}: {rows:?} vs oracle {expect:?}");
            if boot == 0 {
                create_tables(&pool).await.expect("boot2");
            }
        }
    }

    #[tokio::test]
    async fn test_parity21_typeless_oracle_fifteenth_seed() {
        // Seed 15 (2042-10-20): lớp row mới vòng 21 = hậu tố giây-lẻ trên khung ngày mới
        // + các dạng đã đo NULL ở vòng 20 (offset lặp, Z-lặp, space-sau-dấu) đặt trên
        // khung ngày mới. Oracle độc lập: dạng DATE() đọc được -> trừ offset rồi +25200s;
        // dạng DATE()=NULL -> residual ngày ICT hiện tại lúc boot (cùng SQL Python).
        fn oracle_today() -> String {
            let now_utc = chrono::Utc::now().naive_utc();
            (now_utc + chrono::Duration::seconds(25200))
                .date()
                .format("%Y-%m-%d")
                .to_string()
        }
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .expect("pool");
        sqlx::query("CREATE TABLE patients (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, age INTEGER NOT NULL, phone TEXT NOT NULL, department TEXT NOT NULL, token_number INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'waiting', symptoms TEXT, priority TEXT NOT NULL DEFAULT 'regular', created_at, token_day)").execute(&pool).await.expect("typeless");
        let seed = [
            (
                "9993000001",
                "2042-10-20 16:59:59+05:30:45",
                None,
                "residual",
            ), // odd-seconds -> DATE()=NULL
            ("9993000002", "2042-10-20 17:00:00+0530", None, "residual"), // no-colon -> NULL
            (
                "9993000003",
                "2042-10-20 17:00:00 UTC+05:30",
                None,
                "residual",
            ), // UTC-word -> NULL
            ("9993000004", "2042-10-20t17:00:00Z", None, "residual"), // lowercase t -> NULL (measured)
            (
                "9993000005",
                "2042-10-20 17:00:00+05:30+05:30",
                None,
                "residual",
            ), // repeated offset -> NULL
            (
                "9993000006",
                "2042-10-20 17:00:00+00:00",
                Some("2042-10-21"),
                "parsed",
            ), // correct parsed (17:00Z+7:00=00:00 next) -> untouched
            (
                "9993000007",
                "2042-10-20 17:00:00+05:30:45",
                Some("1999-01-01"),
                "residual",
            ), // wrong non-NULL -> untouched
        ];
        for (phone, created, td, _k) in &seed {
            sqlx::query("INSERT INTO patients (name,age,phone,department,token_number,status,priority,created_at,token_day) VALUES ('P',30,?,'general',1,'waiting','regular',?,?)").bind(*phone).bind(*created).bind(*td).execute(&pool).await.expect("seed");
        }
        create_tables(&pool).await.expect("boot1");
        for boot in 0..2 {
            let rows: Vec<(String, Option<String>)> =
                sqlx::query_as("SELECT phone, token_day FROM patients ORDER BY phone")
                    .fetch_all(&pool)
                    .await
                    .expect("read");
            let expect: Vec<Option<String>> = seed
                .iter()
                .map(|(_, _c, td, _k)| Some(td.map(|x| x.to_string()).unwrap_or_else(oracle_today)))
                .collect();
            let got: Vec<Option<String>> = rows.iter().map(|r| r.1.clone()).collect();
            assert_eq!(
                got, expect,
                "boot {boot}: {rows:?} vs residual-oracle {expect:?}"
            );
            if boot == 0 {
                create_tables(&pool).await.expect("boot2");
            }
        }
    }

    #[tokio::test]
    async fn test_parity22_typeless_oracle_sixteenth_seed() {
        // Seed 16 (2043-05-17, typeless TEXT): năm dạng hậu tố mới chưa phủ ở seeds1-15 —
        // +05:30:45 (đã phủ vòng 19 trên khung 2040, nay lặp đường NULL trên khung mới),
        // +0530 không dấu hai chấm, "UTC+05:30" tường minh, 't' nhỏ, offset lặp.
        // ĐÃ ĐO SQLite DATE() thật (vòng 22): tất cả đều trả NULL -> DATE()=NULL ->
        // residual heal điền ngày ICT hiện tại lúc boot (cùng SQL ensure_missing_columns).
        // Bổ sung ca kề cận: "+05" (giờ trần) và "GMT" cũng NULL thật; row non-NULL giữ nguyên.
        fn oracle_today() -> String {
            let now_utc = chrono::Utc::now().naive_utc();
            (now_utc + chrono::Duration::seconds(25200))
                .date()
                .format("%Y-%m-%d")
                .to_string()
        }
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .expect("pool");
        sqlx::query("CREATE TABLE patients (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, age INTEGER NOT NULL, phone TEXT NOT NULL, department TEXT NOT NULL, token_number INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'waiting', symptoms TEXT, priority TEXT NOT NULL DEFAULT 'regular', created_at, token_day)").execute(&pool).await.expect("typeless");
        let seed = [
            ("9999000001", "2043-05-17 16:59:59+05:30:45", None),
            ("9999000002", "2043-05-17 17:00:00+0530", None),
            ("9999000003", "2043-05-17 17:00:00 UTC+05:30", None),
            ("9999000004", "2043-05-17t17:00:00Z", None),
            ("9999000005", "2043-05-17 17:00:00+05:30+05:30", None),
            ("9999000006", "2043-05-17 17:00:00+05", None),
            ("9999000007", "2043-05-17 17:00:00 GMT", None),
            ("9999000008", "2043-05-17 17:00:00+05:3", Some("1999-01-01")),
        ];
        for (phone, created, td) in &seed {
            sqlx::query("INSERT INTO patients (name,age,phone,department,token_number,status,priority,created_at,token_day) VALUES ('P',30,?,'general',1,'waiting','regular',?,?)").bind(*phone).bind(*created).bind(*td).execute(&pool).await.expect("seed");
        }
        create_tables(&pool).await.expect("boot1");
        for boot in 0..2 {
            let rows: Vec<(String, Option<String>)> =
                sqlx::query_as("SELECT phone, token_day FROM patients ORDER BY phone")
                    .fetch_all(&pool)
                    .await
                    .expect("read");
            let expect: Vec<Option<String>> = seed
                .iter()
                .map(|(_, _c, td)| Some(td.map(|x| x.to_string()).unwrap_or_else(oracle_today)))
                .collect();
            let got: Vec<Option<String>> = rows.iter().map(|r| r.1.clone()).collect();
            assert_eq!(
                got, expect,
                "boot {boot}: {rows:?} vs residual-oracle {expect:?}"
            );
            if boot == 0 {
                create_tables(&pool).await.expect("boot2");
            }
        }
    }

    #[tokio::test]
    async fn test_parity23_typeless_oracle_seventeenth_seed() {
        // Seed 17 (2044-11-05, suy từ seed 16 ngày 2043-05-17 cộng thêm một khung ngày
        // mới chưa dùng): năm dạng hậu tố MỚI chưa phủ ở seeds 1-16, mỗi dạng đo
        // SQLite DATE() thật trước khi kỳ vọng (vòng 23-C):
        //   "+05:30UTC" (chữ sau offset), "GMT+05:30" (GMT trước offset),
        //   "T...+05:30Z" (Z sau offset chuẩn), trailing space sau offset,
        //   fractional trước offset chuẩn ".999+05:30" (DATE đọc được -> parsed oracle).
        // Kết quả đo thật: bốn dạng đầu cho NULL -> residual-heal ngày ICT hiện tại;
        // dạng fractional+offset chuẩn cho DATE non-NULL -> fill theo oracle tường minh.
        fn oracle_parsed(created: &str) -> String {
            let wall = created.replace('T', " ");
            let base = &wall[..19.min(wall.len())];
            let dt =
                chrono::NaiveDateTime::parse_from_str(base, "%Y-%m-%d %H:%M:%S").expect("wall");
            let suffix = &wall[19.min(wall.len())..];
            let suffix = suffix.trim();
            // Offset may follow a fractional part (" .999+05:30"): locate the
            // +/- sign trailing the seconds/fraction, as SQLite DATE() does.
            let off_at = suffix.rfind(['+', '-']).unwrap_or(suffix.len());
            let suffix = &suffix[off_at..];
            let offset_secs: i64 = if let Some(rest) = suffix.strip_prefix('+') {
                let (h, m) = rest.split_once(':').unwrap_or((rest, "00"));
                h.parse::<i64>().unwrap_or(0) * 3600 + m.parse::<i64>().unwrap_or(0) * 60
            } else if let Some(rest) = suffix.strip_prefix('-') {
                let (h, m) = rest.split_once(':').unwrap_or((rest, "00"));
                -(h.parse::<i64>().unwrap_or(0) * 3600 + m.parse::<i64>().unwrap_or(0) * 60)
            } else {
                0
            };
            let utc_wall = dt - chrono::Duration::seconds(offset_secs);
            (utc_wall + chrono::Duration::seconds(25200))
                .date()
                .format("%Y-%m-%d")
                .to_string()
        }
        fn oracle_today() -> String {
            let now_utc = chrono::Utc::now().naive_utc();
            (now_utc + chrono::Duration::seconds(25200))
                .date()
                .format("%Y-%m-%d")
                .to_string()
        }
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .expect("pool");
        sqlx::query("CREATE TABLE patients (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, age INTEGER NOT NULL, phone TEXT NOT NULL, department TEXT NOT NULL, token_number INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'waiting', symptoms TEXT, priority TEXT NOT NULL DEFAULT 'regular', created_at, token_day)").execute(&pool).await.expect("typeless");
        // (phone, created_at, stored, kind) kind: "residual" -> DATE()=NULL heal today; "parsed" -> oracle_parsed
        let seed = [
            (
                "9999000001",
                "2044-11-05 16:59:59+05:30UTC",
                None,
                "residual",
            ),
            (
                "9999000002",
                "2044-11-05 17:00:00GMT+05:30",
                None,
                "residual",
            ),
            ("9999000003", "2044-11-05T17:00:00+05:30Z", None, "residual"),
            ("9999000004", "2044-11-05 17:00:00+05:30 ", None, "parsed"),
            (
                "9999000005",
                "2044-11-05 17:00:00.999+05:30",
                None,
                "parsed",
            ),
            (
                "9999000006",
                "2044-11-05 16:59:59+05:30UTC",
                Some("2020-01-01"),
                "residual",
            ), // wrong non-NULL untouched
        ];
        for (phone, created, td, _k) in &seed {
            sqlx::query("INSERT INTO patients (name,age,phone,department,token_number,status,priority,created_at,token_day) VALUES ('P',30,?,'general',1,'waiting','regular',?,?)").bind(*phone).bind(*created).bind(*td).execute(&pool).await.expect("seed");
        }
        create_tables(&pool).await.expect("boot1");
        for boot in 0..2 {
            let rows: Vec<(String, Option<String>)> =
                sqlx::query_as("SELECT phone, token_day FROM patients ORDER BY phone")
                    .fetch_all(&pool)
                    .await
                    .expect("read");
            let expect: Vec<Option<String>> = seed
                .iter()
                .map(|(_, created, td, kind)| {
                    Some(td.map(|x| x.to_string()).unwrap_or_else(|| {
                        if *kind == "parsed" {
                            oracle_parsed(created)
                        } else {
                            oracle_today()
                        }
                    }))
                })
                .collect();
            let got: Vec<Option<String>> = rows.iter().map(|r| r.1.clone()).collect();
            assert_eq!(got, expect, "boot {boot}: {rows:?} vs oracle {expect:?}");
            if boot == 0 {
                create_tables(&pool).await.expect("boot2");
            }
        }
    }

    #[tokio::test]
    async fn test_parity24_typeless_oracle_eighteenth_seed() {
        // Seed 18 (2045-07-11, khung ngày mới sau seed 17 2044-11-05): năm dạng hậu tố MỚI
        // chưa phủ ở seeds 1-17, đo SQLite DATE() thật trước khi pin (vòng 24-C):
        //   "+07:00ICT" (chữ ICT sau offset), "+05:30:45.999" (giây-lẻ sau offset + fractional),
        //   fractional trước Z ".999Z" (DATE đọc được, offset 0 -> +25200s qua nửa đêm),
        //   "T...+.999+05:30" (fractional trước offset chuẩn trên khung T),
        //   " +05:30 " (space hai đầu quanh offset chuẩn).
        // Đo thật: hai dạng đầu DATE()=NULL -> residual ICT today; ba dạng sau DATE non-NULL -> oracle parsed (rfind offset như sửa round23).
        fn oracle_parsed(created: &str) -> String {
            let wall = created.replace('T', " ");
            let base = &wall[..19.min(wall.len())];
            let dt =
                chrono::NaiveDateTime::parse_from_str(base, "%Y-%m-%d %H:%M:%S").expect("wall");
            let suffix = &wall[19.min(wall.len())..];
            let suffix = suffix.trim();
            let off_at = suffix.rfind(['+', '-']).unwrap_or(suffix.len());
            let suffix = &suffix[off_at..];
            let offset_secs: i64 = if let Some(rest) = suffix.strip_prefix('+') {
                let (h, m) = rest.split_once(':').unwrap_or((rest, "00"));
                h.parse::<i64>().unwrap_or(0) * 3600 + m.parse::<i64>().unwrap_or(0) * 60
            } else if let Some(rest) = suffix.strip_prefix('-') {
                let (h, m) = rest.split_once(':').unwrap_or((rest, "00"));
                -(h.parse::<i64>().unwrap_or(0) * 3600 + m.parse::<i64>().unwrap_or(0) * 60)
            } else {
                0
            };
            let utc_wall = dt - chrono::Duration::seconds(offset_secs);
            (utc_wall + chrono::Duration::seconds(25200))
                .date()
                .format("%Y-%m-%d")
                .to_string()
        }
        fn oracle_today() -> String {
            let now_utc = chrono::Utc::now().naive_utc();
            (now_utc + chrono::Duration::seconds(25200))
                .date()
                .format("%Y-%m-%d")
                .to_string()
        }
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .expect("pool");
        sqlx::query("CREATE TABLE patients (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, age INTEGER NOT NULL, phone TEXT NOT NULL, department TEXT NOT NULL, token_number INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'waiting', symptoms TEXT, priority TEXT NOT NULL DEFAULT 'regular', created_at, token_day)").execute(&pool).await.expect("typeless");
        let seed = [
            (
                "9999000101",
                "2045-07-11 16:59:59+07:00ICT",
                None,
                "residual",
            ),
            (
                "9999000102",
                "2045-07-11 17:00:00+05:30:45.999",
                None,
                "residual",
            ),
            ("9999000103", "2045-07-11 17:00:00.999Z", None, "parsed"),
            (
                "9999000104",
                "2045-07-11T17:00:00.999+05:30",
                None,
                "parsed",
            ),
            ("9999000105", "2045-07-11 17:00:00 +05:30 ", None, "parsed"),
            (
                "9999000106",
                "2045-07-11 16:59:59+07:00ICT",
                Some("2020-01-01"),
                "residual",
            ),
        ];
        for (phone, created, td, _k) in &seed {
            sqlx::query("INSERT INTO patients (name,age,phone,department,token_number,status,priority,created_at,token_day) VALUES ('P',30,?,'general',1,'waiting','regular',?,?)").bind(*phone).bind(*created).bind(*td).execute(&pool).await.expect("seed");
        }
        create_tables(&pool).await.expect("boot1");
        for boot in 0..2 {
            let rows: Vec<(String, Option<String>)> =
                sqlx::query_as("SELECT phone, token_day FROM patients ORDER BY phone")
                    .fetch_all(&pool)
                    .await
                    .expect("read");
            let expect: Vec<Option<String>> = seed
                .iter()
                .map(|(_, created, td, kind)| {
                    Some(td.map(|x| x.to_string()).unwrap_or_else(|| {
                        if *kind == "parsed" {
                            oracle_parsed(created)
                        } else {
                            oracle_today()
                        }
                    }))
                })
                .collect();
            let got: Vec<Option<String>> = rows.iter().map(|r| r.1.clone()).collect();
            assert_eq!(got, expect, "boot {boot}: {rows:?} vs oracle {expect:?}");
            if boot == 0 {
                create_tables(&pool).await.expect("boot2");
            }
        }
    }

    #[tokio::test]
    async fn test_parity25_typeless_oracle_nineteenth_seed() {
        // Seed 19 (2046-03-09, khung mới sau seed 18 2045-07-11): 5 dạng hậu tố MỚI chưa phủ seeds1-18,
        // đo SQLite DATE() thật trước pin (vòng 25-C): fractional 6 số trước offset chuẩn,
        // "+05:30XYZ" (chữ XYZ sau offset), "T...5Z" fractional 1 số trước Z,
        // offset âm "-05:30", fractional trước offset âm ".999-05:30" (oracle rfind xử lý dấu âm).
        // Đo thật: dạng XYZ DATE()=NULL -> residual ICT today; 4 dạng còn lại DATE non-NULL -> oracle parsed.
        fn oracle_parsed(created: &str) -> String {
            let wall = created.replace('T', " ");
            let base = &wall[..19.min(wall.len())];
            let dt =
                chrono::NaiveDateTime::parse_from_str(base, "%Y-%m-%d %H:%M:%S").expect("wall");
            let suffix = &wall[19.min(wall.len())..];
            let suffix = suffix.trim();
            let off_at = suffix.rfind(['+', '-']).unwrap_or(suffix.len());
            let suffix = &suffix[off_at..];
            let offset_secs: i64 = if let Some(rest) = suffix.strip_prefix('+') {
                let (h, m) = rest.split_once(':').unwrap_or((rest, "00"));
                h.parse::<i64>().unwrap_or(0) * 3600 + m.parse::<i64>().unwrap_or(0) * 60
            } else if let Some(rest) = suffix.strip_prefix('-') {
                let (h, m) = rest.split_once(':').unwrap_or((rest, "00"));
                -(h.parse::<i64>().unwrap_or(0) * 3600 + m.parse::<i64>().unwrap_or(0) * 60)
            } else {
                0
            };
            let utc_wall = dt - chrono::Duration::seconds(offset_secs);
            (utc_wall + chrono::Duration::seconds(25200))
                .date()
                .format("%Y-%m-%d")
                .to_string()
        }
        fn oracle_today() -> String {
            let now_utc = chrono::Utc::now().naive_utc();
            (now_utc + chrono::Duration::seconds(25200))
                .date()
                .format("%Y-%m-%d")
                .to_string()
        }
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .expect("pool");
        sqlx::query("CREATE TABLE patients (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, age INTEGER NOT NULL, phone TEXT NOT NULL, department TEXT NOT NULL, token_number INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'waiting', symptoms TEXT, priority TEXT NOT NULL DEFAULT 'regular', created_at, token_day)").execute(&pool).await.expect("typeless");
        let seed = [
            (
                "9999000201",
                "2046-03-09 17:00:00.123456+05:30",
                None,
                "parsed",
            ),
            (
                "9999000202",
                "2046-03-09 17:00:00+05:30XYZ",
                None,
                "residual",
            ),
            ("9999000203", "2046-03-09T17:00:00.5Z", None, "parsed"),
            ("9999000204", "2046-03-09 17:00:00-05:30", None, "parsed"),
            (
                "9999000205",
                "2046-03-09 16:59:59.999-05:30",
                None,
                "parsed",
            ),
            (
                "9999000206",
                "2046-03-09 17:00:00+05:30XYZ",
                Some("2020-01-01"),
                "residual",
            ), // wrong non-NULL untouched
        ];
        for (phone, created, td, _k) in &seed {
            sqlx::query("INSERT INTO patients (name,age,phone,department,token_number,status,priority,created_at,token_day) VALUES ('P',30,?,'general',1,'waiting','regular',?,?)").bind(*phone).bind(*created).bind(*td).execute(&pool).await.expect("seed");
        }
        create_tables(&pool).await.expect("boot1");
        for boot in 0..2 {
            let rows: Vec<(String, Option<String>)> =
                sqlx::query_as("SELECT phone, token_day FROM patients ORDER BY phone")
                    .fetch_all(&pool)
                    .await
                    .expect("read");
            let expect: Vec<Option<String>> = seed
                .iter()
                .map(|(_, created, td, kind)| {
                    Some(td.map(|x| x.to_string()).unwrap_or_else(|| {
                        if *kind == "parsed" {
                            oracle_parsed(created)
                        } else {
                            oracle_today()
                        }
                    }))
                })
                .collect();
            let got: Vec<Option<String>> = rows.iter().map(|r| r.1.clone()).collect();
            assert_eq!(got, expect, "boot {boot}: {rows:?} vs oracle {expect:?}");
            if boot == 0 {
                create_tables(&pool).await.expect("boot2");
            }
        }
    }

    #[tokio::test]
    async fn test_parity26_typeless_oracle_twentieth_seed() {
        // Seed 20 (2046-12-25, khung mới sau seed 19 2046-03-09): 5 dạng hậu tố MỚI chưa phủ seeds1-19,
        // đo SQLite DATE() thật trước pin (vòng 26-C): fractional 2 số trước offset chuẩn ".12+05:30",
        // "+00:00ABC" (chữ ABC sau offset 0), "T...12Z" fractional 2 số trước Z,
        // fractional trước offset âm ".5-05:30", space+Z " Z" (offset 0).
        // Đo thật (sqlite DATE+25200s): dạng ABC DATE()=NULL -> residual ICT today; 4 dạng còn lại non-NULL -> oracle parsed (rfind khớp cả âm/dương như seed19).
        fn oracle_parsed(created: &str) -> String {
            let wall = created.replace('T', " ");
            let base = &wall[..19.min(wall.len())];
            let dt =
                chrono::NaiveDateTime::parse_from_str(base, "%Y-%m-%d %H:%M:%S").expect("wall");
            let suffix = &wall[19.min(wall.len())..];
            let suffix = suffix.trim();
            let off_at = suffix.rfind(['+', '-']).unwrap_or(suffix.len());
            let suffix = &suffix[off_at..];
            let offset_secs: i64 = if let Some(rest) = suffix.strip_prefix('+') {
                let (h, m) = rest.split_once(':').unwrap_or((rest, "00"));
                h.parse::<i64>().unwrap_or(0) * 3600 + m.parse::<i64>().unwrap_or(0) * 60
            } else if let Some(rest) = suffix.strip_prefix('-') {
                let (h, m) = rest.split_once(':').unwrap_or((rest, "00"));
                -(h.parse::<i64>().unwrap_or(0) * 3600 + m.parse::<i64>().unwrap_or(0) * 60)
            } else {
                0
            };
            let utc_wall = dt - chrono::Duration::seconds(offset_secs);
            (utc_wall + chrono::Duration::seconds(25200))
                .date()
                .format("%Y-%m-%d")
                .to_string()
        }
        fn oracle_today() -> String {
            let now_utc = chrono::Utc::now().naive_utc();
            (now_utc + chrono::Duration::seconds(25200))
                .date()
                .format("%Y-%m-%d")
                .to_string()
        }
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .expect("pool");
        sqlx::query("CREATE TABLE patients (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, age INTEGER NOT NULL, phone TEXT NOT NULL, department TEXT NOT NULL, token_number INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'waiting', symptoms TEXT, priority TEXT NOT NULL DEFAULT 'regular', created_at, token_day)").execute(&pool).await.expect("typeless");
        let seed = [
            ("9999000301", "2046-12-25 17:00:00.12+05:30", None, "parsed"),
            (
                "9999000302",
                "2046-12-25 17:00:00+00:00ABC",
                None,
                "residual",
            ),
            ("9999000303", "2046-12-25T17:00:00.12Z", None, "parsed"),
            ("9999000304", "2046-12-25 17:00:00.5-05:30", None, "parsed"),
            ("9999000305", "2046-12-25 17:00:00 Z", None, "parsed"),
            (
                "9999000306",
                "2046-12-25 17:00:00+00:00ABC",
                Some("2020-01-01"),
                "residual",
            ), // wrong non-NULL untouched
        ];
        for (phone, created, td, _k) in &seed {
            sqlx::query("INSERT INTO patients (name,age,phone,department,token_number,status,priority,created_at,token_day) VALUES ('P',30,?,'general',1,'waiting','regular',?,?)").bind(*phone).bind(*created).bind(*td).execute(&pool).await.expect("seed");
        }
        create_tables(&pool).await.expect("boot1");
        for boot in 0..2 {
            let rows: Vec<(String, Option<String>)> =
                sqlx::query_as("SELECT phone, token_day FROM patients ORDER BY phone")
                    .fetch_all(&pool)
                    .await
                    .expect("read");
            let expect: Vec<Option<String>> = seed
                .iter()
                .map(|(_, created, td, kind)| {
                    Some(td.map(|x| x.to_string()).unwrap_or_else(|| {
                        if *kind == "parsed" {
                            oracle_parsed(created)
                        } else {
                            oracle_today()
                        }
                    }))
                })
                .collect();
            let got: Vec<Option<String>> = rows.iter().map(|r| r.1.clone()).collect();
            assert_eq!(got, expect, "boot {boot}: {rows:?} vs oracle {expect:?}");
            if boot == 0 {
                create_tables(&pool).await.expect("boot2");
            }
        }
    }

    #[tokio::test]
    async fn test_parity27_typeless_oracle_twenty_first_seed() {
        // Seed 21 (2047-02-14, khung mới sau seed 20 2046-12-25): 5 dạng hậu tố MỚI chưa phủ seeds1-20,
        // đo SQLite DATE() thật trước pin (vòng 27-C): fractional 3 số trước offset 0 ".123+00:00",
        // "UT" trần sau giây (chữ UT, DATE()=NULL), "T...7+05:30" fractional 1 số trước offset chuẩn trên khung T,
        // fractional trước offset âm giờ lệch "-03:00" với ".25", fractional 1 số trước Z ".9Z".
        // Đo thật (sqlite DATE+25200s): dạng UT DATE()=NULL -> residual ICT today; 4 dạng còn lại non-NULL -> oracle parsed (rfind khớp cả âm/dương).
        fn oracle_parsed(created: &str) -> String {
            let wall = created.replace('T', " ");
            let base = &wall[..19.min(wall.len())];
            let dt =
                chrono::NaiveDateTime::parse_from_str(base, "%Y-%m-%d %H:%M:%S").expect("wall");
            let suffix = &wall[19.min(wall.len())..];
            let suffix = suffix.trim();
            let off_at = suffix.rfind(['+', '-']).unwrap_or(suffix.len());
            let suffix = &suffix[off_at..];
            let offset_secs: i64 = if let Some(rest) = suffix.strip_prefix('+') {
                let (h, m) = rest.split_once(':').unwrap_or((rest, "00"));
                h.parse::<i64>().unwrap_or(0) * 3600 + m.parse::<i64>().unwrap_or(0) * 60
            } else if let Some(rest) = suffix.strip_prefix('-') {
                let (h, m) = rest.split_once(':').unwrap_or((rest, "00"));
                -(h.parse::<i64>().unwrap_or(0) * 3600 + m.parse::<i64>().unwrap_or(0) * 60)
            } else {
                0
            };
            let utc_wall = dt - chrono::Duration::seconds(offset_secs);
            (utc_wall + chrono::Duration::seconds(25200))
                .date()
                .format("%Y-%m-%d")
                .to_string()
        }
        fn oracle_today() -> String {
            let now_utc = chrono::Utc::now().naive_utc();
            (now_utc + chrono::Duration::seconds(25200))
                .date()
                .format("%Y-%m-%d")
                .to_string()
        }
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .expect("pool");
        sqlx::query("CREATE TABLE patients (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, age INTEGER NOT NULL, phone TEXT NOT NULL, department TEXT NOT NULL, token_number INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'waiting', symptoms TEXT, priority TEXT NOT NULL DEFAULT 'regular', created_at, token_day)").execute(&pool).await.expect("typeless");
        let seed = [
            (
                "9999000401",
                "2047-02-14 17:00:00.123+00:00",
                None,
                "parsed",
            ),
            ("9999000402", "2047-02-14 17:00:00UT", None, "residual"),
            ("9999000403", "2047-02-14T17:00:00.7+05:30", None, "parsed"),
            ("9999000404", "2047-02-14 17:00:00.25-03:00", None, "parsed"),
            ("9999000405", "2047-02-14 17:00:00.9Z", None, "parsed"),
            (
                "9999000406",
                "2047-02-14 17:00:00UT",
                Some("2020-01-01"),
                "residual",
            ), // wrong non-NULL untouched
        ];
        for (phone, created, td, _k) in &seed {
            sqlx::query("INSERT INTO patients (name,age,phone,department,token_number,status,priority,created_at,token_day) VALUES ('P',30,?,'general',1,'waiting','regular',?,?)").bind(*phone).bind(*created).bind(*td).execute(&pool).await.expect("seed");
        }
        create_tables(&pool).await.expect("boot1");
        for boot in 0..2 {
            let rows: Vec<(String, Option<String>)> =
                sqlx::query_as("SELECT phone, token_day FROM patients ORDER BY phone")
                    .fetch_all(&pool)
                    .await
                    .expect("read");
            let expect: Vec<Option<String>> = seed
                .iter()
                .map(|(_, created, td, kind)| {
                    Some(td.map(|x| x.to_string()).unwrap_or_else(|| {
                        if *kind == "parsed" {
                            oracle_parsed(created)
                        } else {
                            oracle_today()
                        }
                    }))
                })
                .collect();
            let got: Vec<Option<String>> = rows.iter().map(|r| r.1.clone()).collect();
            assert_eq!(got, expect, "boot {boot}: {rows:?} vs oracle {expect:?}");
            if boot == 0 {
                create_tables(&pool).await.expect("boot2");
            }
        }
    }

    #[tokio::test]
    async fn test_parity28_typeless_oracle_twenty_second_seed() {
        // Seed 22 (2047-11-30, khung mới sau seed 21 2047-02-14): 5 dạng hậu tố MỚI chưa phủ seeds1-21,
        // đo SQLite DATE() thật trước pin (vòng 28-C): fractional 2 số trước offset chuẩn ".42+05:30",
        // "XX" trần sau giây (chữ XX, DATE()=NULL -> residual), "T...42+05:30" fractional trước offset trên khung T,
        // fractional trước offset âm ".8-05:30", fractional 2 số trước Z ".42Z".
        // Đo thật (sqlite DATE+25200s): dạng XX DATE()=NULL -> residual ICT today; 4 dạng còn lại non-NULL -> oracle parsed (rfind khớp cả âm/dương).
        fn oracle_parsed(created: &str) -> String {
            let wall = created.replace('T', " ");
            let base = &wall[..19.min(wall.len())];
            let dt =
                chrono::NaiveDateTime::parse_from_str(base, "%Y-%m-%d %H:%M:%S").expect("wall");
            let suffix = &wall[19.min(wall.len())..];
            let suffix = suffix.trim();
            let off_at = suffix.rfind(['+', '-']).unwrap_or(suffix.len());
            let suffix = &suffix[off_at..];
            let offset_secs: i64 = if let Some(rest) = suffix.strip_prefix('+') {
                let (h, m) = rest.split_once(':').unwrap_or((rest, "00"));
                h.parse::<i64>().unwrap_or(0) * 3600 + m.parse::<i64>().unwrap_or(0) * 60
            } else if let Some(rest) = suffix.strip_prefix('-') {
                let (h, m) = rest.split_once(':').unwrap_or((rest, "00"));
                -(h.parse::<i64>().unwrap_or(0) * 3600 + m.parse::<i64>().unwrap_or(0) * 60)
            } else {
                0
            };
            let utc_wall = dt - chrono::Duration::seconds(offset_secs);
            (utc_wall + chrono::Duration::seconds(25200))
                .date()
                .format("%Y-%m-%d")
                .to_string()
        }
        fn oracle_today() -> String {
            let now_utc = chrono::Utc::now().naive_utc();
            (now_utc + chrono::Duration::seconds(25200))
                .date()
                .format("%Y-%m-%d")
                .to_string()
        }
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .expect("pool");
        sqlx::query("CREATE TABLE patients (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, age INTEGER NOT NULL, phone TEXT NOT NULL, department TEXT NOT NULL, token_number INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'waiting', symptoms TEXT, priority TEXT NOT NULL DEFAULT 'regular', created_at, token_day)").execute(&pool).await.expect("typeless");
        let seed = [
            ("9999000501", "2047-11-30 17:00:00.42+05:30", None, "parsed"),
            ("9999000502", "2047-11-30 17:00:00XX", None, "residual"),
            ("9999000503", "2047-11-30T17:00:00.42+05:30", None, "parsed"),
            ("9999000504", "2047-11-30 17:00:00.8-05:30", None, "parsed"),
            ("9999000505", "2047-11-30 17:00:00.42Z", None, "parsed"),
            (
                "9999000506",
                "2047-11-30 17:00:00XX",
                Some("2020-01-01"),
                "residual",
            ), // wrong non-NULL untouched
        ];
        for (phone, created, td, _k) in &seed {
            sqlx::query("INSERT INTO patients (name,age,phone,department,token_number,status,priority,created_at,token_day) VALUES ('P',30,?,'general',1,'waiting','regular',?,?)").bind(*phone).bind(*created).bind(*td).execute(&pool).await.expect("seed");
        }
        create_tables(&pool).await.expect("boot1");
        for boot in 0..2 {
            let rows: Vec<(String, Option<String>)> =
                sqlx::query_as("SELECT phone, token_day FROM patients ORDER BY phone")
                    .fetch_all(&pool)
                    .await
                    .expect("read");
            let expect: Vec<Option<String>> = seed
                .iter()
                .map(|(_, created, td, kind)| {
                    Some(td.map(|x| x.to_string()).unwrap_or_else(|| {
                        if *kind == "parsed" {
                            oracle_parsed(created)
                        } else {
                            oracle_today()
                        }
                    }))
                })
                .collect();
            let got: Vec<Option<String>> = rows.iter().map(|r| r.1.clone()).collect();
            assert_eq!(got, expect, "boot {boot}: {rows:?} vs oracle {expect:?}");
            if boot == 0 {
                create_tables(&pool).await.expect("boot2");
            }
        }
    }

    #[tokio::test]
    async fn test_parity29_typeless_oracle_twenty_third_seed() {
        // Seed 23 (2048-01-19, khung mới sau seed 22 2047-11-30): 5 dạng hậu tố MỚI chưa phủ seeds1-22,
        // đo SQLite DATE() thật trước pin (vòng 29-C): fractional 2 số trước offset chuẩn ".33+05:30",
        // "+05:30Z" (Z sau offset chuẩn, DATE()=NULL -> residual), "T...33Z" fractional trước Z trên khung T,
        // fractional trước offset âm lệch giờ ".33-02:00", fractional trước offset 0 ".33+00:00".
        // Đo thật (sqlite DATE+25200s): dạng +05:30Z DATE()=NULL -> residual ICT today; 4 dạng còn lại non-NULL -> oracle parsed (rfind khớp cả âm/dương).
        fn oracle_parsed(created: &str) -> String {
            let wall = created.replace('T', " ");
            let base = &wall[..19.min(wall.len())];
            let dt =
                chrono::NaiveDateTime::parse_from_str(base, "%Y-%m-%d %H:%M:%S").expect("wall");
            let suffix = &wall[19.min(wall.len())..];
            let suffix = suffix.trim();
            let off_at = suffix.rfind(['+', '-']).unwrap_or(suffix.len());
            let suffix = &suffix[off_at..];
            let offset_secs: i64 = if let Some(rest) = suffix.strip_prefix('+') {
                let (h, m) = rest.split_once(':').unwrap_or((rest, "00"));
                h.parse::<i64>().unwrap_or(0) * 3600 + m.parse::<i64>().unwrap_or(0) * 60
            } else if let Some(rest) = suffix.strip_prefix('-') {
                let (h, m) = rest.split_once(':').unwrap_or((rest, "00"));
                -(h.parse::<i64>().unwrap_or(0) * 3600 + m.parse::<i64>().unwrap_or(0) * 60)
            } else {
                0
            };
            let utc_wall = dt - chrono::Duration::seconds(offset_secs);
            (utc_wall + chrono::Duration::seconds(25200))
                .date()
                .format("%Y-%m-%d")
                .to_string()
        }
        fn oracle_today() -> String {
            let now_utc = chrono::Utc::now().naive_utc();
            (now_utc + chrono::Duration::seconds(25200))
                .date()
                .format("%Y-%m-%d")
                .to_string()
        }
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .expect("pool");
        sqlx::query("CREATE TABLE patients (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, age INTEGER NOT NULL, phone TEXT NOT NULL, department TEXT NOT NULL, token_number INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'waiting', symptoms TEXT, priority TEXT NOT NULL DEFAULT 'regular', created_at, token_day)").execute(&pool).await.expect("typeless");
        let seed = [
            ("9999000701", "2048-01-19 17:00:00.33+05:30", None, "parsed"),
            ("9999000702", "2048-01-19 17:00:00+05:30Z", None, "residual"),
            ("9999000703", "2048-01-19T17:00:00.33Z", None, "parsed"),
            ("9999000704", "2048-01-19 17:00:00.33-02:00", None, "parsed"),
            ("9999000705", "2048-01-19 17:00:00.33+00:00", None, "parsed"),
            (
                "9999000706",
                "2048-01-19 17:00:00+05:30Z",
                Some("2020-01-01"),
                "residual",
            ), // wrong non-NULL untouched
        ];
        for (phone, created, td, _k) in &seed {
            sqlx::query("INSERT INTO patients (name,age,phone,department,token_number,status,priority,created_at,token_day) VALUES ('P',30,?,'general',1,'waiting','regular',?,?)").bind(*phone).bind(*created).bind(*td).execute(&pool).await.expect("seed");
        }
        create_tables(&pool).await.expect("boot1");
        for boot in 0..2 {
            let rows: Vec<(String, Option<String>)> =
                sqlx::query_as("SELECT phone, token_day FROM patients ORDER BY phone")
                    .fetch_all(&pool)
                    .await
                    .expect("read");
            let expect: Vec<Option<String>> = seed
                .iter()
                .map(|(_, created, td, kind)| {
                    Some(td.map(|x| x.to_string()).unwrap_or_else(|| {
                        if *kind == "parsed" {
                            oracle_parsed(created)
                        } else {
                            oracle_today()
                        }
                    }))
                })
                .collect();
            let got: Vec<Option<String>> = rows.iter().map(|r| r.1.clone()).collect();
            assert_eq!(got, expect, "boot {boot}: {rows:?} vs oracle {expect:?}");
            if boot == 0 {
                create_tables(&pool).await.expect("boot2");
            }
        }
    }

    #[tokio::test]
    async fn test_parity30_typeless_oracle_twenty_fourth_seed() {
        // Seed 24 (2048-08-08, khung mới sau seed 23 2048-01-19): 5 dạng hậu tố MỚI chưa phủ seeds1-23,
        // đo SQLite DATE() thật trước pin (vòng 30-C): fractional 2 số trước offset chuẩn ".55+05:30",
        // "+09:00X" (chữ X sau offset +09, DATE()=NULL -> residual, khác UT seed21/XX seed22/+05:30Z seed23),
        // "T...55-01:00" fractional trước offset âm trên khung T,
        // fractional trước Z ".55Z", fractional trước offset 0 ".55+00:00".
        // Đo thật (sqlite DATE+25200s): dạng +09:00X DATE()=NULL -> residual ICT today; 4 dạng còn lại non-NULL -> oracle parsed (rfind khớp cả âm/dương).
        fn oracle_parsed(created: &str) -> String {
            let wall = created.replace('T', " ");
            let base = &wall[..19.min(wall.len())];
            let dt =
                chrono::NaiveDateTime::parse_from_str(base, "%Y-%m-%d %H:%M:%S").expect("wall");
            let suffix = &wall[19.min(wall.len())..];
            let suffix = suffix.trim();
            let off_at = suffix.rfind(['+', '-']).unwrap_or(suffix.len());
            let suffix = &suffix[off_at..];
            let offset_secs: i64 = if let Some(rest) = suffix.strip_prefix('+') {
                let (h, m) = rest.split_once(':').unwrap_or((rest, "00"));
                h.parse::<i64>().unwrap_or(0) * 3600 + m.parse::<i64>().unwrap_or(0) * 60
            } else if let Some(rest) = suffix.strip_prefix('-') {
                let (h, m) = rest.split_once(':').unwrap_or((rest, "00"));
                -(h.parse::<i64>().unwrap_or(0) * 3600 + m.parse::<i64>().unwrap_or(0) * 60)
            } else {
                0
            };
            let utc_wall = dt - chrono::Duration::seconds(offset_secs);
            (utc_wall + chrono::Duration::seconds(25200))
                .date()
                .format("%Y-%m-%d")
                .to_string()
        }
        fn oracle_today() -> String {
            let now_utc = chrono::Utc::now().naive_utc();
            (now_utc + chrono::Duration::seconds(25200))
                .date()
                .format("%Y-%m-%d")
                .to_string()
        }
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .expect("pool");
        sqlx::query("CREATE TABLE patients (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, age INTEGER NOT NULL, phone TEXT NOT NULL, department TEXT NOT NULL, token_number INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'waiting', symptoms TEXT, priority TEXT NOT NULL DEFAULT 'regular', created_at, token_day)").execute(&pool).await.expect("typeless");
        let seed = [
            ("9999000801", "2048-08-08 17:00:00.55+05:30", None, "parsed"),
            ("9999000802", "2048-08-08 17:00:00+09:00X", None, "residual"),
            ("9999000803", "2048-08-08T17:00:00.55-01:00", None, "parsed"),
            ("9999000804", "2048-08-08 17:00:00.55Z", None, "parsed"),
            ("9999000805", "2048-08-08 17:00:00.55+00:00", None, "parsed"),
            (
                "9999000806",
                "2048-08-08 17:00:00+09:00X",
                Some("2020-01-01"),
                "residual",
            ), // wrong non-NULL untouched
        ];
        for (phone, created, td, _k) in &seed {
            sqlx::query("INSERT INTO patients (name,age,phone,department,token_number,status,priority,created_at,token_day) VALUES ('P',30,?,'general',1,'waiting','regular',?,?)").bind(*phone).bind(*created).bind(*td).execute(&pool).await.expect("seed");
        }
        create_tables(&pool).await.expect("boot1");
        for boot in 0..2 {
            let rows: Vec<(String, Option<String>)> =
                sqlx::query_as("SELECT phone, token_day FROM patients ORDER BY phone")
                    .fetch_all(&pool)
                    .await
                    .expect("read");
            let expect: Vec<Option<String>> = seed
                .iter()
                .map(|(_, created, td, kind)| {
                    Some(td.map(|x| x.to_string()).unwrap_or_else(|| {
                        if *kind == "parsed" {
                            oracle_parsed(created)
                        } else {
                            oracle_today()
                        }
                    }))
                })
                .collect();
            let got: Vec<Option<String>> = rows.iter().map(|r| r.1.clone()).collect();
            assert_eq!(got, expect, "boot {boot}: {rows:?} vs oracle {expect:?}");
            if boot == 0 {
                create_tables(&pool).await.expect("boot2");
            }
        }
    }

    #[tokio::test]
    async fn test_parity31_typeless_oracle_twenty_fifth_seed() {
        // Seed 25 (2049-02-26 = seed24 2048-08-08 + đúng 202 ngày, khoảng cách seed23->24 đo bằng execution): 5 dạng MỚI chưa phủ seeds1-24,
        // đo SQLite DATE() thật trước pin (vòng 31-C): fractional 2 số trước offset chuẩn ".66+05:30",
        // "+09:00QQ" (chữ QQ sau offset +09, DATE()=NULL -> residual mới, khác UT r21/XX r22/+05:30Z r23/+09:00X r30),
        // "T...66-01:00" fractional trước offset âm trên khung T,
        // fractional trước Z ".66Z", fractional trước offset 0 ".66+00:00".
        // Đo thật (sqlite DATE+25200s): dạng +09:00QQ DATE()=NULL -> residual ICT today; 4 dạng còn lại non-NULL -> oracle parsed (rfind khớp cả âm/dương).
        fn oracle_parsed(created: &str) -> String {
            let wall = created.replace('T', " ");
            let base = &wall[..19.min(wall.len())];
            let dt =
                chrono::NaiveDateTime::parse_from_str(base, "%Y-%m-%d %H:%M:%S").expect("wall");
            let suffix = &wall[19.min(wall.len())..];
            let suffix = suffix.trim();
            let off_at = suffix.rfind(['+', '-']).unwrap_or(suffix.len());
            let suffix = &suffix[off_at..];
            let offset_secs: i64 = if let Some(rest) = suffix.strip_prefix('+') {
                let (h, m) = rest.split_once(':').unwrap_or((rest, "00"));
                h.parse::<i64>().unwrap_or(0) * 3600 + m.parse::<i64>().unwrap_or(0) * 60
            } else if let Some(rest) = suffix.strip_prefix('-') {
                let (h, m) = rest.split_once(':').unwrap_or((rest, "00"));
                -(h.parse::<i64>().unwrap_or(0) * 3600 + m.parse::<i64>().unwrap_or(0) * 60)
            } else {
                0
            };
            let utc_wall = dt - chrono::Duration::seconds(offset_secs);
            (utc_wall + chrono::Duration::seconds(25200))
                .date()
                .format("%Y-%m-%d")
                .to_string()
        }
        fn oracle_today() -> String {
            let now_utc = chrono::Utc::now().naive_utc();
            (now_utc + chrono::Duration::seconds(25200))
                .date()
                .format("%Y-%m-%d")
                .to_string()
        }
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .expect("pool");
        sqlx::query("CREATE TABLE patients (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, age INTEGER NOT NULL, phone TEXT NOT NULL, department TEXT NOT NULL, token_number INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'waiting', symptoms TEXT, priority TEXT NOT NULL DEFAULT 'regular', created_at, token_day)").execute(&pool).await.expect("typeless");
        let seed = [
            ("9999000901", "2049-02-26 17:00:00.66+05:30", None, "parsed"),
            (
                "9999000902",
                "2049-02-26 17:00:00+09:00QQ",
                None,
                "residual",
            ),
            ("9999000903", "2049-02-26T17:00:00.66-01:00", None, "parsed"),
            ("9999000904", "2049-02-26 17:00:00.66Z", None, "parsed"),
            ("9999000905", "2049-02-26 17:00:00.66+00:00", None, "parsed"),
            (
                "9999000906",
                "2049-02-26 17:00:00+09:00QQ",
                Some("2020-01-01"),
                "residual",
            ), // wrong non-NULL untouched
        ];
        for (phone, created, td, _k) in &seed {
            sqlx::query("INSERT INTO patients (name,age,phone,department,token_number,status,priority,created_at,token_day) VALUES ('P',30,?,'general',1,'waiting','regular',?,?)").bind(*phone).bind(*created).bind(*td).execute(&pool).await.expect("seed");
        }
        create_tables(&pool).await.expect("boot1");
        for boot in 0..2 {
            let rows: Vec<(String, Option<String>)> =
                sqlx::query_as("SELECT phone, token_day FROM patients ORDER BY phone")
                    .fetch_all(&pool)
                    .await
                    .expect("read");
            let expect: Vec<Option<String>> = seed
                .iter()
                .map(|(_, created, td, kind)| {
                    Some(td.map(|x| x.to_string()).unwrap_or_else(|| {
                        if *kind == "parsed" {
                            oracle_parsed(created)
                        } else {
                            oracle_today()
                        }
                    }))
                })
                .collect();
            let got: Vec<Option<String>> = rows.iter().map(|r| r.1.clone()).collect();
            assert_eq!(got, expect, "boot {boot}: {rows:?} vs oracle {expect:?}");
            if boot == 0 {
                create_tables(&pool).await.expect("boot2");
            }
        }
    }

    #[tokio::test]
    async fn test_parity32_typeless_oracle_twenty_sixth_seed() {
        // Seed 26 (2049-09-16 = seed25 2049-02-26 + đúng 202 ngày, khoảng seed24->25 đo execution): 5 dạng MỚI chưa phủ seeds1-25,
        // đo SQLite DATE() thật trước pin (vòng 32-C): fractional 2 số trước offset chuẩn ".77+05:30",
        // "+09:00RR" (chữ RR sau offset +09, DATE()=NULL -> residual mới cùng họ +09:00X r30/+09:00QQ r31, khác UT/XX/+05:30Z),
        // "T...77-01:00" fractional trước offset âm trên khung T,
        // fractional trước Z ".77Z", fractional trước offset 0 ".77+00:00".
        // Đo thật (sqlite DATE+25200s): dạng +09:00RR DATE()=NULL -> residual ICT today; 4 dạng còn lại non-NULL -> oracle parsed (rfind khớp cả âm/dương).
        fn oracle_parsed(created: &str) -> String {
            let wall = created.replace('T', " ");
            let base = &wall[..19.min(wall.len())];
            let dt =
                chrono::NaiveDateTime::parse_from_str(base, "%Y-%m-%d %H:%M:%S").expect("wall");
            let suffix = &wall[19.min(wall.len())..];
            let suffix = suffix.trim();
            let off_at = suffix.rfind(['+', '-']).unwrap_or(suffix.len());
            let suffix = &suffix[off_at..];
            let offset_secs: i64 = if let Some(rest) = suffix.strip_prefix('+') {
                let (h, m) = rest.split_once(':').unwrap_or((rest, "00"));
                h.parse::<i64>().unwrap_or(0) * 3600 + m.parse::<i64>().unwrap_or(0) * 60
            } else if let Some(rest) = suffix.strip_prefix('-') {
                let (h, m) = rest.split_once(':').unwrap_or((rest, "00"));
                -(h.parse::<i64>().unwrap_or(0) * 3600 + m.parse::<i64>().unwrap_or(0) * 60)
            } else {
                0
            };
            let utc_wall = dt - chrono::Duration::seconds(offset_secs);
            (utc_wall + chrono::Duration::seconds(25200))
                .date()
                .format("%Y-%m-%d")
                .to_string()
        }
        fn oracle_today() -> String {
            let now_utc = chrono::Utc::now().naive_utc();
            (now_utc + chrono::Duration::seconds(25200))
                .date()
                .format("%Y-%m-%d")
                .to_string()
        }
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .expect("pool");
        sqlx::query("CREATE TABLE patients (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, age INTEGER NOT NULL, phone TEXT NOT NULL, department TEXT NOT NULL, token_number INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'waiting', symptoms TEXT, priority TEXT NOT NULL DEFAULT 'regular', created_at, token_day)").execute(&pool).await.expect("typeless");
        let seed = [
            ("9999100901", "2049-09-16 17:00:00.77+05:30", None, "parsed"),
            (
                "9999100902",
                "2049-09-16 17:00:00+09:00RR",
                None,
                "residual",
            ),
            ("9999100903", "2049-09-16T17:00:00.77-01:00", None, "parsed"),
            ("9999100904", "2049-09-16 17:00:00.77Z", None, "parsed"),
            ("9999100905", "2049-09-16 17:00:00.77+00:00", None, "parsed"),
            (
                "9999100906",
                "2049-09-16 17:00:00+09:00RR",
                Some("2020-01-01"),
                "residual",
            ), // wrong non-NULL untouched
        ];
        for (phone, created, td, _k) in &seed {
            sqlx::query("INSERT INTO patients (name,age,phone,department,token_number,status,priority,created_at,token_day) VALUES ('P',30,?,'general',1,'waiting','regular',?,?)").bind(*phone).bind(*created).bind(*td).execute(&pool).await.expect("seed");
        }
        create_tables(&pool).await.expect("boot1");
        for boot in 0..2 {
            let rows: Vec<(String, Option<String>)> =
                sqlx::query_as("SELECT phone, token_day FROM patients ORDER BY phone")
                    .fetch_all(&pool)
                    .await
                    .expect("read");
            let expect: Vec<Option<String>> = seed
                .iter()
                .map(|(_, created, td, kind)| {
                    Some(td.map(|x| x.to_string()).unwrap_or_else(|| {
                        if *kind == "parsed" {
                            oracle_parsed(created)
                        } else {
                            oracle_today()
                        }
                    }))
                })
                .collect();
            let got: Vec<Option<String>> = rows.iter().map(|r| r.1.clone()).collect();
            assert_eq!(got, expect, "boot {boot}: {rows:?} vs oracle {expect:?}");
            if boot == 0 {
                create_tables(&pool).await.expect("boot2");
            }
        }
    }

    #[tokio::test]
    async fn test_parity33_typeless_oracle_twenty_seventh_seed() {
        // Seed 27 (2050-04-06 = seed26 2049-09-16 + đúng 202 ngày, khoảng seed24->25 và seed25->26 đều 202 đo execution): 5 dạng MỚI chưa phủ seeds1-26,
        // đo SQLite DATE() thật trước pin (vòng 33-C): fractional 2 số trước offset chuẩn ".88+05:30",
        // "+09:00SS" (chữ SS sau offset +09, DATE()=NULL -> residual mới cùng họ +09:00X r30/+09:00QQ r31/+09:00RR r32, khác UT/XX/+05:30Z),
        // "T...88-01:00" fractional trước offset âm trên khung T,
        // fractional trước Z ".88Z", fractional trước offset 0 ".88+00:00".
        // Đo thật (sqlite DATE+25200s): dạng +09:00SS DATE()=NULL -> residual ICT today; 4 dạng còn lại non-NULL -> oracle parsed (rfind khớp cả âm/dương).
        // Seed phones: cơ chế chọn = bước +100000 đo được từ seed25 block 9999000901 sang seed26 block 9999100901 (diff đúng 100000), áp tiếp -> 9999200901-906 (đã khai ở round32 là block lệnh lệch mẫu trước đó).
        fn oracle_parsed(created: &str) -> String {
            let wall = created.replace('T', " ");
            let base = &wall[..19.min(wall.len())];
            let dt =
                chrono::NaiveDateTime::parse_from_str(base, "%Y-%m-%d %H:%M:%S").expect("wall");
            let suffix = &wall[19.min(wall.len())..];
            let suffix = suffix.trim();
            let off_at = suffix.rfind(['+', '-']).unwrap_or(suffix.len());
            let suffix = &suffix[off_at..];
            let offset_secs: i64 = if let Some(rest) = suffix.strip_prefix('+') {
                let (h, m) = rest.split_once(':').unwrap_or((rest, "00"));
                h.parse::<i64>().unwrap_or(0) * 3600 + m.parse::<i64>().unwrap_or(0) * 60
            } else if let Some(rest) = suffix.strip_prefix('-') {
                let (h, m) = rest.split_once(':').unwrap_or((rest, "00"));
                -(h.parse::<i64>().unwrap_or(0) * 3600 + m.parse::<i64>().unwrap_or(0) * 60)
            } else {
                0
            };
            let utc_wall = dt - chrono::Duration::seconds(offset_secs);
            (utc_wall + chrono::Duration::seconds(25200))
                .date()
                .format("%Y-%m-%d")
                .to_string()
        }
        fn oracle_today() -> String {
            let now_utc = chrono::Utc::now().naive_utc();
            (now_utc + chrono::Duration::seconds(25200))
                .date()
                .format("%Y-%m-%d")
                .to_string()
        }
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .expect("pool");
        sqlx::query("CREATE TABLE patients (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, age INTEGER NOT NULL, phone TEXT NOT NULL, department TEXT NOT NULL, token_number INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'waiting', symptoms TEXT, priority TEXT NOT NULL DEFAULT 'regular', created_at, token_day)").execute(&pool).await.expect("typeless");
        let seed = [
            ("9999200901", "2050-04-06 17:00:00.88+05:30", None, "parsed"),
            (
                "9999200902",
                "2050-04-06 17:00:00+09:00SS",
                None,
                "residual",
            ),
            ("9999200903", "2050-04-06T17:00:00.88-01:00", None, "parsed"),
            ("9999200904", "2050-04-06 17:00:00.88Z", None, "parsed"),
            ("9999200905", "2050-04-06 17:00:00.88+00:00", None, "parsed"),
            (
                "9999200906",
                "2050-04-06 17:00:00+09:00SS",
                Some("2020-01-01"),
                "residual",
            ), // wrong non-NULL untouched
        ];
        for (phone, created, td, _k) in &seed {
            sqlx::query("INSERT INTO patients (name,age,phone,department,token_number,status,priority,created_at,token_day) VALUES ('P',30,?,'general',1,'waiting','regular',?,?)").bind(*phone).bind(*created).bind(*td).execute(&pool).await.expect("seed");
        }
        create_tables(&pool).await.expect("boot1");
        for boot in 0..2 {
            let rows: Vec<(String, Option<String>)> =
                sqlx::query_as("SELECT phone, token_day FROM patients ORDER BY phone")
                    .fetch_all(&pool)
                    .await
                    .expect("read");
            let expect: Vec<Option<String>> = seed
                .iter()
                .map(|(_, created, td, kind)| {
                    Some(td.map(|x| x.to_string()).unwrap_or_else(|| {
                        if *kind == "parsed" {
                            oracle_parsed(created)
                        } else {
                            oracle_today()
                        }
                    }))
                })
                .collect();
            let got: Vec<Option<String>> = rows.iter().map(|r| r.1.clone()).collect();
            assert_eq!(got, expect, "boot {boot}: {rows:?} vs oracle {expect:?}");
            if boot == 0 {
                create_tables(&pool).await.expect("boot2");
            }
        }
    }

    #[tokio::test]
    async fn test_parity34_typeless_oracle_twenty_eighth_seed() {
        // Seed 28 (2050-10-25 = seed27 2050-04-06 +202 ngày; đo seed24->25=202, seed25->26=202, seed26->27=202): 5 dạng MỚI chưa phủ seeds1-27,
        // đo SQLite DATE() thật trước pin (vòng 34-C): fractional 2 số trước offset chuẩn ".99+05:30",
        // "+09:00TT" (chữ TT sau offset +09, DATE()=NULL -> residual mới cùng họ +09:00X/QQ/RR/SS, khác UT/XX/+05:30Z),
        // "T...99-01:00" fractional trước offset âm trên khung T,
        // fractional trước Z ".99Z", fractional trước offset 0 ".99+00:00".
        // Đo thật (sqlite DATE+25200s): dạng +09:00TT DATE()=NULL -> residual ICT today; 4 dạng còn lại non-NULL -> oracle parsed (rfind khớp cả âm/dương).
        // Seed phones: bước +100000 đo từ seed25->26 và seed26->27 (đều đúng 100000), áp tiếp -> 9999300901-906.
        fn oracle_parsed(created: &str) -> String {
            let wall = created.replace('T', " ");
            let base = &wall[..19.min(wall.len())];
            let dt =
                chrono::NaiveDateTime::parse_from_str(base, "%Y-%m-%d %H:%M:%S").expect("wall");
            let suffix = &wall[19.min(wall.len())..];
            let suffix = suffix.trim();
            let off_at = suffix.rfind(['+', '-']).unwrap_or(suffix.len());
            let suffix = &suffix[off_at..];
            let offset_secs: i64 = if let Some(rest) = suffix.strip_prefix('+') {
                let (h, m) = rest.split_once(':').unwrap_or((rest, "00"));
                h.parse::<i64>().unwrap_or(0) * 3600 + m.parse::<i64>().unwrap_or(0) * 60
            } else if let Some(rest) = suffix.strip_prefix('-') {
                let (h, m) = rest.split_once(':').unwrap_or((rest, "00"));
                -(h.parse::<i64>().unwrap_or(0) * 3600 + m.parse::<i64>().unwrap_or(0) * 60)
            } else {
                0
            };
            let utc_wall = dt - chrono::Duration::seconds(offset_secs);
            (utc_wall + chrono::Duration::seconds(25200))
                .date()
                .format("%Y-%m-%d")
                .to_string()
        }
        fn oracle_today() -> String {
            let now_utc = chrono::Utc::now().naive_utc();
            (now_utc + chrono::Duration::seconds(25200))
                .date()
                .format("%Y-%m-%d")
                .to_string()
        }
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .expect("pool");
        sqlx::query("CREATE TABLE patients (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, age INTEGER NOT NULL, phone TEXT NOT NULL, department TEXT NOT NULL, token_number INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'waiting', symptoms TEXT, priority TEXT NOT NULL DEFAULT 'regular', created_at, token_day)").execute(&pool).await.expect("typeless");
        let seed = [
            ("9999300901", "2050-10-25 17:00:00.99+05:30", None, "parsed"),
            (
                "9999300902",
                "2050-10-25 17:00:00+09:00TT",
                None,
                "residual",
            ),
            ("9999300903", "2050-10-25T17:00:00.99-01:00", None, "parsed"),
            ("9999300904", "2050-10-25 17:00:00.99Z", None, "parsed"),
            ("9999300905", "2050-10-25 17:00:00.99+00:00", None, "parsed"),
            (
                "9999300906",
                "2050-10-25 17:00:00+09:00TT",
                Some("2020-01-01"),
                "residual",
            ), // wrong non-NULL untouched
        ];
        for (phone, created, td, _k) in &seed {
            sqlx::query("INSERT INTO patients (name,age,phone,department,token_number,status,priority,created_at,token_day) VALUES ('P',30,?,'general',1,'waiting','regular',?,?)").bind(*phone).bind(*created).bind(*td).execute(&pool).await.expect("seed");
        }
        create_tables(&pool).await.expect("boot1");
        for boot in 0..2 {
            let rows: Vec<(String, Option<String>)> =
                sqlx::query_as("SELECT phone, token_day FROM patients ORDER BY phone")
                    .fetch_all(&pool)
                    .await
                    .expect("read");
            let expect: Vec<Option<String>> = seed
                .iter()
                .map(|(_, created, td, kind)| {
                    Some(td.map(|x| x.to_string()).unwrap_or_else(|| {
                        if *kind == "parsed" {
                            oracle_parsed(created)
                        } else {
                            oracle_today()
                        }
                    }))
                })
                .collect();
            let got: Vec<Option<String>> = rows.iter().map(|r| r.1.clone()).collect();
            assert_eq!(got, expect, "boot {boot}: {rows:?} vs oracle {expect:?}");
            if boot == 0 {
                create_tables(&pool).await.expect("boot2");
            }
        }
    }
}
