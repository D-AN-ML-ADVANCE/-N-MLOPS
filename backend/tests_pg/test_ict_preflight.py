from datetime import date, datetime
from ict_preflight import inspect_cutover
from models.patient import Patient


def test_pg_cutover_duplicate(db_session):
    for hour, day in [(17, date(2026,12,31)), (19, date(2027,1,1))]:
        db_session.add(Patient(name='Fixture', phone='9000000001', age=25, department='general',
                               created_at=datetime(2026,12,31,hour), token_day=day, token_number=1))
    db_session.flush()
    report = inspect_cutover(db_session.connection())
    assert report['midnight_window'] == report['stored_day_mismatch'] == report['duplicate_groups_ict'] == 1
    assert report['appointments_to_review'] == report['crossing_shifts'] == 0
