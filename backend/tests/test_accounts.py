import os
import pytest
from conftest import patient_headers


def login(client, code, pin):
    r = client.post('/auth/staff-login', json=dict(employee_code=code, pin=pin))
    assert r.status_code == 200
    return {'Authorization': 'Bearer ' + r.json()['access_token']}


@pytest.fixture
def manager(client):
    return login(client, os.environ['ADMIN_CODE'], os.environ['ADMIN_PIN'])


def test_wrong_portal_no_token(client):
    r = client.post('/auth/staff-login', json=dict(employee_code=os.environ['STAFF_CODE'],
        pin=os.environ['STAFF_PIN'], portal='admin'))
    assert r.status_code == 403 and r.json() == {'role': 'staff'}
    assert 'no-store' in r.headers['cache-control']


def test_denials(client, manager):
    data = dict(admin_pin=os.environ['ADMIN_PIN'], name='A', role='staff')
    for h in ({}, patient_headers(client, '9000000048'), login(client, os.environ['HOSPITAL_CODE'], os.environ['HOSPITAL_PIN'])):
        assert client.get('/auth/accounts', headers=h).status_code in (401, 403)
        assert client.post('/auth/accounts', headers=h, json=data).status_code in (401, 403)
    for change in [dict(role='admin'), dict(rooms=['P999']), dict(rooms=['C08']), dict(is_active=True)]:
        assert client.post('/auth/accounts', headers=manager, json={**data, **change}).status_code == 422
    assert client.post('/auth/accounts', headers=manager, json={**data, 'admin_pin':'0000'}).status_code == 403
    admin = next(x for x in client.get('/auth/accounts', headers=manager).json()['accounts'] if x['role']=='admin')
    assert client.post(f"/auth/accounts/{admin['id']}/action", headers=manager,
        json=dict(admin_pin=data['admin_pin'], action='reset')).status_code == 403


@pytest.mark.parametrize('role', ['staff','hospital'])
def test_lifecycle(client, manager, role):
    secret = dict(admin_pin=os.environ['ADMIN_PIN'])
    res = client.post('/auth/accounts', headers=manager, json=dict(**secret, name='Demo', role=role, rooms=['B01','P102']))
    assert 'no-store' in res.headers['cache-control']
    code, pin = res.json()['employee_code'], res.json()['pin']
    assert len(pin) == 8
    h = login(client, code, pin)
    directory = client.get('/auth/accounts', headers=manager)
    assert pin not in directory.text and 'pin_hash' not in directory.text
    uid = next(x['id'] for x in directory.json()['accounts'] if x['employee_code'] == code)
    path = f'/auth/accounts/{uid}/action'
    assert client.get('/auth/map-access',headers=h).json()['rooms'] == ['B01','P102']
    assert client.post(path,headers=h,json=dict(**secret,action='rooms',rooms=['C05'])).status_code == 403
    assert client.post(path,headers=manager,json=dict(**secret,action='rooms',rooms=['C05'])).status_code == 200
    assert client.get('/auth/map-access',headers=h).json()['rooms'] == ['C05']
    reset = client.post(path,headers=manager,json=dict(**secret,action='reset')).json()
    assert client.get('/auth/map-access',headers=h).status_code == 401
    fresh = login(client,code,reset['pin'])
    assert client.post(path,headers=manager,json=dict(**secret,action='disable')).status_code == 200
    assert client.get('/auth/map-access',headers=fresh).status_code == 401
    assert client.post('/auth/staff-login',json=dict(employee_code=code,pin=reset['pin'])).status_code == 401


def test_member_card_isolation(client, manager):
    a = patient_headers(client, '9000000047')
    b = patient_headers(client, '9000000048')
    def card(h):
        return client.get('/auth/map-access', headers=h).json()
    key = card(a)['key_id']
    assert key.startswith('MB-') and key != card(b)['key_id']
    assert card(a)['effective_rooms'] == []
    url = '/auth/member-cards/' + key
    payload = dict(admin_pin=os.environ['ADMIN_PIN'], rooms=['P101'])
    for h in [a, b, login(client, os.environ['STAFF_CODE'], os.environ['STAFF_PIN'])]:
        assert client.get(url, headers=h).status_code in (401, 403)
        assert client.post(url, headers=h, json=payload).status_code in (401, 403)
    assert client.post(url, headers=manager, json={**payload, 'admin_pin': '0000'}).status_code == 403
    assert client.post(url, headers=manager, json={**payload, 'rooms': ['P999']}).status_code == 422
    assert client.post(url, headers=manager, json=payload).status_code == 200
    assert client.get(url, headers=manager).json() == dict(key_id=key, rooms=['P101'])
    assert card(a)['effective_rooms'] == ['P101'] and card(b)['effective_rooms'] == []
    assert client.post(url, headers=manager, json={**payload, 'rooms': []}).status_code == 200
    assert card(a)['effective_rooms'] == []


def test_card_matrix(client, manager):
    directory = client.get('/auth/accounts', headers=manager).json()
    codes = directory['room_codes']
    assert all(set(group) <= set(codes) for group in directory['presets'].values())
    for role, rooms in [('admin', codes), ('staff', ['P106', 'P705']), ('hospital', ['P006', 'P106'])]:
        h = login(client, os.environ[role.upper() + '_CODE'], os.environ[role.upper() + '_PIN'])
        data = client.get('/auth/map-access', headers=h).json()
        assert data['effective_rooms'] == rooms == directory['defaults'][role]
