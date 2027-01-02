import json
import os
import secrets
import time

import auth
import main
import pyotp
import pytest
import staff_mfa as mfa
from cryptography.fernet import Fernet
from invitations import Invitation
from models.user import PortalAccess, User
from personal_profiles import PersonalProfile

PATH = '/auth/invitations'


@pytest.fixture
def invited_admin(client, db, monkeypatch):
    monkeypatch.setenv('STAFF_MFA_STORE', 'database')
    monkeypatch.setenv('STAFF_MFA_KEY', Fernet.generate_key().decode())
    monkeypatch.setattr(main, 'OTP_DEBUG', False)
    monkeypatch.setattr(main.resend_mail, 'enabled', lambda: True)
    mailbox = {}
    monkeypatch.setattr(main.resend_mail, 'send_invitation', lambda email, code, role: not mailbox.update(invite=code))
    monkeypatch.setattr(main.resend_mail, 'send', lambda email, code: not mailbox.update(otp=code))
    admin = db.query(User).filter_by(employee_code=os.environ['ADMIN_CODE']).one()
    entry = dict(totp=pyotp.random_base32())
    sealed = mfa.vault().encrypt(json.dumps(dict(entry=entry, id=admin.id, role='admin', code=admin.employee_code)).encode())
    db.add(mfa.Enrollment(user_id=admin.id, sealed=sealed.decode(), fingerprint=secrets.token_hex(32)))
    db.commit()
    tag = mfa.factor_for(admin.employee_code, 'admin', db, admin.id).tag
    token = auth.create_token(kind='staff', subject=str(admin.id), role='admin', factor_tag=tag)
    yield {'Authorization': 'Bearer ' + token}, mailbox
    db.rollback()
    ids = [u.id for u in db.query(User).filter_by(name='Invitation fixture')]
    for table in (mfa.Enrollment, Invitation, mfa.Challenge, PortalAccess, PersonalProfile):
        db.query(table).filter(table.user_id.in_(ids + [admin.id])).delete(synchronize_session=False)
    db.query(User).filter(User.id.in_(ids)).delete(synchronize_session=False)
    db.commit()


def body(role):
    return dict(name='Invitation fixture', email='invite-' + role + '@example.org', rooms=['P101'],
                role=role, admin_pin=os.environ['ADMIN_PIN'])


@pytest.mark.parametrize('role', ['staff', 'hospital'])
def test_activation(client, db, invited_admin, role):
    headers, box = invited_admin
    data = body(role)
    assert client.post(PATH, headers=headers, json=data | dict(role='admin')).status_code == 422
    assert client.post(PATH, headers=headers, json=data | dict(admin_pin='0000')).status_code == 403
    response = client.post(PATH, headers=headers, json=data)
    assert response.status_code == 200, response.text
    assert 'pin' not in response.json()
    target = dict(employee_code=box['invite'], email=data['email'])
    assert client.post(PATH, headers=headers, json=data).status_code == 409
    assert client.post(PATH+'/request', json=target | dict(email='other@example.org')).status_code == 200
    assert 'otp' not in box
    assert client.post(PATH+'/request', json=target).status_code == 200
    assert client.post(PATH+'/request', json=target).status_code == 429
    proof = target | dict(code=box['otp'])
    response = client.post(PATH+'/verify', json=proof)
    assert response.status_code == 200 and 'no-store' in response.headers['cache-control']
    assert client.post(PATH+'/verify', json=proof).status_code == 400
    setup = response.json()
    otp = pyotp.TOTP(setup['secret']).now()
    finish = dict(ticket=setup['ticket'], new_pin='91823450', otp=otp)
    assert client.post(PATH+'/activate', json=finish | dict(otp=str((int(otp)+1)%1000000).zfill(6))).status_code == 400
    assert client.post(PATH+'/activate', json=finish).json() == dict(activated=True, role=role)
    assert client.post(PATH+'/activate', json=finish).status_code == 400
    assert client.post('/auth/staff-login', json=target | dict(portal=role, pin=finish['new_pin'])).status_code == 202
    assert client.post('/auth/staff-email/request', json=target | dict(portal=role)).status_code == 200
    assert not db.query(Invitation).filter_by(mailbox=main.profile_email.digest('portal-mail', data['email'])).first()


@pytest.mark.parametrize('role', ['staff', 'hospital'])
def test_reset_locked_pin_preserves_database_authenticator(client, db, invited_admin, role, monkeypatch):
    headers, _ = invited_admin
    payload = body(role)
    del payload['email']
    code = 'QA-' + role.upper()
    old_pin = '71623980'
    user = User(employee_code=code, name=payload['name'], role=role, is_active=True, pin_hash=auth.hash_pin(old_pin))
    db.add(user)
    db.commit()
    uid = user.id
    reset_path = f'/auth/accounts/{uid}/action'
    reset_body = dict(action='reset', admin_pin=payload['admin_pin'])
    assert client.post(reset_path, headers=headers, json=reset_body).status_code == 409
    secret = pyotp.random_base32()
    record = dict(entry=dict(totp=secret), id=uid, role=role, code=code)
    sealed = mfa.vault().encrypt(json.dumps(record).encode())
    db.add(mfa.Enrollment(user_id=uid, sealed=sealed.decode(), fingerprint=secrets.token_hex(32)))
    db.commit()

    def login(pin):
        return client.post('/auth/staff-login', json=dict(employee_code=code, portal=role, pin=pin))

    for _ in range(auth.LOGIN_MAX_ATTEMPTS):
        auth.record_login_failure(code)
    assert login(old_pin).status_code == 429
    reset = client.post(reset_path, headers=headers, json=reset_body).json()
    monkeypatch.setenv(role.upper() + '_CODE', code)
    monkeypatch.setenv(role.upper() + '_PIN', old_pin)
    main.seed_portal_users()
    assert login(old_pin).status_code == 401
    challenge = login(reset['pin'])
    assert challenge.status_code == 202
    proof = dict(challenge_id=challenge.json()['challenge_id'], portal=role, otp=pyotp.TOTP(secret).now())
    assert client.post('/auth/staff-verify', json=proof).status_code == 200
    assert client.post('/auth/staff-verify', json=proof).status_code == 401


