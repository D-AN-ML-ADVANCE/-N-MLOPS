"""Shift decisions and mutations against a private SQLite database per test."""
from datetime import datetime, timedelta

import pytest
from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

import rooms_api as api
from database import Base
from models import Department, Room, User
from models.room_twin import RoomStaffAssignment
from operations import OperationAudit, StaffProfile

NOW = datetime(2026, 12, 31, 9)
MANAGER = {'sub': '1', 'role': 'hospital'}
OWNER = {'sub': '2', 'role': 'staff'}
NEXT = {'sub': '3', 'role': 'staff'}


@pytest.fixture
def shifts(tmp_path, monkeypatch, client):
    monkeypatch.setenv('QL_OPERATIONS_V2', '1')
    monkeypatch.setattr(api, '_utcnow', lambda: NOW)
    engine = create_engine(f"sqlite:///{tmp_path / 'shifts.db'}")
    try:
        Base.metadata.create_all(engine)
        with Session(engine) as db:
            for i, code in enumerate(('east', 'west'), 1):
                db.add(Department(id=i, code=code, name=code))
                db.add(Room(id=i, code=f'R{i}', name=code, department_code=code))
            for i in range(1, 6):
                db.add(User(id=i, name=str(i), employee_code=f'E{i}', pin_hash='unused',
                            role='hospital' if i == 1 else 'staff', department_id=2 if i == 5 else 1))
            db.flush()
            for i in (2, 3, 4, 5):
                db.add(StaffProfile(user_id=i, capabilities='queue' if i == 4 else 'shift'))
            for i in (2, 3):
                db.add(RoomStaffAssignment(room_id=1, user_id=i, employee_code=f'E{i}', role='staff'))
            db.commit()
            yield db
    finally:
        engine.dispose()


def schedule(db, uid=2, room=1, start=NOW, manager=MANAGER):
    return api.create_shift(api.ShiftCreate(room_id=room, assigned_user_id=uid, staff_name='Team',
                                           open_at=start, close_at=start + timedelta(hours=1)), db, manager)


def actions(db, actor):
    matrix = api.permission_matrix(db, actor)
    assert matrix['roles_are_catalogue'] is True
    row = next(r for r in matrix['rooms'] if r['room_id'] == 1)
    assert all(a['user_id'] == int(actor['sub']) for a in row['assignments'])
    return row['actions']


def test_matrix_tracks_check_in_and_idempotent_retry(shifts):
    db = shifts
    assert actions(db, OWNER)['check_in']['reason_code'] == 'NO_SHIFT'
    shift = schedule(db)
    assert shift['last_signal_at'] is None
    assert actions(db, OWNER) == {
        'check_in': {'allowed': True, 'reason_code': 'OK'},
        'signal': {'allowed': False, 'reason_code': 'CHECK_IN_REQUIRED'},
    }
    with pytest.raises(HTTPException) as exc:
        api.room_signal(1, db, OWNER)
    assert exc.value.status_code == 409
    assert actions(db, NEXT)['check_in']['reason_code'] == 'NOT_ASSIGNED'
    with pytest.raises(HTTPException) as exc:
        api.check_in_shift(shift['id'], db, NEXT)
    assert exc.value.status_code == 403
    checked = api.check_in_shift(shift['id'], db, OWNER)
    assert checked['checked_in_by'] == 2
    assert api.check_in_shift(shift['id'], db, OWNER) == checked
    assert db.query(OperationAudit).filter_by(action='shift.check_in').count() == 1
    assert actions(db, OWNER)['signal']['allowed']
    assert api.room_signal(1, db, OWNER)['shift_id'] == shift['id']


