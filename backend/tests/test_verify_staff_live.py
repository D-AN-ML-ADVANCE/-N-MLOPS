import argparse

import auth
import pytest
import staff_mfa
import verify_staff_live as live
from cryptography.fernet import Fernet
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


def test_retired_sms_cannot_authenticate(client, db, monkeypatch):
    code = 'E-SMS-01'
    user = User(employee_code=code, role='staff', name='QA', pin_hash=auth.hash_pin('123456'))
    db.add(user)
    db.commit()
    phone = '+84912345678'
    monkeypatch.setenv('STAFF_MFA_STORE', 'database')
    monkeypatch.setenv('STAFF_MFA_KEY', Fernet.generate_key().decode())
    import pytest
    from fastapi import HTTPException
    with pytest.raises(HTTPException) as error:
        staff_mfa.send_staff_sms(phone, '123456')
    assert error.value.status_code == 503
    assert client.post('/auth/staff-login', json=dict(employee_code=code, pin='123456', portal='staff')).status_code == 503


def test_existing_bindings_keep_their_digest(monkeypatch):
    import hashlib
    import hmac

    from pg_otp import digest

    monkeypatch.setattr(auth, '_SECRET', 'fixture')
    for parts in [('enroll:totp:fixture',), ('email', 'fixture@example.org')]:
        legacy = hmac.new(b'fixture', '\0'.join(parts).encode(), hashlib.sha256)
        assert digest(*parts) == legacy.hexdigest()
