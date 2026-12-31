"""Exercise Infobip OTP delivery through FastAPI without sending real SMS."""
import json
import re
from datetime import datetime, timezone
from unittest.mock import Mock

import pytest

import main
import sms_delivery

PHONE = "+84912345678"
OTHER = "+84912345679"
API_KEY = "test-infobip-key"


@pytest.fixture
def https(monkeypatch):
    monkeypatch.setattr(main, "OTP_DEBUG", False)
    monkeypatch.setattr(main, "OTP_STORE", main.OtpStore())
    monkeypatch.setenv("OTP_SMS_PROVIDER", "infobip")
    monkeypatch.setenv("INFOBIP_MODE", "trial")
    monkeypatch.setenv("INFOBIP_ALLOW_PAID", "0")
    monkeypatch.setenv("INFOBIP_API_KEY", API_KEY)
    monkeypatch.setenv("OTP_SMS_PREFIXES", "+84")
    monkeypatch.setenv("INFOBIP_TRIAL_TO", PHONE)
    monkeypatch.setenv("INFOBIP_TRIAL_UNTIL", "2099-01-01")
    factory = Mock()
    monkeypatch.setattr(sms_delivery.http.client, "HTTPSConnection", factory)
    response = factory.return_value.getresponse.return_value
    response.status = 200
    response.read.return_value = receipt()
    return factory


@pytest.fixture
def quota(https, monkeypatch):
    monkeypatch.setenv('INFOBIP_TRIAL_UNTIL', 'quota')
    monkeypatch.setattr(sms_delivery.infobip_trial, '_quota_until', 0.0)
    monkeypatch.setattr(sms_delivery.infobip_trial, '_quota_ok', False)
    return dict(freeMessages={'sms': 13}, balance=0, allowedMinus=0, monthlyLimit=0)


def test_quota_mode(client, https, quota):
    conn = https.return_value
    raw = json.dumps(quota).encode()
    conn.getresponse.return_value.read.side_effect = [raw, raw, receipt()]
    for _ in range(2):
        assert client.get('/auth/otp-options').json()['prefixes'] == ['+84']
    assert client.post('/auth/request-otp', json={'phone': OTHER}).status_code == 503
    assert client.post('/auth/request-otp', json={'phone': PHONE}).status_code == 200
    assert [c.args[:2] for c in conn.request.call_args_list] == [
        ('GET', '/account/1/total-balance'), ('GET', '/account/1/total-balance'), ('POST', '/sms/3/messages')]


@pytest.mark.parametrize('change', [dict(freeMessages={'sms': 0}), dict(freeMessages={'sms': True}),
    dict(freeMessages={'voice': 15}), dict(balance=1), dict(monthlyLimit=1), dict(allowedMinus=1),
    dict(balance=None), None])
def test_quota_rechecked_before_send(client, https, quota, change):
    conn = https.return_value
    conn.getresponse.return_value.read.side_effect = [json.dumps(quota).encode(),
        json.dumps({**quota, **change}).encode() if change else TimeoutError()]
    assert client.get('/auth/otp-options').json()['prefixes'] == ['+84']
    assert client.post('/auth/request-otp', json={'phone': PHONE}).status_code == 503
    assert client.get('/auth/otp-options').json()['prefixes'] == []
    assert [c.args[0] for c in conn.request.call_args_list] == ['GET', 'GET']


def test_default_route_and_expiry(https, monkeypatch):
    monkeypatch.delenv('OTP_SMS_PROVIDER')
    monkeypatch.setenv('TWILIO_ACCOUNT_SID', 'AC' + 'a' * 32)
    assert sms_delivery.provider() == 'infobip'
    assert sms_delivery.sms_prefixes() == ['+84']
    monkeypatch.setenv('INFOBIP_TRIAL_UNTIL', '2000-01-01')
    assert sms_delivery.sms_prefixes() == []
    assert not sms_delivery.send_sms(PHONE, '123456')
    https.assert_not_called()
    monkeypatch.delenv('INFOBIP_API_KEY')
    assert sms_delivery.provider() == 'infobip'
    assert sms_delivery.sms_prefixes() == []
    assert not sms_delivery.send_sms(PHONE, '123456')
    https.assert_not_called()


def receipt(**changes):
    item = {
        "destination": PHONE[1:],
        "messageId": "test-message-id",
        "status": {"groupName": "PENDING", "name": "PENDING_ACCEPTED"},
        **changes,
    }
    return json.dumps({"messages": [item]}).encode()


def sent_code(https):
    https.assert_called_once()
    assert https.call_args.args[0] == "api.infobip.com"
    conn = https.return_value
    conn.request.assert_called_once()
    method, path, body, headers = conn.request.call_args.args
    assert (method, path) == ("POST", "/sms/3/messages")
    assert headers["Authorization"] == f"App {API_KEY}"
    assert headers["Content-Type"] == "application/json"
    message, = json.loads(body)["messages"]
    assert message["destinations"] == [{"to": PHONE[1:]}]
    code, = re.findall(r"\b[0-9]{6}\b", message["content"]["text"])
    return code


def test_accepted_once_and_replay_blocked(client, https):
    issued = client.post("/auth/request-otp", json={"phone": PHONE})
    assert issued.status_code == 200
    assert issued.json()["delivery"] == "sms"
    assert issued.json()["dev_code"] is None
    code = sent_code(https)
    assert code not in issued.text
    assert client.post("/auth/request-otp", json={"phone": PHONE}).status_code == 429
    payload = {"phone": PHONE, "code": code}
    verified = client.post("/auth/verify-otp", json=payload)
    assert verified.status_code == 200
    assert verified.json()["verified"] and verified.json()["phone"] == PHONE
    assert verified.json()["patient_token"]
    assert client.post("/auth/verify-otp", json=payload).status_code == 400
    https.assert_called_once()
    https.return_value.request.assert_called_once()


