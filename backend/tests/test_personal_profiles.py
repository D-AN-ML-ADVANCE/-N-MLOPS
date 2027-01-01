import io
import json
import time

import auth
import main
import pyotp
import pytest
import staff_mfa
from personal_profiles import PersonalProfile
from phone_numbers import mailbox_owner
from PIL import Image


@pytest.fixture(autouse=True)
def setup(db, monkeypatch):
    monkeypatch.setattr(main, 'OTP_DEBUG', False)
    monkeypatch.setenv('PATIENT_MAILBOX_KEY', 'x' * 40)
    monkeypatch.setattr(main.resend_mail, 'enabled', lambda: True)
    sent = {}
    monkeypatch.setattr(main.resend_mail, 'send', lambda email, code: not sent.update({email: code}))
    monkeypatch.setattr(main.resend_mail, 'staff_alert', lambda *_: True)
    yield sent
    db.rollback()
    db.query(PersonalProfile).delete()
    db.query(staff_mfa.Challenge).delete()
    db.commit()


def bearer(token):
    return {'Authorization': 'Bearer ' + token}


def patient(email):
    owner = mailbox_owner(email)
    return bearer(auth.create_token(kind='patient', subject=owner, phone=owner))


def test_self_only_crud(client):
    a, b = patient('a@example.org'), patient('b@example.org')
    data = dict(version=0, display_name='Hà', address='Hà Nội', birth_date='2000-01-02')
    for extra in [dict(role='admin'), dict(email='x@example.org'), dict(birth_date='2999-01-01')]:
        assert client.put('/profile/me', headers=a, json=data | extra).status_code == 422
    for field in ('email', 'photo'):
        assert client.delete(f'/profile/{field}?version=0', headers=a).status_code == 409
    assert client.delete('/profile/me?version=999999999999999999999', headers=a).status_code == 409
    res = client.put('/profile/me', headers=a, json=data)
    assert res.status_code == 200 and res.json()['role'] == 'patient'
    ver = res.json()['version']
    assert client.put('/profile/me', headers=a, json=data).status_code == 409
    assert client.get('/profile/me', headers=b).json()['display_name'] == ''
    assert client.delete(f'/profile/me?version={ver}', headers=b).status_code == 409
    assert client.get('/profile/me', headers=a).json()['display_name'] == 'Hà'
    assert client.delete(f'/profile/me?version={ver}', headers=a).json()['version'] == 0
    assert client.get('/profile/me', headers={'Authorization': ''}).status_code == 401


def test_photo(client):
    a, b = patient('a@example.org'), patient('b@example.org')
    image = io.BytesIO()
    Image.effect_noise((512, 512), 50).save(image, format='PNG')
    assert len(image.getvalue()) > 65536
    headers = a | {'Content-Type': 'image/png'}
    response = client.put('/api/profile/photo?version=0', content=image.getvalue(), headers=headers)
    assert response.status_code == 200 and response.json()['has_photo']
    v = response.json()['version']
    assert client.get('/profile/photo', headers=b).status_code == 404
    read = client.get('/profile/photo', headers=a)
    assert read.content.startswith(bytes.fromhex('ffd8')) and 'no-store' in read.headers['cache-control']
    assert client.put('/profile/me', headers=headers, content=image.getvalue()).status_code == 413
    assert client.delete(f'/profile/photo?version={v}', headers=a).status_code == 200
    assert client.get('/profile/photo', headers=a).status_code == 404


def test_patient_mail_session_bound(client, setup):
    email = 'patient@example.org'
    headers = patient(email)
    body = dict(email=email, version=0)
    assert client.post('/profile/email/request', json=body | dict(email='wrong@example.org'), headers=headers).status_code == 422
    assert not setup
    assert client.post('/profile/email/request', json=body, headers=headers).status_code == 200
    body['code'] = setup[email]
    assert client.post('/profile/email/verify', json=body, headers=patient(email)).status_code == 400
    assert client.post('/profile/email/verify', json=body, headers=headers).json()['email'] == email


@pytest.mark.parametrize('role,code', [('staff','DR-101'),('admin','ADM-001'),('hospital','HOSP-001')])
def test_otp_to_totp(client, db, setup, monkeypatch, role, code):
    secret = pyotp.random_base32()
    monkeypatch.setenv('STAFF_MFA_JSON', json.dumps({code: {'totp': secret}}))
    email = role + '@example.org'
    login = dict(portal=role, employee_code=code, email=email)
    resp = client.post('/auth/staff-email/request', json=login | dict(email='nobody@example.org'))
    assert resp.status_code == 200 and not setup
    first = client.post('/auth/staff-login', json=dict(portal=role, employee_code=code, pin='123456'))
    assert first.status_code == 202
    proof = dict(challenge_id=first.json()['challenge_id'], portal=role, otp=pyotp.TOTP(secret).now())
    session = client.post('/auth/staff-verify', json=proof)
    headers = bearer(session.json()['access_token'])
    reg = dict(email=email, version=0)
    assert client.post('/profile/email/request', headers=headers, json=reg).status_code == 200
    reg['code'] = setup.pop(email)
    assert client.post('/auth/staff-email/verify', json=login | dict(code=reg['code'])).status_code == 400
    result = client.post('/profile/email/verify', headers=headers, json=reg)
    assert result.status_code == 200 and result.json()['email'] == email
    assert email.encode() not in db.query(PersonalProfile).one().email_sealed
    db.query(staff_mfa.Challenge).update({'issued': int(time.time())-90, 'last_step': 0})
    db.commit()
    assert client.post('/auth/staff-email/request', json=login).status_code == 200
    login['code'] = setup.pop(email)
    assert client.post('/auth/staff-email/verify', json=login | dict(portal='hospital' if role=='admin' else 'admin')).status_code == 400
    second = client.post('/auth/staff-email/verify', json=login)
    assert second.status_code == 202 and 'access_token' not in second.json()
    assert client.post('/auth/staff-email/verify', json=login).status_code == 400
    proof.update(challenge_id=second.json()['challenge_id'], otp=pyotp.TOTP(secret).now())
    assert client.post('/auth/staff-verify', json=proof).json()['role'] == role
    db.query(staff_mfa.Challenge).delete()
    db.commit()
    pin_login = dict(portal=role, employee_code=code, email=email, pin='123456')
    assert client.post('/auth/staff-login', json=pin_login).status_code == 202
    version = result.json()['version']
    assert client.delete(f'/profile/email?version={version}', headers=headers).json()['email'] is None
    assert client.post('/auth/staff-login', json=pin_login).status_code == 401
    assert client.post('/auth/staff-email/verify', json=login).status_code == 400
