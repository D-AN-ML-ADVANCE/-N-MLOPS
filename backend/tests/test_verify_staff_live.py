import argparse
import json
from unittest.mock import patch

import pytest
from cryptography.fernet import Fernet
import re

import enroll_staff
import staff_mfa
import verify_staff_live as live
from models.user import User


@pytest.mark.parametrize('url', ['http://example.com', 'https://x:y@example.com', 'https://example.com?x=1'])
def test_secure_transport(url):
    with pytest.raises(argparse.ArgumentTypeError):
        live.endpoint(url)


def test_consent_before_sending(monkeypatch):
    monkeypatch.setattr('builtins.input', lambda _: 'NO')
    monkeypatch.setattr(live, 'request', lambda *a: pytest.fail('unexpected network'))
    assert live.main(['https://example.com','--portal','staff','--method','sms']) == 1


def test_cli_requires_receipt(monkeypatch, capsys):
    def run(received):
        prompts = iter(['SEND', received])
        private = iter(['DR-101', '123456', '654321'])
        monkeypatch.setattr('builtins.input', lambda _: next(prompts))
        monkeypatch.setattr(live, 'getpass', lambda _: next(private))
        answers = iter([{'challenge_id':'a'*64, 'method':'sms'},
                        {'role':'staff','employee_code':'DR-101','token_type':'bearer','access_token':'abc.def.ghi'},
                        {'role':'staff','key_id':'DR-101','effective_rooms':[]}])
        monkeypatch.setattr(live, 'request', lambda *a, **kwargs: next(answers))
        return live.main(['https://example.com','--portal','staff','--method','sms'])
    assert run('NO') == 1
    assert run('RECEIVED') == 0
    output = capsys.readouterr().out
    assert not any(s in output for s in ['123456','654321','abc.def.ghi','DR-101'])


def test_enroll_sms_sdk(client, db, monkeypatch):
    code = 'E-SMS-01'
    user = User(employee_code=code, role='staff', name='QA', pin_hash=enroll_staff.auth.hash_pin('123456'))
    db.add(user)
    db.commit()
    phone = '+84912345678'
    for name, value in dict(STAFF_MFA_STORE='database', STAFF_MFA_KEY=Fernet.generate_key().decode(),
                            OTP_SMS_PROVIDER='infobip', INFOBIP_API_KEY='dummy', INFOBIP_TRIAL_TO=phone,
                            INFOBIP_TRIAL_UNTIL='2099-01-01', OTP_SMS_PREFIXES='+84').items():
        monkeypatch.setenv(name, value)
    mailbox = []
    monkeypatch.setattr(enroll_staff.resend_mail, 'send', lambda addr, otp: mailbox.append(otp) or True)
    monkeypatch.setattr(enroll_staff.resend_mail, 'staff_alert', lambda addr: True)
    login = dict(employee_code=code, pin='123456', portal='staff')
    assert client.post('/auth/staff-login', json=login).status_code == 503
    with patch('infobip_trial.http.client.HTTPSConnection') as http:
        response = http.return_value.getresponse.return_value
        response.status = 200
        response.read.return_value = json.dumps({'messages':[dict(destination=phone[1:],messageId='qa',
            status={'groupName':'PENDING','name':'PENDING_ACCEPTED'})]}).encode()
        def sms():
            assert http.call_args.args[0] == 'api.infobip.com'
            method, path, body, _ = http.return_value.request.call_args.args
            assert method == 'POST' and path == '/sms/3/messages'
            return re.search(r'[0-9]{6}', json.loads(body)['messages'][0]['content']['text']).group()
        enroll_staff.enroll(code, 'sms', phone, 'qa@example.com', lambda p: mailbox.pop() if 'Email' in p else sms())
        record = db.get(staff_mfa.Enrollment, user.id)
        assert 'qa@example.com' not in record.sealed and phone not in record.sealed
        start = client.post('/auth/staff-login', json=login)
        assert start.status_code == 202 and start.json()['method'] == 'sms'
        proof = dict(challenge_id=start.json()['challenge_id'], otp=sms(), portal='staff')
        result = client.post('/auth/staff-verify', json=proof)
        assert result.status_code == 200 and http.call_count == 2
    monkeypatch.setenv('STAFF_MFA_KEY', Fernet.generate_key().decode())
    assert client.post('/auth/staff-login', json=login).status_code == 503
    headers = {'Authorization': 'Bearer '+result.json()['access_token']}
    assert client.get('/auth/map-access', headers=headers).status_code == 401