@pytest.mark.parametrize("failure", ["rejected", "wrong_recipient", "missing_id", "timeout"])
def test_failed_delivery_never_activates_code_or_resends(client, https, failure):
    getresponse = https.return_value.getresponse
    if failure == "timeout":
        getresponse.side_effect = TimeoutError()
    elif failure == "rejected":
        getresponse.return_value.read.return_value = receipt(
            status={"groupName": "REJECTED", "name": "REJECTED_DESTINATION"}
        )
    elif failure == "wrong_recipient":
        getresponse.return_value.read.return_value = receipt(destination=OTHER[1:])
    else:
        getresponse.return_value.read.return_value = receipt(messageId="")

    issued = client.post("/auth/request-otp", json={"phone": PHONE})
    assert issued.status_code == 503
    code = sent_code(https)
    assert code not in issued.text
    assert client.post("/auth/request-otp", json={"phone": PHONE}).status_code == 429
    payload = {"phone": PHONE, "code": code}
    assert client.post("/auth/verify-otp", json=payload).status_code == 400
    https.assert_called_once()
    https.return_value.request.assert_called_once()


def test_unlisted_trial_number_skips_transport(client, https):
    assert client.get('/auth/otp-options').json()['sms_trial'] is True
    for _ in range(2):
        reply = client.post('/auth/request-otp', json={'phone': OTHER})
        assert reply.status_code == 503 and reply.json()['detail'] == 'SMS_TRIAL_RESTRICTED'
        assert 'retry-after' not in reply.headers and OTHER not in reply.text
    https.assert_not_called()


@pytest.mark.parametrize('live', [False, True])
def test_two_vn_numbers_independent(client, https, monkeypatch, live):
    if live:
        monkeypatch.setenv('INFOBIP_MODE', 'live')
        monkeypatch.setenv('INFOBIP_ALLOW_PAID', '1')
        monkeypatch.setenv('INFOBIP_SENDER', 'QueueLess')
        monkeypatch.delenv('INFOBIP_TRIAL_UNTIL')
        monkeypatch.delenv('INFOBIP_TRIAL_TO')
    else:
        monkeypatch.setenv('INFOBIP_TRIAL_TO', PHONE + ', ' + OTHER)
    options = client.get('/auth/otp-options').json()
    assert options['prefixes'] == ['+84'] and bool(options.get('sms_trial')) != live
    conn = https.return_value
    for number in (PHONE, OTHER):
        conn.getresponse.return_value.read.return_value = receipt(destination=number[1:])
        assert client.post('/auth/request-otp', json={'phone': number}).status_code == 200
        msg = json.loads(conn.request.call_args.args[2])['messages'][0]
        assert msg['sender'] == ('QueueLess' if live else 'ServiceSMS')
        assert msg['destinations'] == [{'to': number[1:]}]
        code = re.search(r'[0-9]{6}', msg['content']['text'])[0]
        if live:
            assert msg['content']['text'] == (
                f'QueueLess: Ma OTP dang nhap ung dung QueueLess la {code}. Khong chia se ma nay.')
        assert client.post('/auth/verify-otp', json={'phone': number, 'code': code}).status_code == 200
    assert conn.request.call_count == 2
    assert not sms_delivery.send_sms('+919000004321', '123456')
    assert conn.request.call_count == 2


@pytest.mark.parametrize('key,value', [('MODE','wrong'), ('SENDER','ServiceSMS'), ('SENDER',''),
    ('ALLOW_PAID','0'), ('TRIAL_TO', PHONE), ('TRIAL_UNTIL','quota')])
def test_no_accidental_live_sms(https, monkeypatch, key, value):
    for k,v in dict(MODE='live', SENDER='QueueLess', ALLOW_PAID='1', TRIAL_TO='', TRIAL_UNTIL='').items():
        monkeypatch.setenv('INFOBIP_' + k, v)
    monkeypatch.setenv('INFOBIP_' + key, value)
    assert not sms_delivery.send_sms(OTHER, '123456')
    https.assert_not_called()


def test_trial_stop_date_is_exclusive(client, https, monkeypatch):
    monkeypatch.setenv("INFOBIP_TRIAL_UNTIL", datetime.now(timezone.utc).date().isoformat())
    assert client.post("/auth/request-otp", json={"phone": PHONE}).status_code == 503
    https.assert_not_called()


@pytest.mark.parametrize('setting,value', [
    ('OTP_SMS_PROVIDER', 'invalid'), ('INFOBIP_API_KEY', ''),
    ('INFOBIP_TRIAL_TO', '*'), ('INFOBIP_TRIAL_UNTIL', 'invalid'),
    ('OTP_SMS_PREFIXES', '+91'),
])
def test_no_fallback_or_exposure(client, https, monkeypatch, setting, value):
    monkeypatch.setenv('TWILIO_ACCOUNT_SID', 'AC' + 'a' * 32)
    monkeypatch.setenv('TWILIO_AUTH_TOKEN', 'not-real')
    monkeypatch.setenv('TWILIO_VERIFY_SERVICE_SID', 'VA' + 'b' * 32)
    options = client.get('/auth/otp-options')
    assert options.json()['prefixes'] == ['+84']
    assert PHONE not in options.text and API_KEY not in options.text
    monkeypatch.setenv(setting, value)
    assert client.get('/auth/otp-options').json()['prefixes'] == []
    assert client.post('/auth/request-otp', json={'phone': PHONE}).status_code == 503
    https.assert_not_called()
