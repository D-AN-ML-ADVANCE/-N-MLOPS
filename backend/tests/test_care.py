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
