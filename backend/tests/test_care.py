"""Staff referrals and the functional-room worklist."""

import os

import pytest

from care import Handoff
from conftest import patient_headers
from models.department import Department
from models.patient import Patient


@pytest.fixture(autouse=True)
def clear_handoffs(db):
    yield
    db.rollback()
    db.query(Handoff).delete()
    db.commit()


@pytest.fixture
def consulting(client, registered):
    visit = registered()
    for action in ('call', 'consult'):
        response = client.put(f"/patients/{visit['id']}/{action}")
        assert response.status_code == 200, response.text
    return visit


def send(client, visit, target='p202', headers=None, **snapshot):
    body = dict(target=target, expected_department='general', expected_token=visit['token_number'])
    return client.post(f"/care/{visit['id']}/send", json={**body, **snapshot}, headers=headers)


def pending(client):
    response = client.get('/care/pending')
    assert response.status_code == 200, response.text
    return response.json()


@pytest.mark.parametrize('target', ['p202', 'p205', 'p304'])
def test_functional_round_trip(client, consulting, target):
    pid = consulting['id']
    ticket = dict(id=pid, department='general', token_number=consulting['token_number'])
    sent = send(client, consulting, target)
    assert sent.status_code == 200, sent.text
    assert sent.json() == dict(ticket, status='awaiting_assignment')
    assert send(client, consulting, target).status_code == 409
    awaiting = client.get('/rooms/awaiting')
    assert awaiting.status_code == 200, awaiting.text
    assert awaiting.json() == []
    journey = f'/rooms/visits/{pid}/journey'
    owner = patient_headers(client, '9000000001')
    assert client.get(journey, headers=owner).json()['care_target'] == target

    blocked = client.post(f'/rooms/visits/{pid}/events', json={'type': 'cancel'})
    assert blocked.status_code == 409, blocked.text
    step, = pending(client)
    step_id = step.pop('step_id')
    assert step == dict(ticket, name='Asha Verma', age=34, target=target)
    path = f'/care/steps/{step_id}/return'
    returned = client.post(path)
    assert returned.status_code == 200, returned.text
    assert returned.json() == dict(ticket, status='waiting')
    assert client.post(path).status_code == 409
    assert pending(client) == []
    assert client.get(journey, headers=owner).json().get('care_target') is None


def test_sequence_keeps_one_room_until_all_results(client, consulting):
    pid = consulting['id']
    owner = patient_headers(client, '9000000001')
    other = patient_headers(client, '9000000002')
    urls = [f'/patients/{pid}/queue-status', f'/rooms/visits/{pid}/journey']
    order = ['p304', 'p202', 'p205']
    resp = send(client, consulting, order[0], next_targets=order[1:])
    assert resp.status_code == 200, resp.text
    assert resp.json()['care_target'] == order[0]
    for i, code in enumerate(order):
        row, = pending(client)
        assert row['target'] == code and row.get('care_remaining', []) == order[i+1:]
        path = f"/care/steps/{row['step_id']}/return"
        for url in urls:
            assert client.get(url, headers=other).status_code == 403
            data = client.get(url, headers=owner).json()
            assert data['care_target'] == code and data.get('care_remaining', []) == order[i+1:]
        assert client.post(path, headers=owner).status_code in (401, 403)
        assert client.get('/rooms/awaiting').json() == []
        resp = client.post(path)
        assert resp.status_code == 200, resp.text
        data = resp.json()
        assert data['token_number'] == consulting['token_number']
        assert data['status'] == ('waiting' if i==2 else 'awaiting_assignment')
        assert data.get('care_target') == (order[i+1] if i < 2 else None)
        assert client.post(path).status_code == 409
    assert pending(client) == []
    history = client.get(urls[1], headers=owner).json()['handoffs']
    assert [h['target'] for h in history if h['returned']] == order


@pytest.mark.parametrize('first,rest', [('p202',['p202']), ('p205',['p304','p304']),
    ('p304',['p405']), ('cardiology',['p202']), ('p202',['p304','p205','p202'])])
def test_sequence_rejects_invalid_order(client, consulting, first, rest):
    assert send(client, consulting, first, next_targets=rest).status_code == 422
    assert pending(client) == []
    assert send(client, consulting, 'p205').status_code == 200


def test_closed_next_room_rolls_back(client, consulting, db):
    from models.room_twin import Room
    assert send(client, consulting, 'p202', next_targets=['p304']).status_code == 200
    step, = pending(client)
    room = db.query(Room).filter_by(code='P304').first()
    if not room:
        room = Room(code='P304', name='Ultrasound')
        db.add(room)
    room.is_active = False
    db.commit()
    path = f"/care/steps/{step['step_id']}/return"
    try:
        assert client.post(path).status_code == 409
        assert pending(client) == [step]
    finally:
        room.is_active = True
        db.commit()
    assert client.post(path).json()['care_target'] == 'p304'
    last, = pending(client)
    assert client.post(f"/care/steps/{last['step_id']}/return").json()['status'] == 'waiting'


def test_opd_referral_reserves_source_number(client, registered, consulting):
    first = registered(phone='9000000002', department='cardiology')
    sent = send(client, consulting, 'cardiology')
    assert sent.status_code == 200, sent.text
    assert sent.json() == dict(id=consulting['id'], department='cardiology', status='waiting',
                               token_number=first['token_number'] + 1)
    assert pending(client) == []
    assert registered(phone='9000000003')['token_number'] > consulting['token_number']


def test_staff_only_care(client, consulting):
    login = client.post('/auth/staff-login', json={
        'employee_code': os.environ['ADMIN_CODE'], 'pin': os.environ['ADMIN_PIN'],
    })
    assert login.status_code == 200, login.text
    admin = {'Authorization': f"Bearer {login.json()['access_token']}"}
    denied = [(admin, 403), (patient_headers(client, '9000000001'), 401)]
    for headers, code in denied:
        assert send(client, consulting, headers=headers).status_code == code
    assert send(client, consulting).status_code == 200
    step, = pending(client)
    for headers, code in denied:
        assert client.get('/care/pending', headers=headers).status_code == code
        path = f"/care/steps/{step['step_id']}/return"
        assert client.post(path, headers=headers).status_code == code
    assert pending(client) == [step]


@pytest.mark.parametrize('state', ['waiting', 'called', 'completed', 'cancelled', 'skipped'])
def test_send_requires_consultation(client, registered, db, state):
    visit = registered()
    db.get(Patient, visit['id']).status = state
    db.commit()
    assert send(client, visit).status_code == 409
    assert db.get(Patient, visit['id']).status == state
    assert pending(client) == []


def test_invalid_destination_and_stale_snapshot(client, consulting):
    for target in ('general', 'icu', 'p999'):
        assert send(client, consulting, target).status_code == 422
    assert send(client, consulting, expected_department='dental').status_code == 409
    stale = consulting['token_number'] + 1
    assert send(client, consulting, expected_token=stale).status_code == 409
    assert pending(client) == []
    assert send(client, consulting).status_code == 200


def test_inactive_opd_cannot_receive_referral(client, consulting, db):
    dept = db.query(Department).filter_by(code='cardiology').one()
    original = dept.is_active
    try:
        dept.is_active = False
        db.commit()
        assert send(client, consulting, 'cardiology').status_code == 409
        assert db.get(Patient, consulting['id']).status == 'consulting'
    finally:
        dept.is_active = original
        db.commit()
