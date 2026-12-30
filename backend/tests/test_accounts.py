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


def test_primary_admin_only_and_revoke(client, manager):
    pin = os.environ["ADMIN_PIN"]
    data = dict(admin_pin=pin, role="admin", name="Admin 2", confirm_admin=True)
    assert client.post("/auth/accounts",json=data).status_code == 403
    assert client.post("/auth/accounts",headers=manager,json=dict(**data,rooms=["P101"])).status_code == 422
    issued=client.post("/auth/accounts",headers=manager,json=data)
    assert issued.status_code == 200
    creds=issued.json()
    second=login(client,creds["employee_code"],creds["pin"])
    directory=client.get("/auth/accounts",headers=second).json()
    assert directory["owner"] is False
    assert client.get("/operations/board",headers=second).status_code==200
    assert client.get("/patients",headers=second).status_code==403
    assert client.post("/auth/accounts",headers=second,json={**data,"admin_pin":creds["pin"]}).status_code==403
    owner=next(x for x in directory["accounts"] if x["protected"])
    user=next(x for x in directory["accounts"] if x["employee_code"]==creds["employee_code"])
    def action(h, target, secret, op):
        return client.post(f"/auth/accounts/{target['id']}/action", headers=h,json=dict(admin_pin=secret,action=op))
    assert action(manager,owner,pin,"disable").status_code==403
    assert action(second,owner,creds["pin"],"reset").status_code==403
    assert action(manager,user,pin,"rooms").status_code==403
    reset=action(manager,user,pin,"reset").json()
    assert client.get("/operations/board",headers=second).status_code==401
    fresh=login(client,creds["employee_code"],reset["pin"])
    assert action(manager,user,pin,"disable").status_code==200
    assert client.get("/operations/board",headers=fresh).status_code==401
