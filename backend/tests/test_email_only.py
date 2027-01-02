import pytest
from unittest.mock import Mock
import main
from phone_numbers import mailbox_owner

BASE = '/auth/email/login/'


@pytest.fixture
def mail(client, monkeypatch):
    monkeypatch.setenv('PATIENT_EMAIL_ONLY','true')
    monkeypatch.setenv('PATIENT_MAILBOX_KEY','test-only-key-' * 4)
    monkeypatch.setattr(main, 'OTP_DEBUG', False)
    monkeypatch.setattr(main.resend_mail, 'enabled', lambda: True)
    send = Mock(return_value=True)
    monkeypatch.setattr(main.resend_mail,'send',send)
    return send


def test_new_mailbox(client, mail):
    email = 'first@example.org'
    assert client.post(BASE+'request', json={'email':email}).status_code == 200
    assert client.post(BASE+'request', json={'email':email}).status_code == 429
    proof = dict(email=email, code=mail.call_args.args[1])
    assert client.post(BASE+'verify', json=dict(proof,email='second@example.org')).status_code == 400
    session = client.post(BASE+'verify', json=proof).json()
    assert client.post(BASE+'verify', json=proof).status_code == 400
    assert session['phone'] == mailbox_owner(email) and session['phone'].startswith('em_')
    assert email not in str(session)
    headers = {'Authorization':'Bearer '+session['patient_token']}
    visit = dict(name='Fixture',age=24,department='general',phone=session['phone'])
    assert client.post('/patients',json=dict(visit,phone=mailbox_owner('second@example.org')),headers=headers).status_code == 403
    assert client.get('/patients/by-phone/9000000001').status_code == 410
    del visit['phone']
    response = client.post('/patients',json=visit,headers=headers)
    assert response.status_code == 201, response.text
    assert response.json()['phone'] == session['phone']
    assert client.get('/patients/mine/active',headers=headers).json()[0]['id']==response.json()['id']


def test_no_sms_or_link(client,mail):
    assert client.get('/auth/otp-options').json()==dict(debug=False,prefixes=[],email_only=True,email=True)
    assert client.post('/auth/request-otp',json={'phone':'9000000001'}).status_code == 410
    assert client.post(BASE+'request',json=dict(email='a@example.org',phone='9000000001')).status_code == 422
    assert client.post(BASE+'request',json=dict(email='bad')).status_code == 422
    assert client.post("/auth/verify-otp", json=dict(phone="9000000001", code="123456")).status_code == 410
    mail.assert_not_called()


def test_failure_does_not_activate(client,mail):
    mail.return_value=False
    data=dict(email='fail@example.org')
    assert client.post(BASE+'request',json=data).status_code == 503
    assert client.post(BASE+'verify',json=dict(data,code=mail.call_args.args[1])).status_code == 400
