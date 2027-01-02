import json
import time

import pyotp
import pytest

import auth
import staff_mfa as mfa
from models.user import User


@pytest.fixture(autouse=True)
def clean(db, monkeypatch):
    db.query(mfa.Challenge).delete()
    db.commit()
    monkeypatch.setattr(mfa.sms_delivery, 'send_sms', lambda *_: pytest.fail('Unexpected SMS'))
    monkeypatch.setattr(mfa.resend_mail, 'staff_alert', lambda _: pytest.fail('Unexpected mail'))
    yield
    db.rollback()
    db.query(mfa.Challenge).delete()
    db.commit()


def login(client, code='ADM-001'):
    return client.post('/auth/staff-login', json={'employee_code': code, 'pin': '123456'})


def verify(client, key, otp, portal='admin'):
    return client.post('/auth/staff-verify', json={'portal': portal, 'challenge_id': key, 'otp': otp})


def setup(client, monkeypatch, **extra):
    secret = pyotp.random_base32()
    monkeypatch.setenv('STAFF_MFA_JSON', json.dumps({'ADM-001': {'totp': secret, **extra}}))
    response = login(client)
    assert response.status_code == 202
    data = response.json()
    assert set(data) == {'method', 'expires_in', 'challenge_id'} and data['method'] == 'totp'
    return data['challenge_id'], pyotp.TOTP(secret)


def test_totp_session_and_rotation(client, monkeypatch):
    alerts = []
    monkeypatch.setattr(mfa.resend_mail, 'staff_alert', lambda addr: alerts.append(addr) or True)
    key, gen = setup(client, monkeypatch, email='test@example.com')
    assert alerts == ['test@example.com']
    assert verify(client, key, gen.now(), 'hospital').status_code == 401
    malformed = verify(client, key, 'sensitive')
    assert malformed.status_code == 422 and 'sensitive' not in malformed.text
    result = verify(client, key, gen.now())
    assert result.status_code == 200
    headers = {'Authorization': 'Bearer ' + result.json()['access_token']}
    assert verify(client, key, gen.now()).status_code == 401
    assert client.get('/auth/accounts', headers=headers).status_code == 200
    monkeypatch.setenv('STAFF_MFA_JSON', json.dumps({'ADM-001': {'totp': gen.secret, 'version': 2}}))
    assert client.get('/auth/accounts', headers=headers).status_code == 401


def test_production_never_pin_only(client, monkeypatch):
    headers = {'Authorization': 'Bearer ' + login(client).json()['access_token']}
    monkeypatch.setattr(auth, 'IS_PRODUCTION', True)
    assert client.get('/auth/accounts', headers=headers).status_code == 401
    assert login(client).status_code == 503
    for cfg in ['bad', '{}', '{"ADM-001":{"totp":"bad"}}', '{"ADM-001":{"sms":"+12025550101"}}']:
        monkeypatch.setenv('STAFF_MFA_JSON', cfg)
        assert login(client).status_code == 503


def age(db, seconds):
    db.query(mfa.Challenge).update({'issued': mfa.Challenge.issued - seconds})
    db.commit()


def test_expiry_and_attempts(client, monkeypatch, db):
    key, gen = setup(client, monkeypatch)
    assert login(client).status_code == 429
    age(db, 301)
    assert verify(client, key, gen.now()).status_code == 401
    key = login(client).json()['challenge_id']
    for _ in range(4):
        wrong = str((int(gen.now()) + 1) % 1000000).zfill(6)
        assert verify(client, key, wrong).status_code == 401
    age(db, 61)
    replacement = login(client).json()['challenge_id']
    assert verify(client, key, gen.now()).status_code == 401
    assert verify(client, replacement, wrong).status_code == 401
    assert verify(client, replacement, gen.now()).status_code == 429
    age(db, 61)
    assert login(client).status_code == 429


