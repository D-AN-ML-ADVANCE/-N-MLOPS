from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta

import pytest

from conftest import patient_headers
from models.department import Department
from models.patient import Patient
from models.room_twin import ClinicalStep
from rooms_api import HOSPITAL_TIMEZONE

MINE = '/aftercare/mine'
PHARMACY = '/aftercare/pharmacy'
RX = {'rx_ref': 'Rx_21-Z.1'}


def reminder(days):
    day = datetime.now(HOSPITAL_TIMEZONE).date() + timedelta(days=days)
    return dict(follow_up_date=day.isoformat(), follow_up_department='general')


@pytest.fixture
def visit(client, registered):
    patient = registered()
    pid = patient['id']
    for action in ('call', 'consult'):
        assert client.put(f'/patients/{pid}/{action}').status_code == 200
    return pid, f'/aftercare/visits/{pid}', dict(expected_department='general', expected_token=patient['token_number'])


def test_plan_lifecycle(client, visit):
    pid, path, snapshot = visit
    owner = patient_headers(client, '9000000001')
    other = patient_headers(client, '9000000002')
    body = {**snapshot, **RX, **reminder(1)}
    dispense = path + '/dispense'
    assert 'no-store' in client.get(MINE, headers=owner).headers['cache-control']
    assert client.get(path, headers=owner).json() is None
    assert client.post(path, json=body, headers=owner).status_code == 401
    assert client.get(PHARMACY, headers=owner).status_code == 401
    assert client.get(MINE).status_code == 401
    response = client.post(path, json=body)
    assert response.status_code == 200, response.text
    plan = response.json()
    assert plan == dict(patient_id=pid, token_number=snapshot['expected_token'], department='general',
                        pharmacy_status='pending', created_at=plan['created_at'], **RX, **reminder(1))
    assert client.get(path, headers=owner).json() == plan
    assert client.get(path, headers=other).status_code == 403
    assert client.post(path, json={**body, 'rx_ref': 'NEW'}).status_code == 409
    assert client.post(f'/care/{pid}/send', json={**snapshot, 'target':'p202'}).status_code == 409
    assert client.post(f'/rooms/visits/{pid}/clinical/orders', json={'type':'lab'}).status_code == 409
    assert client.put(f'/patients/{pid}/skip').status_code == 409
    assert client.post(dispense, json=RX).status_code == 409
    assert client.get(PHARMACY).json() == client.get(MINE, headers=owner).json() == []
    assert client.put(f'/patients/{pid}/complete').status_code == 200
    listed = dict(plan, name='Asha Verma', age=34)
    assert client.get(PHARMACY).json() == client.get(MINE, headers=owner).json() == [listed]
    assert client.get(MINE, headers=other).json() == []
    assert client.post(dispense, json=RX, headers=owner).status_code == 401
    assert client.post(dispense, json={'rx_ref': RX['rx_ref'].lower()}).status_code == 409
    with ThreadPoolExecutor(2) as pool:
        responses = list(pool.map(lambda _: client.post(dispense, json=RX), range(2)))
    assert sorted(r.status_code for r in responses) == [200, 409]
    assert client.get(PHARMACY).json() == []
    assert client.get(MINE, headers=owner).json() == [dict(listed, pharmacy_status='dispensed')]


def test_validation(client, visit, db):
    _, path, snapshot = visit
    invalid = [{}, reminder(0), reminder(91), {'follow_up_department': 'general'},
               dict(RX, follow_up_date=reminder(1)['follow_up_date']), dict(RX, advice='text'),
               dict(reminder(1), follow_up_department='p202'), dict(reminder(1), follow_up_date='2030-02-30')]
    for ref in ('', 'ab', 'x' * 49, 'a b', 'abé', 'a/b', 'abc\n'):
        invalid.append({'rx_ref': ref})
    for fields in invalid:
        assert client.post(path, json={**snapshot, **fields}).status_code == 422, fields
    dept = db.query(Department).filter_by(code='general').one()
    try:
        dept.is_active = False
        db.commit()
        assert client.post(path, json={**snapshot, **reminder(1)}).status_code == 409
    finally:
        dept.is_active = True
        db.commit()
    plan = client.post(path, json={**snapshot, **reminder(90)}).json()
    assert plan['pharmacy_status'] is plan['rx_ref'] is None


def test_snapshot_and_pending_steps(client, visit, db):
    pid, path, snapshot = visit
    body = {**snapshot, **RX}
    for mismatch in (dict(expected_token=99), dict(expected_department='dental')):
        assert client.post(path, json={**body, **mismatch}).status_code == 409
    db.add(ClinicalStep(patient_id=pid, type='lab'))
    db.commit()
    try:
        assert client.post(path, json=body).status_code == 409
    finally:
        db.query(ClinicalStep).filter_by(patient_id=pid).delete()
        db.commit()
    assert client.put(f'/patients/{pid}/complete').status_code == 200
    assert client.post(path, json=body).status_code == 409


def test_retention(client, visit, db, monkeypatch):
    pid, path, snapshot = visit
    monkeypatch.setenv('PATIENT_RETENTION_DAYS', '2')
    assert client.post(path, json={**snapshot, **RX}).status_code == 200
    assert client.put(f'/patients/{pid}/complete').status_code == 200
    db.get(Patient, pid).created_at -= timedelta(days=3)
    db.commit()
    owner = patient_headers(client, '9000000001')
    assert client.get(MINE, headers=owner).json() == client.get(PHARMACY).json() == []
    assert client.get(path, headers=owner).status_code == 404
