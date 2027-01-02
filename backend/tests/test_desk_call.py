"""Reception calls the queue head, then the on-duty doctor takes over."""
from uuid import uuid4

import pytest

from auth import create_token
from models import Department, Doctor, Patient, RoomShift, User
from models.room_twin import RoomEvent, RoomStaffAssignment
from operations import StaffProfile
from test_rooms_api import _assign, _create_room, _intake, _open_checked_in_shift, _snapshot_room, clear_rooms


def _headers(uid):
    token = create_token(kind='staff', subject=str(uid), role='staff')
    return {'Authorization': f'Bearer {token}'}


@pytest.fixture
def desk(client, db, monkeypatch, clear_rooms):
    monkeypatch.setenv('QL_OPERATIONS_V2', '0')
    room_id = _create_room(client, 'DESK1', 'general')['id']
    sid = _open_checked_in_shift(client, room_id)['id']
    visits = []
    for phone in ('9100000011', '9100000012'):
        visit = _intake(client, phone).json()
        _, room = _snapshot_room(client, 'general', 'DESK1')
        visits.append(_assign(client, visit['id'], room))

    dept = db.query(Department).filter_by(code='general').one()
    doctor = Doctor(name='Desk doctor', room_number='DESK1', department_id=dept.id)
    users = [User(employee_code=code, role='staff', name=code, pin_hash='unused', department_id=dept.id)
             for code in ('TEST-DESK', 'TEST-DUTY')]
    db.add_all([doctor, *users])
    db.flush()
    receptionist, clinician = [u.id for u in users]
    db.add(StaffProfile(user_id=receptionist, capabilities='dispatch,queue'))
    db.add(StaffProfile(user_id=clinician, capabilities='shift,doctor,queue', doctor_id=doctor.id))
    db.add(RoomStaffAssignment(room_id=room_id, user_id=clinician, employee_code=users[1].employee_code, role='staff'))
    shift = db.get(RoomShift, sid)
    shift.assigned_user_id = shift.checked_in_by = clinician
    db.commit()
    monkeypatch.setenv('QL_OPERATIONS_V2', '1')
    try:
        yield visits, receptionist, clinician, sid
    finally:
        db.rollback()
        shift.assigned_user_id = shift.checked_in_by = None
        db.query(RoomStaffAssignment).filter_by(user_id=clinician).delete()
        db.query(StaffProfile).filter(StaffProfile.user_id.in_([receptionist, clinician])).delete()
        db.delete(doctor)
        for user in users:
            db.delete(user)
        db.commit()


def _payload(client, visit, uid):
    response = client.get('/rooms/snapshot?service=general', headers=_headers(uid))
    assert response.status_code == 200, response.text
    room = next(r for r in response.json()['rooms'] if r['room_id'] == visit['room_id'])
    return dict(type='call', desk_call=True, room_id=room['room_id'],
                expected_assignment_id=visit['assignment_id'], expected_room_version=room['room_version'],
                idempotency_key=str(uuid4()))


def _event(client, visit, uid, body, status):
    response = client.post(f"/rooms/visits/{visit['patient_id']}/events", headers=_headers(uid), json=body)
    assert response.status_code == status, response.text
    return response.json()


def test_desk_call_handoff(client, db, desk):
    (first, second), uid, doctor, _ = desk
    body = _payload(client, first, uid)
    _event(client, first, uid, {'type': 'call'}, 403)
    for _ in range(2):
        called = _event(client, first, uid, body, 200)
        assert called['status'] == 'called' and called['called_at']
        assert called['assignment_id'] == first['assignment_id']
    assert db.query(RoomEvent).filter_by(idempotency_key=body['idempotency_key']).count() == 1
    _event(client, second, uid, _payload(client, second, uid), 409)
    _event(client, first, uid, {'type': 'consult'}, 403)
    assert _event(client, first, doctor, {'type': 'consult'}, 200)['status'] == 'consulting'
    _event(client, second, uid, _payload(client, second, uid), 409)
    assert _event(client, first, doctor, {'type': 'complete'}, 200)['status'] == 'completed'
    _event(client, second, doctor, {'type': 'call'}, 409)
    assert _event(client, second, uid, _payload(client, second, uid), 200)['status'] == 'called'


@pytest.mark.parametrize('case', ['not_head', 'expected_assignment_id', 'expected_room_version'])
def test_desk_call_rejects_changed_queue(client, db, desk, case):
    visits, uid, _, _ = desk
    visit = visits[1 if case == 'not_head' else 0]
    body = _payload(client, visit, uid)
    if case == 'expected_room_version':
        body[case] -= 1
    elif case == 'expected_assignment_id':
        body[case] = visits[1]['assignment_id']
    _event(client, visit, uid, body, 409)
    assert db.get(Patient, visit['patient_id']).status == 'waiting'


@pytest.mark.parametrize('case', ['queue', 'dispatch', 'other_department'])
def test_desk_call_requires_both_capabilities_in_department(client, db, desk, case):
    visits, uid, _, _ = desk
    body = _payload(client, visits[0], uid)
    if case == 'other_department':
        db.get(User, uid).department_id = db.query(Department).filter_by(code='orthopedics').one().id
    else:
        db.get(StaffProfile, uid).capabilities = case
    db.commit()
    _event(client, visits[0], uid, body, 403)
    assert db.get(Patient, visits[0]['patient_id']).status == 'waiting'


@pytest.mark.parametrize('case', ['closed', 'unchecked', 'revoked'])
def test_desk_call_rechecks_duty(client, db, desk, case):
    visits, uid, doctor, sid = desk
    body = _payload(client, visits[0], uid)
    shift = db.get(RoomShift, sid)
    if case == 'closed':
        shift.status = 'closed'
    elif case == 'unchecked':
        shift.checked_in_at = None
    else:
        db.get(StaffProfile, doctor).capabilities = 'doctor,queue'
    db.commit()
    _event(client, visits[0], uid, body, 409)
    assert db.get(Patient, visits[0]['patient_id']).status == 'waiting'