def test_pending_handover_requires_successor_check_in(shifts):
    db = shifts
    sid = schedule(db)['id']
    api.check_in_shift(sid, db, OWNER)
    assert not api.my_shifts(db, NEXT)['shifts']
    pending = api.handover_shift(sid, api.HandoverIn(assigned_user_id=3), db, MANAGER)
    assert pending['assigned_user_id'] == 2 and pending['pending_user_id'] == 3
    assert not pending['accepts_new']
    mine = api.my_shifts(db, NEXT)['shifts'][0]
    assert mine['actions'] == actions(db, NEXT)
    assert mine['actions']['check_in']['allowed'] and not mine['actions']['signal']['allowed']
    accepted = api.check_in_shift(sid, db, NEXT)
    assert accepted['assigned_user_id'] == accepted['checked_in_by'] == 3
    assert accepted['pending_user_id'] is None and accepted['accepts_new']
    assert not api.my_shifts(db, OWNER)['shifts']
    with pytest.raises(HTTPException) as exc:
        api.room_signal(1, db, OWNER)
    assert exc.value.status_code == 403
    assert db.query(OperationAudit).filter_by(action='shift.handover').count() == 1


@pytest.mark.parametrize('uid', [None, 4, 5])
def test_invalid_assignee_rolls_back_audit(shifts, uid):
    with pytest.raises(HTTPException) as exc:
        schedule(shifts, uid)
    assert exc.value.status_code == 422
    shifts.rollback()
    assert not shifts.query(OperationAudit).count()
    assert not api.managed_shifts(shifts, MANAGER)['shifts']


def test_department_scope_and_future_shift(shifts):
    db = shifts
    with pytest.raises(HTTPException) as exc:
        schedule(db, 5, room=2)
    assert exc.value.status_code == 403
    db.rollback()
    db.get(User, 1).department_id = None
    db.commit()
    schedule(db, 5, room=2)
    db.get(User, 1).department_id = 1
    db.commit()
    sid = schedule(db, start=NOW + timedelta(minutes=1))['id']
    assert [s['id'] for s in api.managed_shifts(db, MANAGER)['shifts']] == [sid]
    mine = api.my_shifts(db, OWNER)['shifts'][0]
    assert mine['actions']['check_in']['reason_code'] == 'SHIFT_INACTIVE'
    with pytest.raises(HTTPException) as exc:
        api.check_in_shift(sid, db, OWNER)
    assert exc.value.status_code == 409
    assert actions(db, {'sub': '4', 'role': 'staff'})['signal']['reason_code'] == 'CAPABILITY_DENIED'


def test_disabled_staff_no_longer_confirms_room(shifts):
    db = shifts
    shift = schedule(db)
    api.check_in_shift(shift['id'], db, OWNER)
    room = db.get(Room, 1)
    assert api._room_summary(db, room, 'east', NOW)['staff_checked_in']
    db.get(User, 2).is_active = False
    db.commit()
    for ctx in (None, api._summary_context(db, [1], NOW)):
        view = api._room_summary(db, room, 'east', NOW, ctx=ctx)
        assert not view['staff_checked_in'] and not view['eligible']
    assert not api._room_eligible(db, room, 'east', NOW)[0]


def test_only_checked_in_doctor_can_finish_consultation(shifts, monkeypatch):
    import operations
    from models.patient import Patient
    from models.room_twin import Assignment
    db = shifts
    monkeypatch.setattr(operations, 'now', lambda: NOW)
    sid = schedule(db)['id']
    api.check_in_shift(sid, db, OWNER)
    for uid in [2, 3]:
        db.get(StaffProfile, uid).capabilities = 'shift,doctor'
    p = Patient(name='Test', age=23, phone='9000000010', status='consulting', department='east',
                token_number=10, created_at=NOW, consulted_at=NOW)
    db.add(p)
    db.flush()
    db.add(Assignment(room_id=1, patient_id=p.id, assigned_at=NOW, shift_id=sid))
    db.commit()
    event = api.VisitEventCreate(type='complete')
    for actor in (NEXT, MANAGER, {'role':'admin', 'sub':'1'}, {'role':'staff', 'sub':'4'}):
        with pytest.raises(HTTPException) as exc:
            api.record_visit_event(p.id, event, db, actor)
        assert exc.value.status_code == 403
        db.rollback()
    assert api.record_visit_event(p.id, event, db, OWNER)['status'] == 'completed'
    assert db.query(OperationAudit).filter_by(action='visit.complete').one().actor_id == 2
