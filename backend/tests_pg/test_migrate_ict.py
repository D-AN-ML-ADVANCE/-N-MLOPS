from datetime import date, datetime
import pytest
from models.patient import Patient
from migrate_ict import migrate


def seed(db, hour, day):
    db.add(Patient(name='Fixture', phone='9000000001', age=25, department='general',
                   created_at=datetime(2026,12,day,hour), token_day=date(2026,12,day), token_number=1))
    db.flush()


def test_pg_migrate_consecutive(db_session):
    seed(db_session, 17, 30)
    seed(db_session, 17, 31)
    c = db_session.connection()
    with c.begin_nested() as tx:
        assert migrate(c)['changed'] == 2
        assert migrate(c)['changed'] == 0
        assert c.exec_driver_sql('SELECT token_day FROM patients ORDER BY id').scalars().all() == [date(2026,12,31),date(2027,1,1)]
        tx.rollback()
    assert c.exec_driver_sql('SELECT min(token_day) FROM patients').scalar_one() == date(2026,12,30)


def test_pg_conflict(db_session):
    seed(db_session, 17, 30)
    seed(db_session, 12, 31)
    with pytest.raises(ValueError, match='conflicts'):
        migrate(db_session.connection())