def test_disabled_between_steps(client, monkeypatch, db):
    key, gen = setup(client, monkeypatch)
    user = db.query(User).filter_by(employee_code='ADM-001').one()
    user.is_active = False
    db.commit()
    try:
        assert verify(client, key, gen.now()).status_code == 401
    finally:
        user.is_active = True
        db.commit()


def test_sms_bound_to_staff_service(client, monkeypatch):
    phone = '+12025550101'
    monkeypatch.setenv('STAFF_MFA_JSON', json.dumps({'DR-101': {'sms': phone}, 'HOSP-001': {'sms': '+12025550102'}}))
    assert login(client, 'HOSP-001').status_code == 503
    calls = []
    monkeypatch.setattr(mfa, 'send_staff_sms', lambda dest, otp: calls.append((dest, otp)))
    result = login(client, 'DR-101').json()
    assert result['method'] == 'sms' and 'access_token' not in result
    dest, otp = calls.pop()
    assert dest == phone and otp not in str(result) and phone not in str(result)
    assert verify(client, result['challenge_id'], '000000', 'staff').status_code == 401
    assert verify(client, result['challenge_id'], otp, 'staff').status_code == 200
    assert verify(client, result['challenge_id'], otp, 'staff').status_code == 401


@pytest.mark.parametrize('provider', ['disabled', 'twilio', 'invalid'])
def test_failed_sms_no_downgrade(client, monkeypatch, provider):
    monkeypatch.setenv('STAFF_MFA_JSON', '{"DR-101":{"sms":"+12025550101"}}')
    monkeypatch.setenv('OTP_SMS_PROVIDER', provider)
    assert login(client, 'DR-101').status_code == 503


def test_staff_firebase_binding(client, monkeypatch):
    import main
    from fastapi import HTTPException
    phone = '+84912345678'
    monkeypatch.setenv('STAFF_MFA_JSON', json.dumps({'DR-101': {'firebase':phone}}))
    monkeypatch.setattr(main, 'firebase_web', lambda: None)
    assert login(client, 'DR-101').status_code == 503
    monkeypatch.setattr(main, 'firebase_web', lambda: {'prefixes':['+84'], 'apiKey':'public'})
    before = int(time.time())
    challenge = login(client, 'DR-101').json()
    assert challenge['firebase']['prefixes'] == ['+84'] and phone not in str(challenge)
    key = challenge['challenge_id']
    assert verify(client, key, '123456', 'staff').status_code == 401
    def check(number, token, *, not_before):
        assert number == phone and not_before >= before
        if token != 'a'*50:
            raise HTTPException(400, 'wrong phone')
    monkeypatch.setattr(mfa.firebase_phone, 'verify', check)
    def send(char):
        return client.post('/auth/staff-verify', json=dict(challenge_id=key,portal='staff',id_token=char*50))
    assert send('b').status_code == 401
    assert send('a').status_code == 200
    assert send('a').status_code == 401


@pytest.mark.parametrize('portal,code', [('staff', 'DR-101'), ('hospital', 'HOSP-001'), ('admin', 'ADM-001')])
def test_registered_work_email_never_changes_destination(client, monkeypatch, portal, code):
    alerts = []
    monkeypatch.setattr(mfa.resend_mail, 'staff_alert', lambda addr: alerts.append(addr) or True)
    secret = pyotp.random_base32()
    monkeypatch.setenv('STAFF_MFA_JSON', json.dumps({code: {'totp': secret, 'email': 'bound@example.org'}}))
    credentials = dict(employee_code=code, portal=portal, pin='123456')
    def attempt(email):
        return client.post('/auth/staff-login', json={**credentials, 'email': email})
    assert attempt('different@example.org').status_code == 401
    assert not alerts
    response = attempt(' Bound@example.org ')
    assert response.status_code == 202 and 'access_token' not in response.json()
    assert alerts == ['bound@example.org']
    assert verify(client, response.json()['challenge_id'], pyotp.TOTP(secret).now(), portal).status_code == 200
