from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from uuid import uuid4

import pytest

import main
from conftest import patient_headers

PHONE = '9100027001'
LIST = '/patients/mine/active'


def intake(client, reception, name, age=30, **extra):
    body = dict(phone=PHONE, name=name, age=age, **extra)
    if reception:
        body.setdefault('idempotency_key', str(uuid4()))
        return client.post('/rooms/visits', json=dict(body, service='general'))
    return client.post('/patients', headers=patient_headers(client, PHONE), json=dict(body, department='general'))


@pytest.mark.parametrize('reception', [True, False])
def test_family_requires_explicit_distinct_member(client, reception):
    assert intake(client, not reception, 'Éva Straße').is_success
    blocked = intake(client, reception, 'Other')
    assert blocked.status_code == 409 and 'patient_id' not in blocked.json()['detail']
    assert intake(client, reception, 'Other', additional_member='true').status_code == 422
    assert intake(client, reception, 'Other', additional_member=True).is_success
    duplicate = intake(client, reception, ' e\u0301VA   STRASSE ', 31, additional_member=True)
    assert duplicate.status_code == 409 and 'patient_id' not in duplicate.json()['detail']


def test_verified_family_only_today_live(client, db):
    owner = patient_headers(client, PHONE)
    first = intake(client, False, 'One').json()
    second = intake(client, True, 'Two', additional_member=True).json()
    assert client.get(LIST).status_code in (401, 403)
    assert client.get(LIST, headers={'Authorization': ''}).status_code == 401
    assert client.get(LIST, params={'phone': PHONE}, headers=patient_headers(client, '9100027002')).json() == []
    result = client.get(LIST, headers=owner).json()
    assert {r['id'] for r in result} == {first['id'], second['id']}
    assert all(set(r) == {'id','name','age','department','status','token_number'} for r in result)
    db.get(main.Patient, first['id']).created_at -= timedelta(days=1)
    db.get(main.Patient, second['id']).status = 'cancelled'
    db.commit()
    assert client.get(LIST, headers=owner).json() == []


def test_history_survives_day_boundary_without_restoring_queue_rights(client, db, monkeypatch):
    url = '/patients/mine/history'
    owner = patient_headers(client, PHONE)
    other = patient_headers(client, '9100027002')
    old = intake(client, False, 'Old').json()['id']
    assert client.get(url, headers=owner).json() == []
    db.get(main.Patient, old).created_at = main.today_start_utc() - timedelta(seconds=1)
    db.commit()
    assert client.get(LIST, headers=owner).json() == []
    assert client.get(url, headers={'Authorization': ''}).status_code == 401
    assert client.get(url, params={'phone': PHONE}, headers=other).json() == []
    response = client.get(url, headers=owner)
    assert 'no-store' in response.headers['cache-control']
    record, = response.json()
    assert record['id'] == old and record['status'] == 'expired'
    assert 'phone' not in record and 'symptoms' not in record
    assert db.get(main.Patient, old).status == 'waiting'
    db.get(main.Patient, old).created_at -= timedelta(days=5)
    db.commit()
    monkeypatch.setenv('PATIENT_RETENTION_DAYS', '2')
    assert client.get(url, headers=owner).json() == []


def test_history_keeps_cancelled_separate_from_live(client):
    owner = patient_headers(client, PHONE)
    old = intake(client, False, 'One').json()['id']
    assert client.put(f'/patients/{old}/cancel').is_success
    current = intake(client, False, 'One').json()['id']
    active = client.get(LIST, headers=owner)
    assert 'no-store' in active.headers['cache-control']
    assert [v['id'] for v in active.json()] == [current]
    assert [(v['id'], v['status']) for v in client.get('/patients/mine/history', headers=owner).json()] == [(old, 'cancelled')]


def test_cross_intake_last_slot_and_requeue(client):
    original = intake(client, False, 'One').json()['id']
    assert client.put(f'/patients/{original}/cancel').is_success
    for name in ['One', 'Two', 'Three', 'Four']:
        assert intake(client, True, name, additional_member=True).is_success
    assert client.put(f'/patients/{original}/requeue').status_code == 409
    with ThreadPoolExecutor(2) as pool:
        results = list(pool.map(lambda r: intake(client, r, str(r), additional_member=True), [True, False]))
    assert sorted(r.status_code // 100 for r in results) == [2, 4]
    assert 409 in [r.status_code for r in results]
    assert len(client.get(LIST, headers=patient_headers(client, PHONE)).json()) == 5


def test_reception_key_cannot_return_another_member(client):
    key = str(uuid4())
    assert intake(client, True, 'One', idempotency_key=key).is_success
    assert intake(client, True, 'Two', additional_member=True, idempotency_key=key).status_code == 409
