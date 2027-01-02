import sqlite3
from datetime import datetime, date
from contextlib import closing
import pytest
import database
import main
import rooms_api
from migrate_ict import run


def fixture(path):
    with closing(sqlite3.connect(path)) as db:
        db.executescript("""
        CREATE TABLE patients(department TEXT, token_day DATE, token_number INTEGER, created_at TIMESTAMP);
        CREATE UNIQUE INDEX uq ON patients(department, token_day, token_number);
        INSERT INTO patients VALUES ('general','2026-12-30',1,'2026-12-30 17:00:00'),
            ('general','2026-12-31',1,'2026-12-31 17:00:00'),
            ('general',NULL,2,'2026-12-31 16:59:59.999999');
        """)
    return 'sqlite:///' + str(path)


def rows(path):
    with closing(sqlite3.connect(path)) as db:
        return db.execute('SELECT * FROM patients ORDER BY rowid').fetchall()


def test_migration_backup_rollback_replay(tmp_path):
    path = tmp_path/'local.db'
    url = fixture(path)
    orig = rows(path)
    assert run(url)['changed'] == 3
    assert rows(path) == orig
    backup = tmp_path/'backup.db'
    assert run(url, backup, True)['changed'] == 3
    assert rows(backup) == orig
    assert [r[1] for r in rows(path)] == ['2026-12-31','2027-01-01','2026-12-31']
    assert [r[2:] for r in rows(path)] == [r[2:] for r in orig]
    assert run(url)['changed'] == 0
    with pytest.raises(FileExistsError):
        run(url, backup, True)
    assert rows(backup) == orig


@pytest.mark.parametrize('sql', [
    "UPDATE patients SET created_at='2026-12-31 12:00:00' WHERE rowid=2",
    "UPDATE patients SET token_day='2025-01-01' WHERE rowid=2",
    'DROP INDEX uq',
    "CREATE TABLE follow_up_appointments(checked_at TIMESTAMP); INSERT INTO follow_up_appointments VALUES(NULL)",
    "CREATE TABLE room_shifts(open_at TIMESTAMP,close_at TIMESTAMP); INSERT INTO room_shifts VALUES('2026-12-31 16:45','2026-12-31 17:01')",
])
def test_block_unsafe_cutover(tmp_path, sql):
    path = tmp_path/'local.db'
    url = fixture(path)
    with closing(sqlite3.connect(path)) as db:
        db.executescript(sql)
    orig = rows(path)
    with pytest.raises(ValueError):
        run(url, tmp_path/'backup.db', True)
    assert rows(path) == orig


def test_runtime_boundary():
    assert main.HOSPITAL_TIMEZONE == rooms_api.HOSPITAL_TIMEZONE == database._HOSPITAL_TZ
    assert database.ict_day_of(datetime(2026,12,31,16,59,59,999999)) == date(2026,12,31)
    assert database.ict_day_of(datetime(2026,12,31,17)) == date(2027,1,1)
