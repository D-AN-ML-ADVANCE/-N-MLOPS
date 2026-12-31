import json
from datetime import datetime

from models import Assignment, Patient, Room
from operations import OperationAudit
from test_operations_policy import ops
from test_rooms_api import _seeded_rooms, _snapshot_room, _intake, _assign, clear_rooms


def test_audit_cursor_and_scope(client, ops, db):
    manager, admin, *_ = ops
    db.add_all([OperationAudit(actor_id=76543, action='queue.check', target=str(i),
                               reason='test 10%', created_at=datetime(2026, 12, 31, 3)) for i in range(105)])
    db.commit()
    path = '/operations/audit'
    filters = dict(actor=76543, search='10%', since='2026-12-31T10:00:00+07:00', until='2026-12-31T11:00:00+07:00')
    first = client.get(path, params=filters, headers=admin)
    assert 'no-store' in first.headers['cache-control']
    assert len(first.json()) == 100
    filters['before'] = first.json()[-1]['id']
    db.add(OperationAudit(actor_id=76543, action='queue.check', target='106', reason='test 10%', created_at=datetime(2026,12,31,3)))
    db.commit()
    last = client.get(path, params=filters, headers=admin).json()
    assert len(last) == 5 and len({x['id'] for x in first.json()+last}) == 105
    assert client.get(path, params=filters, headers=manager).json() == []
    assert client.get(path, params=filters).status_code == 403
    assert client.get(path, params=dict(since='2026-12-31T03:00'), headers=admin).status_code == 422
    db.query(OperationAudit).filter_by(actor_id=76543).delete()
    db.commit()


def test_shared_patient_scope(client, ops, db, clear_rooms):
    manager, _, user, dept, _ = ops
    assert client.put(f'/operations/staff/{user}', headers=manager, json=dict(
        revision=0, department_id=dept, capabilities=['queue'])).is_success
    room = Room(code='SC80', name='Shared', department_code='general')
    p = Patient(name='Other', phone='9000000001', age=24, department='dental', token_number=7, status='called')
    db.add_all([room,p]); db.flush()
    db.add(Assignment(patient_id=p.id, room_id=room.id))
    db.commit()
    assert client.get(f'/rooms/{room.id}/queue').json() == []
    def check(expected):
        result = client.get('/rooms/snapshot?service=general').json()
        frame = client.get('/rooms/stream?service=general&frames=1').text
        for obj in (result,json.loads(frame.split('data: ')[1])):
            assert next(r for r in obj['rooms'] if r['code']=='SC80')['called_token'] == expected
    check(None)
    p.department = 'general'; db.commit()
    check(7)


def test_same_assignment_key_different_target_rejected(client, clear_rooms):
    _seeded_rooms(client)
    p = _intake(client, '9350000081').json()
    _, a = _snapshot_room(client, 'general', 'P101')
    _, b = _snapshot_room(client, 'general', 'P102')
    args = dict(patient_id=p['id'], room_id=a['room_id'], expected_room_version=a['room_version'],idempotency_key='scope80')
    assert client.post('/rooms/assignments',json=args).is_success
    assert client.post('/rooms/assignments',json=dict(args,room_id=b['room_id'])).status_code == 409
