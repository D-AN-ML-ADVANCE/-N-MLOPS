"""No real provider requests, even with credentials present in the environment."""
from unittest.mock import Mock
from urllib.parse import parse_qs

import pytest

import main
import sms_delivery


def test_vietnamese_patient_flow(client):
    phone = "+84912345678"
    issued = client.post("/auth/request-otp", json={"phone": phone}).json()
    assert issued["delivery"] == "debug"
    payload = {"phone": phone, "code": issued["dev_code"]}
    auth = client.post("/auth/verify-otp", json=payload).json()
    assert auth["phone"] == phone and auth["verified"]
    assert client.post("/auth/verify-otp", json=payload).status_code == 400
    headers = {"Authorization": "Bearer " + auth["patient_token"]}
    visit = {"name": "Demo", "age": 28, "department": "general", "priority": "regular", "phone": phone}
    assert client.post("/patients", json={**visit, "phone": "0912345678"}, headers=headers).status_code == 403
    created = client.post("/patients", json=visit, headers=headers)
    assert created.status_code == 201
    assert client.get("/patients/by-phone/%2B84912345678", headers=headers).json()["id"] == created.json()["id"]
    assert client.post("/patients", json=visit, headers=headers).status_code == 409


def test_same_destination_throttled(client):
    assert client.post("/auth/request-otp", json={"phone": "+919000004321"}).status_code == 200
    assert client.post("/auth/request-otp", json={"phone": "9000004321"}).status_code == 429


@pytest.mark.parametrize("accepted", [True, False])
def test_sms_gate(client, monkeypatch, accepted):
    monkeypatch.setattr(main, "OTP_DEBUG", False)
    gateway = Mock(return_value=accepted)
    monkeypatch.setattr(main, "send_sms", gateway)
    phone = "+8491234500" + str(int(accepted))
    response = client.post("/auth/request-otp", json={"phone": phone})
    target, code = gateway.call_args.args
    assert target == phone and code not in response.text
    assert response.status_code == (200 if accepted else 503)
    if accepted:
        assert response.json()["delivery"] == "sms" and response.json()["dev_code"] is None
    verified = client.post("/auth/verify-otp", json={"phone": phone, "code": code})
    assert verified.status_code == (200 if accepted else 400)


def test_options(client, monkeypatch):
    monkeypatch.setattr(main, "OTP_DEBUG", False)
    monkeypatch.setenv("TWILIO_AUTH_TOKEN", "")
    r = client.get("/auth/otp-options")
    assert r.headers["cache-control"] == "no-store"
    assert r.json() == {"debug": False, "prefixes": []}
    monkeypatch.setenv('OTP_SMS_PROVIDER', 'infobip')
    monkeypatch.setenv('INFOBIP_MODE', 'trial')
    monkeypatch.setattr(main, "sms_prefixes", lambda: ["+84"])
    assert client.get("/auth/otp-options").json() == {"debug": False, "prefixes": ["+84"], "sms_trial": True}


def test_gateway_transport(monkeypatch):
    monkeypatch.setenv('OTP_SMS_PROVIDER', 'twilio')  # isolated legacy adapter test only
    factory = Mock()
    monkeypatch.setattr(sms_delivery.http.client, "HTTPSConnection", factory)
    monkeypatch.setenv("TWILIO_ACCOUNT_SID", "AC" + "a" * 32)
    monkeypatch.setenv("TWILIO_AUTH_TOKEN", "not-a-real-key")
    monkeypatch.setenv("TWILIO_MESSAGING_SERVICE_SID", "MG" + "b" * 32)
    monkeypatch.setenv("OTP_SMS_PREFIXES", "+84")
    assert not sms_delivery.send_sms("9000000012", "123456")
    factory.assert_not_called()
    conn = factory.return_value
    response = conn.getresponse.return_value
    response.status = 201
    response.read.return_value = b'{"status":"queued","sid":"SM' + b'c' * 32 + b'"}'
    assert sms_delivery.send_sms("+84912345678", "123456")
    body = parse_qs(conn.request.call_args.args[2])
    assert body["To"] == ["+84912345678"] and "123456" in body["Body"][0]
    response.read.return_value = b'{}'
    assert not sms_delivery.send_sms("+84912345678", "123456")
    conn.request.side_effect = TimeoutError()
    assert not sms_delivery.send_sms("+84912345678", "123456")
