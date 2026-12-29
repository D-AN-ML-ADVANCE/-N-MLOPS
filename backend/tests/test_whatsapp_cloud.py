import json
from unittest.mock import Mock

import pytest
import whatsapp_cloud as cloud


@pytest.fixture
def gateway(monkeypatch):
    monkeypatch.setenv("WHATSAPP_PHONE_NUMBER_ID", "12345")
    monkeypatch.setenv("WHATSAPP_ACCESS_TOKEN", "test-token")
    monkeypatch.setenv("WHATSAPP_OTP_TEMPLATE", "patient_login")
    monkeypatch.setenv("WHATSAPP_TEMPLATE_LANGUAGE", "vi")
    monkeypatch.setenv("WHATSAPP_GRAPH_VERSION", "v24.0")
    monkeypatch.setenv("OTP_SMS_PREFIXES", "+91, +84,+999,+84")
    factory = Mock()
    monkeypatch.setattr(cloud.http.client, "HTTPSConnection", factory)
    response = factory.return_value.getresponse.return_value
    response.status = 200
    response.read.return_value = b'{"messages":[{"id":"wamid.test","message_status":"accepted"}]}'
    return factory


@pytest.mark.parametrize("phone,to", [("9876543210", "919876543210"), ("+84912345678", "84912345678")])
def test_copy_code(gateway, phone, to):
    assert cloud.prefixes() == ["+84", "+91"]
    assert cloud.send(phone, "012345") is True
    gateway.assert_called_once_with("graph.facebook.com", timeout=6)
    conn = gateway.return_value
    method, path, raw, headers = conn.request.call_args.args
    assert (method, path) == ("POST", "/v24.0/12345/messages")
    assert headers == {"Authorization": "Bearer test-token", "Content-Type": "application/json"}
    params = [{"type": "text", "text": "012345"}]
    assert json.loads(raw) == {
        "messaging_product": "whatsapp",
        "to": to,
        "type": "template",
        "template": {
            "name": "patient_login",
            "language": {"code": "vi"},
            "components": [
                {"type": "body", "parameters": params},
                {"type": "button", "sub_type": "url", "index": "0", "parameters": params},
            ],
        },
    }
    conn.close.assert_called_once()


@pytest.mark.parametrize(
    "key,value",
    [
        ("WHATSAPP_GRAPH_VERSION", "../"),
        ("WHATSAPP_PHONE_NUMBER_ID", "123/abc"),
        ("WHATSAPP_ACCESS_TOKEN", ""),
        ("WHATSAPP_OTP_TEMPLATE", ""),
        ("OTP_SMS_PREFIXES", ""),
    ],
)
def test_disabled(monkeypatch, gateway, key, value):
    monkeypatch.setenv(key, value)
    assert cloud.prefixes() == []
    assert cloud.send("9876543210", "012345") is False
    gateway.assert_not_called()


def test_restricted_destination(gateway):
    for phone in ("+12025550123", "+84", "not-a-number"):
        assert cloud.send(phone, "012345") is False
    gateway.assert_not_called()


@pytest.mark.parametrize(
    "status,body",
    [
        (302, b"{}"),
        (429, b"{}"),
        (200, b"bad"),
        (200, b'{"messages":[]}'),
        (200, b'{"messages":[{"id":"wamid.test","message_status":"failed"}]}'),
        (200, b'{"error":{}}'),
        (200, b'{"messages":[{}]}'),
    ],
)
def test_rejected(gateway, status, body):
    conn = gateway.return_value
    response = conn.getresponse.return_value
    response.status = status
    response.read.return_value = body
    assert cloud.send("9876543210", "012345") is False
    conn.request.assert_called_once()
    conn.close.assert_called_once()


def test_timeout(gateway):
    conn = gateway.return_value
    conn.request.side_effect = TimeoutError
    assert cloud.send("9876543210", "012345") is False
    conn.request.assert_called_once()
    conn.close.assert_called_once()