def test_resend_cancel(client, db, invited_admin, monkeypatch):
    headers, box = invited_admin
    data = body('staff')
    monkeypatch.setattr(main.resend_mail, 'send_invitation', lambda *_: False)
    assert client.post(PATH, headers=headers, json=data).status_code == 503
    directory = client.get('/auth/accounts', headers=headers).json()['accounts']
    row = next(r for r in directory if r['name'] == data['name'])
    assert row['pending'] and not row['is_active']
    url = PATH + '/' + str(row['id'])
    action = dict(admin_pin=data['admin_pin'])
    assert client.post(url+'/resend', headers=headers, json=action).status_code == 429
    db.get(Invitation, row['id']).issued = int(time.time()) - 61
    db.commit()
    monkeypatch.setattr(main.resend_mail, 'send_invitation', lambda *_: True)
    assert client.post(url+'/resend', headers=headers, json=action).status_code == 200
    target = dict(employee_code=row['employee_code'], email=data['email'])
    assert client.post(PATH+'/request', json=target).status_code == 200
    assert client.post(url+'/cancel', headers=headers, json=action).status_code == 200
    assert client.post(PATH+'/verify', json=target | dict(code=box['otp'])).status_code == 400
    assert not db.get(User, row['id']).is_active


@pytest.mark.parametrize('role', ['staff', 'hospital'])
@pytest.mark.parametrize('parallel_pin', [False, True])
def test_self_setup(client, db, invited_admin, role, monkeypatch, parallel_pin):
    headers, box = invited_admin
    data = body(role)
    email = data.pop('email').replace('invite-', 'setup-')
    created = client.post('/auth/accounts', headers=headers, json=data).json()
    code = created['employee_code']
    user = db.query(User).filter_by(employee_code=code).one()
    path = f'{PATH}/{user.id}/setup'
    confirm = dict(admin_pin=data['admin_pin'])
    assert client.post(path, json=confirm).status_code == 401
    assert client.post(path, headers=headers, json={'admin_pin': '0000'}).status_code == 403
    def issue():
        r = client.post(path, headers=headers, json=confirm)
        assert r.status_code == 200 and 'no-store' in r.headers['cache-control']
        return r.json()['activation_key']
    assert not user.is_active and 'pin' not in created
    old = created['activation_key']
    assert len(old) == 24
    token = issue()
    target = dict(employee_code=code, email=email, activation_key=token)
    assert client.post(PATH+'/request', json=target | dict(activation_key=old, email='stale@example.org')).status_code == 400
    assert not box
    assert client.post(PATH+'/request', json=target).status_code == 200
    proof = target | dict(code=box['otp'])
    assert client.post(PATH+'/verify', json=proof | dict(email='wrong@example.org')).status_code == 400
    setup = client.post(PATH+'/verify', json=proof).json()
    assert client.post(path, headers=headers, json=confirm).status_code == 409
    finish = dict(ticket=setup['ticket'], new_pin='91823450', otp=pyotp.TOTP(setup['secret']).now())
    assert client.post(PATH+'/activate', json=finish).status_code == 200
    assert client.post(path, headers=headers, json=confirm).status_code == 409
    login = dict(employee_code=code, portal=role, email=email)
    assert client.post('/auth/staff-login', json=login | dict(pin='00000000')).status_code == 401
    assert client.post('/auth/staff-login', json=login | dict(pin=finish['new_pin'])).status_code == 202
    uid = user.id
    reset = client.post(f'/auth/accounts/{uid}/action', headers=headers, json=confirm | dict(action='reset'))
    assert reset.status_code == 200
    assert client.post('/auth/staff-login', json=login | dict(pin=finish['new_pin'])).status_code == 401
    box.clear()
    assert client.post('/auth/staff-email/request', json=login).status_code == 200
    proof = login | dict(code=box['otp'])
    verify = '/auth/staff-email/verify'
    if parallel_pin:
        # A second tab starts PIN login after email identity lookup but before
        # OTP consumption. The email flow must not burn the code on a 429.
        db.query(mfa.Challenge).filter_by(user_id=uid).update({'issued': mfa.Challenge.issued - 61})
        db.commit()
        store = main.pg_otp.PgOtpStore if db.bind.dialect.name == 'postgresql' else main.OtpStore
        original = store.verify

        def interleave(self, *args, **kwargs):
            monkeypatch.setattr(store, 'verify', original)
            second = client.post('/auth/staff-login', json=login | dict(pin=reset.json()['pin']))
            assert second.status_code == 202
            return original(self, *args, **kwargs)

        monkeypatch.setattr(store, 'verify', interleave)
    blocked = client.post(verify, json=proof)
    assert blocked.status_code == 429 and 0 < int(blocked.headers['retry-after']) <= 60
    db.query(mfa.Challenge).filter_by(user_id=uid).update({'issued': mfa.Challenge.issued - 61})
    db.commit()
    assert client.post(verify, json=proof).status_code == 202
    assert client.post(verify, json=proof).status_code == 400
