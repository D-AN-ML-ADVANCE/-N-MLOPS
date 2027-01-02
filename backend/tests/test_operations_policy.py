"""HTTP contract tests on conftest's isolated SQLite database, no browser or external providers."""
from datetime import datetime, timedelta, timezone
import os
import pytest
from models import Department, Doctor, User, Room, RoomShift, RoomState, RoomService
from operations import StaffProfile, OperationAudit


def headers(client, role):
    login = client.post('/auth/staff-login', json={'employee_code': os.environ[role+'_CODE'],
                                                   'pin': os.environ[role+'_PIN']})
    assert login.status_code == 200
    return {'Authorization': 'Bearer ' + login.json()['access_token']}


@pytest.fixture
def ops(client, db, monkeypatch):
    monkeypatch.setenv('QL_OPERATIONS_V2', '1')
    manager, admin = headers(client, 'HOSPITAL'), headers(client, 'ADMIN')
    user = db.query(User).filter_by(employee_code=os.environ['STAFF_CODE']).one()
    original = user.department_id
    dept = db.query(Department).filter_by(code='general').one()
    doc = Doctor(name='Linked', room_number='Policy', department_id=dept.id)
    db.add(doc)
    db.commit()
    assert db.get(StaffProfile, user.id) is None
    yield (manager, admin, user.id, dept.id, doc.id)
    db.rollback()
    room = db.query(Room).filter_by(code='OPS-EX').first()
    if room:
        for cls in (RoomShift, RoomState, RoomService):
            db.query(cls).filter_by(room_id=room.id).delete()
        db.delete(room)
    db.query(StaffProfile).filter_by(user_id=user.id).delete()
    db.refresh(user)
    user.department_id = original
    db.flush()
    db.delete(doc)
    db.commit()


@pytest.mark.parametrize('mode', ['0', 'prepare', '1'])
def test_admin_permissions(client, ops, db, monkeypatch, mode):
    manager, admin, user, dept, doctor = ops
    monkeypatch.setenv('QL_OPERATIONS_V2', mode)
    url = f'/operations/accounts/{user}/permissions'
    staff = headers(client, 'STAFF')
    body = dict(revision=0, department_id=dept, capabilities=['intake', 'dispatch', 'queue'])
    for forbidden in (manager, staff):
        assert client.get(url, headers=forbidden).status_code == 403
        assert client.put(url, headers=forbidden, json=body).status_code == 403
    initial = client.get(url, headers=admin).json()
    assert initial['enforced'] == (mode == '1')
    assert initial['staff']['revision'] == 0
    other = db.query(User).filter_by(role='admin').first()
    assert client.put(f'/operations/accounts/{other.id}/permissions', headers=admin, json=body).status_code == 403
    for invalid in (['admin'], ['doctor']):
        assert client.put(url, headers=admin, json={**body, 'capabilities': invalid}).status_code == 422
    assert client.put(url, headers=admin, json=body).status_code == 200
    assert client.put(url, headers=admin, json=body).status_code == 409
    saved = client.get(url, headers=admin).json()['staff']
    assert saved['capabilities'] == sorted(body['capabilities']) and saved['revision'] == 1
    assert client.get('/operations/me', headers=staff).json()['capabilities'] == (
        saved['capabilities'] if mode == '1' else [])
    if mode == '1':
        assert client.get('/rooms/dispatch-board?service=general', headers=staff).status_code == 200
    assert client.put(url, headers=admin, json={**body, 'revision': 1, 'capabilities': []}).status_code == 200
    assert client.get(url, headers=admin).json()['staff']['capabilities'] == []
    if mode == '1':
        assert client.get('/rooms/dispatch-board?service=general', headers=staff).status_code == 403
    assert db.query(OperationAudit).filter_by(action='staff.assign', target=str(user)).count() >= 2


def test_link_by_id_and_revoke(client, ops, db):
    manager, admin, user, dept, doc = ops
    path = f'/operations/staff/{user}'
    body = dict(revision=0, department_id=dept, doctor_id=doc, capabilities=['doctor'])
    assert client.put(path, headers=admin, json=body).status_code == 403
    assert client.put(path, headers=manager, json={**body,'capabilities':['admin']}).status_code == 422
    assert client.put(path, headers=manager, json=body).json()['revision'] == 1
    assert client.put(path, headers=manager, json=body).status_code == 409
    assert client.get('/operations/me').json()['doctor_id'] == doc
    other = db.query(Doctor).filter(Doctor.department_id == dept, Doctor.id != doc).first()
    update = {'is_available': False, 'expected_version': 0}
    assert client.put(f'/doctors/{other.id}/availability', json=update).status_code == 403
    url = f'/doctors/{doc}/availability'
    assert client.put(url, json=update).status_code == 200
    assert client.put(url, headers=admin, json=update).status_code == 403
    assert client.put(path, headers=manager, json={**body, 'revision': 1, 'doctor_id': None,
                                                  'capabilities': []}).status_code == 200
    assert client.put(url, json=update).status_code == 403
    assert client.get('/operations/directory').status_code == 403
    assert all('pin_hash' not in s for s in client.get('/operations/directory',headers=manager).json()['staff'])


