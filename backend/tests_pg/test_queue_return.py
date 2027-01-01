"""Two independent PostgreSQL transactions returning the same lab order."""
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from threading import Barrier

from fastapi import HTTPException
from sqlalchemy.orm import Session


def test_return_once_while_next_patient_is_consulting(db_session, pg_engine, monkeypatch):
    import care
    import rooms_api as api
    from models import Patient, Room, Assignment, RoomShift
    from queue_eta import snapshot
    monkeypatch.setenv('QL_OPERATIONS_V2', '0')
    db = db_session
    now = api._utcnow()
    db.add(Room(id=1, code='P102', name='Test', department_code='general'))
    db.flush()
    db.add(api.RoomService(room_id=1, service_code='general', avg_minutes=8))
    db.add(RoomShift(room_id=1, staff_name='Staff', open_at=now-timedelta(hours=1),
                     close_at=now+timedelta(hours=1), checked_in_at=now))
    for i, status in [(1, 'consulting'), (2, 'waiting')]:
        db.add(Patient(id=i, name='Fixture', phone=f'900000000{i}', age=25, department='general',
                       created_at=now, token_number=i, status=status))
        db.flush()
        db.add(Assignment(patient_id=i, room_id=1, assigned_at=now))
    db.commit()
    actor = {'sub': '1', 'role': 'staff'}
    def event(pid, action):
        return api.record_visit_event(pid, api.VisitEventCreate(type=action), db, actor)
    api.create_clinical_order(1, api.ClinicalOrderIn(type='lab'), db, actor)
    event(2, 'call')
    event(2, 'consult')
    step_id = db.query(care.Handoff.id).scalar()
    gate = Barrier(2)
    def finish(uid):
        with Session(pg_engine) as worker:
            gate.wait(timeout=10)
            try:
                return care.return_results(step_id, {'sub': str(uid), 'role': 'staff'}, worker)['status']
            except HTTPException as exc:
                return str(exc.status_code)
    with ThreadPoolExecutor(2) as pool:
        assert sorted(pool.map(finish, [3, 4])) == ['409', 'waiting']
    db.expire_all()
    patient = db.get(Patient, 1)
    assert patient.visit_step == 'returned' and patient.token_number == 1
    status = snapshot(db, patient, api._utcnow(), api._today_start_utc())
    assert status['current_token'] == 2 and status['room_code'] == 'P102'
    assert status['patients_ahead'] == 0 and status['estimated_wait_minutes'] > 0
    assert event(2, 'complete')['status'] == 'completed'
    assignment = api._active_assignment(db, 1).id
    version = api._room_version(db, 1)
    db.rollback()
    def call_from_desk(uid):
        with Session(pg_engine) as worker:
            body = api.VisitEventCreate(type='call', desk_call=True, room_id=1,
                expected_assignment_id=assignment, expected_room_version=version, idempotency_key=f'desk-{uid}')
            gate.wait(timeout=10)
            try:
                return api.record_visit_event(1, body, worker, {'role': 'staff', 'sub': str(uid)})['status']
            except HTTPException as exc:
                return str(exc.status_code)
    with ThreadPoolExecutor(2) as pool:
        assert sorted(pool.map(call_from_desk, [5, 6])) == ['409', 'called']
    assert db.query(api.RoomEvent).filter_by(type='call', patient_id=1).count() == 1
