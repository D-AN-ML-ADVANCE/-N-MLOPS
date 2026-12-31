from concurrent.futures import ThreadPoolExecutor
import secrets

import pytest
from fastapi import HTTPException


def test_shared_otp(db_session, monkeypatch):
    import main
    import pg_otp
    import verify_sdk
    one, two = main.otp_store('sms'), main.otp_store('sms')
    assert isinstance(one, pg_otp.PgOtpStore)
    phone = '9000000049'
    challenge, _ = one.issue(phone, False)
    assert two.issue(phone, False)[0] is None
    assert one.accept(phone, challenge, None)
    assert not two.accept(phone, challenge, None)
    stored = db_session.query(pg_otp.Challenge).one()
    assert len(stored.proof) == 64 and stored.proof != challenge.code
    def race(store):
        try:
            store.verify(phone, challenge.code)
            return 200
        except HTTPException as exc:
            return exc.status_code
    with ThreadPoolExecutor(2) as pool:
        assert sorted(pool.map(race, [one,two])) == [200,400]
    managed, _ = two.issue(phone, True)
    assert one.accept(phone, managed, 'VE123')
    def fail(*args):
        raise HTTPException(503, 'provider unavailable')
    monkeypatch.setattr(verify_sdk, 'check', fail)
    with pytest.raises(HTTPException) as caught:
        two.verify(phone, '123456')
    assert caught.value.status_code == 503
    monkeypatch.setattr(verify_sdk, 'check', lambda *args: None)
    one.verify(phone, '123456')
    with pytest.raises(HTTPException):
        two.verify(phone, '123456')


@pytest.mark.parametrize('scope', ['email', 'email-login'])
def test_shared_email_attempt_limit(db_session, scope):
    import main
    phone, email = '9000000049', 'staff@example.com'
    one, two = main.otp_store(scope), main.otp_store(scope)
    challenge, _ = one.issue(phone, False, email)
    assert one.accept(phone, challenge, None)
    with pytest.raises(HTTPException):
        two.verify(phone, challenge.code, 'other@example.com')
    for i in range(5):
        with pytest.raises(HTTPException) as caught:
            (one,two)[i%2].verify(phone, '000000', email)
        assert caught.value.status_code == 400
    with pytest.raises(HTTPException) as caught:
        two.verify(phone, challenge.code, email)
    assert caught.value.status_code == 429


def test_shared_ip_limit(db_session):
    import pg_otp
    bucket = secrets.token_hex(16)
    def attempt(_):
        try:
            pg_otp.throttle(bucket, 4, 60)
            return 200
        except HTTPException as exc:
            return exc.status_code
    with ThreadPoolExecutor(8) as pool:
        assert sorted(pool.map(attempt, range(8))) == [200]*4 + [429]*4


def test_shared_pin_limit(db_session):
    import auth
    key = secrets.token_hex(8)
    def attempt(_):
        try:
            auth.check_login_rate_limit(key)
            auth.record_login_failure(key)
            return 200
        except HTTPException as exc:
            return exc.status_code
    with ThreadPoolExecutor(12) as pool:
        assert sorted(pool.map(attempt, range(12))) == [200]*8 + [429]*4
    auth.reset_login_attempts(key)
    assert attempt(0) == 200
