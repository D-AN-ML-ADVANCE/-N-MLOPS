import pytest

from models.doctor import Doctor


@pytest.fixture
def doctor(client, db, monkeypatch):
    monkeypatch.setenv('QL_OPERATIONS_V2', 'false')
    dept = client.get('/doctors').json()[0]['department_id']
    row = Doctor(name='CAS example', department_id=dept, room_number='CAS')
    db.add(row)
    db.commit()
    yield row.id
    db.delete(row)
    db.commit()


def test_baseline_adapter(client, doctor):
    path = f'/doctors/{doctor}/toggle-availability'
    assert client.put(path).json()['is_available'] is False
    assert client.put(path).json()['is_available'] is True


def test_duplicate_and_stale_updates(client, doctor):
    path = f'/doctors/{doctor}/availability'
    request = {'is_available': False, 'expected_version': 0}
    expected = {'id': doctor, 'is_available': False, 'availability_version': 1}
    for _ in range(2):
        assert client.put(path, json=request).json() == expected
    request['is_available'] = True
    assert client.put(path, json=request).status_code == 409
    current = next(d for d in client.get('/doctors').json() if d['id'] == doctor)
    assert current['availability_version'] == 1 and not current['is_available']
    request['expected_version'] = 1
    assert client.put(path, json=request).json()['availability_version'] == 2


def test_legacy_profile_version_and_v2_rejection(client, doctor, monkeypatch):
    login = client.post('/auth/staff-login', json={'employee_code': 'HOSP-001', 'pin': '123456'})
    headers = {'Authorization': f"Bearer {login.json()['access_token']}"}
    path = f'/hospital/doctors/{doctor}'
    assert client.put(path, json={'is_available': False}).status_code == 403
    response = client.put(path, headers=headers, json={'is_available': False})
    assert response.json()['availability_version'] == 1
    monkeypatch.setenv('QL_OPERATIONS_V2', 'true')
    assert client.put(f'/doctors/{doctor}/toggle-availability').status_code == 410
    response = client.put(path, headers=headers, json={'is_available': True, 'name': 'Blocked'})
    assert response.status_code == 422
    overview = client.get('/hospital/overview', headers=headers).json()
    current = next(d for dept in overview for d in dept['doctors'] if d['id'] == doctor)
    assert current['availability_version'] == 1 and not current['is_available']
    assert current['name'] == 'CAS example'


def test_audit_failure_rolls_back(client, doctor, monkeypatch):
    from fastapi import HTTPException

    def fail(*args, **kwargs):
        raise HTTPException(503, 'Audit unavailable')

    monkeypatch.setattr('operations.audit', fail)
    response = client.put(f'/doctors/{doctor}/availability', json={
        'is_available': False, 'expected_version': 0,
    })
    assert response.status_code == 503
    current = next(d for d in client.get('/doctors').json() if d['id'] == doctor)
    assert current['availability_version'] == 0 and current['is_available']
