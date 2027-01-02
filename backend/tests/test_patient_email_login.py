from unittest.mock import Mock

import main
import pytest
from conftest import patient_headers

START = '/auth/email/login/request'
CHECK = '/auth/email/login/verify'
LINK = '/auth/email/request'
CONFIRM = '/auth/email/verify'


@pytest.fixture
def linked(client, monkeypatch, request):
    phone = '+8491222200' + request.param
    email = 'person@example.org'
    owner = patient_headers(client, phone)
    monkeypatch.setattr(main, 'OTP_DEBUG', False)
    monkeypatch.setattr(main.resend_mail, 'enabled', lambda: True)
    send = Mock(return_value=True)
    monkeypatch.setattr(main.resend_mail, 'send', send)
    monkeypatch.setattr(main, 'send_sms', Mock(side_effect=AssertionError('no automatic SMS')))
    assert client.post(LINK, headers=owner, json=dict(email=email)).status_code == 200
    code = send.call_args.args[1]
    assert client.post(CONFIRM, headers=owner, json=dict(email=email, code=code)).status_code == 200
    send.reset_mock()
    return dict(phone=phone, email=email), send, code


@pytest.mark.parametrize('linked', ['1'], indirect=True)
def test_email_login(client, linked):
    pair, send, link_code = linked
    assert client.post(CHECK, json=dict(pair, code=link_code)).status_code == 400
    wrong = dict(pair, email='someone@example.org')
    unlinked = client.post(START, json=wrong)
    assert unlinked.status_code == 200 and not send.called
    assert client.post(START, json=wrong).status_code == 429
    issued = client.post(START, json=pair)
    assert issued.json() == unlinked.json() and issued.status_code == 200
    assert client.post(START, json=pair).status_code == 429
    assert send.call_count == 1 and send.call_args.args[0] == pair['email']
    code = send.call_args.args[1]
    assert code not in issued.text
    proof = dict(pair, code=code)
    assert client.post(CHECK, json=dict(wrong, code=code)).status_code == 400
    assert client.post(CHECK, json=dict(proof, phone='+84912222888')).status_code == 400
    assert client.post(CHECK, json=dict(proof, code='000000')).status_code == 400
    assert client.post('/auth/verify-otp', json=dict(phone=pair['phone'], code=code)).status_code == 400
    session = client.post(CHECK, json=proof).json()
    assert session['verified'] and session['phone'] == pair['phone']
    assert client.post(CHECK, json=proof).status_code == 400
    headers = {'Authorization': 'Bearer ' + session['patient_token']}
    assert client.post(LINK, headers=headers, json=wrong).status_code == 403


@pytest.mark.parametrize('linked', ['2'], indirect=True)
def test_mail_failure_never_issues_session(client, linked):
    pair, send, _ = linked
    send.return_value = False
    assert client.post(START, json=pair).status_code == 503
    assert client.post(CHECK, json=dict(pair, code=send.call_args.args[1])).status_code == 400


@pytest.mark.parametrize('linked', ['3'], indirect=True)
def test_link_rotation_invalidates_pending_code(client, linked, db):
    pair, send, _ = linked
    assert client.post(START, json=pair).status_code == 200
    row = db.get(main.pg_otp.PatientEmailLink, main._email_key(pair['phone']))
    row.generation = 'new-generation'
    db.commit()
    assert client.post(CHECK, json=dict(pair, code=send.call_args.args[1])).status_code == 400
