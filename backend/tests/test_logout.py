import os
import pytest
from auth import create_token


def auth(token):
    return {'Authorization': 'Bearer ' + token}


@pytest.mark.parametrize('role', ['staff','hospital','admin'])
def test_portal_sign_out(client, role):
    def login():
        payload = dict(employee_code=os.environ[role.upper()+'_CODE'], pin=os.environ[role.upper()+'_PIN'], portal=role)
        return auth(client.post('/auth/staff-login', json=payload).json()['access_token'])
    first, second = login(), login()
    assert first != second
    for _ in range(2):
        res = client.post('/auth/logout', headers=first)
        assert res.status_code == 200 and 'no-store' in res.headers['Cache-Control']
    assert client.get('/auth/map-access', headers=first).status_code == 401
    assert client.get('/auth/map-access', headers=second).status_code == 200


def test_patient_sign_out(client, registered):
    phone = '9000000049'
    row = registered(phone=phone)
    h = auth(create_token(kind='patient', subject=phone, phone=phone))
    assert client.get('/patients/mine/active', headers=h).status_code == 200
    assert client.post('/auth/logout', headers=h).status_code == 200
    assert client.get('/patients/mine/active', headers=h).status_code == 401
    assert client.get('/patients/'+str(row['id']), headers=h).status_code == 401
    assert 'name' not in client.get('/patients/by-phone/'+phone, headers=h).json()
    assert client.post('/auth/logout', headers=auth('bad')).status_code == 401