def test_scoped_queue(client, registered, ops):
    manager, admin, user, dept, _ = ops
    mine = registered()
    other = registered(phone='9000000022', department='dental')
    assert client.get('/patients').status_code == 403
    body = dict(revision=0, department_id=dept, capabilities=['queue'])
    assert client.put(f'/operations/staff/{user}', json=body, headers=manager).status_code == 200
    assert {p['id'] for p in client.get('/patients').json()} == {mine['id']}
    assert client.get('/patients?department=dental').status_code == 403
    assert client.get('/patients/'+str(other['id'])).status_code == 403
    assert client.put('/patients/call-next?department=dental').status_code == 403
    assert client.put('/patients/call-next?department=general', headers=admin).status_code == 403
    assert client.put('/patients/call-next?department=general').status_code == 200
    assert client.put(f"/patients/{mine['id']}/consult").status_code == 403
    assert client.get('/patients', headers=admin).headers['x-operations-policy']=='v2'


def test_emergency_shift_and_notice(client, ops, db):
    manager, admin, user, dept, _ = ops
    assert client.put(f'/operations/staff/{user}', headers=manager, json=dict(
        revision=0, department_id=dept, capabilities=['shift'])).status_code == 200
    room = dict(code='OPS-EX', name='Duty', department_code='general')
    assert client.post('/rooms', headers=admin, json=room).status_code == 403
    res = client.post('/rooms', headers=manager, json=room)
    assert res.status_code == 201, res.text
    start = datetime.now(timezone.utc) - timedelta(seconds=10)
    args = dict(room_id=res.json()['id'], assigned_user_id=user, open_at=start.isoformat(),
                close_at=(start+timedelta(hours=1)).isoformat())
    assert client.post('/rooms/shifts', headers=admin, json={**args,'staff_name':'Override'}).status_code == 403
    data = dict(**args, reason='Operational recovery', admin_pin=os.environ['ADMIN_PIN'])
    post = lambda payload: client.post('/operations/exception', json=payload, headers=admin)
    assert post({**data,'reason':' ' * 15}).status_code == 422
    assert post({**data,'admin_pin':'00000000'}).status_code == 403
    assert post({**data,'close_at':(start+timedelta(days=2)).isoformat()}).status_code == 422
    assert post(data).status_code == 201
    assert post(data).status_code == 409
    assert db.query(OperationAudit).filter_by(action='exception.shift.create',target=str(args['room_id'])).count() == 1
    notices = client.get('/operations/audit', headers=manager).json()
    assert notices and all(r['action']=='exception.shift.create' for r in notices)
    assert client.get('/operations/audit').status_code == 403
    sid = client.get('/rooms/shifts/mine').json()['shifts'][0]['id']
    assert client.post(f'/rooms/shifts/{sid}/check-in',headers=admin).status_code == 403
    assert client.post(f'/rooms/shifts/{sid}/check-in').status_code == 200
    assert client.put(f'/operations/staff/{user}', headers=manager, json=dict(
        revision=1, department_id=dept, capabilities=[])).status_code == 409


def test_prepare_does_not_switch_room_permissions(client, ops, monkeypatch):
    monkeypatch.setenv('QL_OPERATIONS_V2', 'prepare')
    manager, admin, user, dept, doc = ops
    body = dict(revision=0, department_id=dept, doctor_id=doc, capabilities=['doctor'])
    path = f'/operations/staff/{user}'
    assert client.put(path, headers=admin, json=body).status_code == 403
    assert client.put(path, headers=manager, json=body).status_code == 200
    me = client.get('/operations/me').json()
    assert me['preparing'] and not me['enabled']
    room = dict(code='OPS-EX', name='Duty', department_code='general')
    assert client.post('/rooms', headers=manager, json=room).status_code == 403
    assert client.post('/rooms', headers=admin, json=room).status_code == 201
