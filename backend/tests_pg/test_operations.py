"""Only against the disposable DB gated by tests_pg/conftest.py."""
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier

from sqlalchemy import inspect, text
from sqlalchemy.orm import Session


def test_operations_legacy_upgrade_concurrent(db_session, pg_engine):
    from operations_migration import migrate
    # Isolate legacy DDL from the schema used by the remaining tests.
    from sqlalchemy import create_engine
    with pg_engine.begin() as conn:
        conn.execute(text('CREATE SCHEMA ops_legacy'))
    engine = create_engine(pg_engine.url, connect_args={'options': '-csearch_path=ops_legacy'})
    try:
        with engine.begin() as conn:
            for name in ('users','doctors','room_shifts'):
                conn.execute(text(f'CREATE TABLE {name} (id INTEGER PRIMARY KEY)'))
                conn.execute(text(f'INSERT INTO {name} VALUES (7)'))
        with ThreadPoolExecutor(2) as pool:
            changes = list(pool.map(migrate, [engine, engine]))
        assert sorted(map(len, changes)) == [0, 6]
        assert migrate(engine) == []
        assert len(inspect(engine).get_foreign_keys('room_shifts')) == 3
        with engine.connect() as conn:
            assert conn.execute(text('SELECT availability_version FROM doctors WHERE id=7')).scalar_one() == 0
            assert conn.execute(text('SELECT assigned_user_id FROM room_shifts WHERE id=7')).scalar_one() is None
    finally:
        engine.dispose()
        with pg_engine.begin() as conn:
            conn.execute(text('DROP SCHEMA ops_legacy CASCADE'))


def test_two_workers_same_intent(db_session, pg_engine, monkeypatch):
    from doctor_state import Availability, lookup, set_available
    from models import Department, Doctor, User
    from operations import OperationAudit, StaffProfile
    monkeypatch.setenv('QL_OPERATIONS_V2', '1')
    db_session.add(Department(id=1, code='ops', name='Test'))
    db_session.commit()
    db_session.add_all([Doctor(id=1,name='D',room_number='A',department_id=1),
                        User(id=1,name='S',employee_code='O1',pin_hash='unused',role='staff',department_id=1),
                        User(id=2,name='M',employee_code='O2',pin_hash='unused',role='hospital',department_id=1)])
    db_session.commit()
    db_session.add(StaffProfile(user_id=1, doctor_id=1, capabilities='doctor'))
    db_session.commit()
    gate = Barrier(2)
    def worker(claims):
        with Session(pg_engine) as db:
            gate.wait(timeout=10)
            result = set_available(db, claims, lookup(db, 1), Availability(is_available=False, expected_version=0))
            db.commit()
            return result['availability_version']
    with ThreadPoolExecutor(2) as pool:
        assert list(pool.map(worker,[dict(sub='1',role='staff'),dict(sub='2',role='hospital')])) == [1,1]
    assert db_session.query(OperationAudit).filter_by(action='doctor.availability').count() == 1
