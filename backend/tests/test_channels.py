"""Public channel contracts with outbound providers replaced at their boundary."""

from unittest.mock import Mock

import main
import pytest
from conftest import patient_headers
from fastapi import HTTPException


@pytest.fixture
def channels(monkeypatch):
    monkeypatch.setattr(main, "OTP_DEBUG", False)
    monkeypatch.setenv("FIREBASE_PROJECT_ID", "example")
    monkeypatch.setenv("FIREBASE_WEB_APP_ID", "web-id")
    monkeypatch.setenv("FIREBASE_WEB_API_KEY", "web-key")
    monkeypatch.setattr(main.firebase_phone, "prefixes", lambda: ["+84"])
    monkeypatch.setattr(main.whatsapp_cloud, "prefixes", lambda: ["+84"])
    monkeypatch.setattr(main.resend_mail, "enabled", lambda: True)


def test_options_and_firebase_session(client, channels, monkeypatch):
    opts = client.get("/auth/otp-options").json()
    assert opts["email"] and opts["whatsapp"] == opts["firebase"]["prefixes"] == ["+84"]
    assert opts["prefixes"] == []
    verify = Mock(side_effect=[HTTPException(400, "Rejected"), None])
    monkeypatch.setattr(main.firebase_phone, "verify", verify)
    payload = {"phone": "+84912345881", "id_token": "test" * 10}
    assert client.post("/auth/firebase", json=payload).status_code == 400
    response = client.post("/auth/firebase", json=payload).json()
    assert response["patient_token"] and response["phone"] == payload["phone"]
    verify.assert_called_with(payload["phone"], payload["id_token"])
    assert client.post("/auth/firebase", json=dict(payload, phone="9876543210")).status_code == 400
    assert verify.call_count == 2


@pytest.mark.parametrize("ok", [True, False])
def test_whatsapp_session(client, channels, monkeypatch, ok):
    send = Mock(return_value=ok)
    monkeypatch.setattr(main.whatsapp_cloud, "send", send)
    monkeypatch.setattr(main, "send_sms", Mock(side_effect=AssertionError))
    phone = "+8491234588" + ("2" if ok else "3")
    result = client.post("/auth/request-otp", json={"phone": phone, "channel": "whatsapp"})
    assert result.status_code == (200 if ok else 503)
    if ok:
        assert result.json()["delivery"] == "whatsapp" and not result.json()["dev_code"]
    target, code = send.call_args.args
    assert target == phone and code not in result.text
    proof = {"phone": phone, "code": code}
    assert client.post("/auth/verify-otp", json=proof).status_code == (200 if ok else 400)
    assert client.post("/auth/verify-otp", json=proof).status_code == 400


def test_email_requires_patient_and_cannot_sign_in(client, monkeypatch):
    phone = "+84912345885"
    owner = patient_headers(client, phone)
    other = patient_headers(client, "+84912345886")
    verified = "/auth/email/verify"
    start = "/auth/email/request"
    payload = {"email": "patient@example.org"}
    monkeypatch.setattr(main, "OTP_DEBUG", False)
    monkeypatch.setattr(main.resend_mail, "enabled", lambda: True)
    send = Mock(return_value=True)
    monkeypatch.setattr(main.resend_mail, "send", send)
    assert client.post(start, json=payload).status_code in (401, 403)
    assert client.post(start, json=payload, headers=owner).status_code == 200
    assert client.post(start, json=payload, headers=owner).status_code == 429
    assert send.call_count == 1
    code = send.call_args.args[1]
    payload["code"] = code
    assert client.post("/auth/verify-otp", json={"phone": phone, "code": code}).status_code == 400
    assert client.post(verified, json=payload, headers=other).status_code == 400
    assert client.post(verified, json=dict(payload, email="other@example.org"), headers=owner).status_code == 400
    assert client.post(verified, json=payload, headers=owner).json() == {"email_verified": True}
    assert client.post(verified, json=payload, headers=owner).status_code == 400
