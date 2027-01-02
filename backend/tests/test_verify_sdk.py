"""Exercise Twilio Verify through the installed SDK, replacing only HTTP I/O."""

import json
from unittest.mock import patch

import main
import pytest
from requests.exceptions import Timeout
from twilio.http.response import Response

ACCOUNT = "AC" + "a" * 32
SERVICE = "VA" + "b" * 32
SID = "VE" + "c" * 32
BASE = f"https://verify.twilio.com/v2/Services/{SERVICE}"


@pytest.fixture
def transport(monkeypatch):
    monkeypatch.setenv('OTP_SMS_PROVIDER', 'twilio')  # isolated legacy adapter test only
    monkeypatch.setattr(main, "OTP_DEBUG", False)
    monkeypatch.setenv("TWILIO_ACCOUNT_SID", ACCOUNT)
    monkeypatch.setenv("TWILIO_AUTH_TOKEN", "dummy")
    monkeypatch.setenv("TWILIO_VERIFY_SERVICE_SID", SERVICE)
    monkeypatch.setenv("OTP_SMS_PREFIXES", "+84,+91")
    with patch("twilio.http.http_client.TwilioHttpClient.request", autospec=True) as http:
        http.side_effect = AssertionError("Unexpected Twilio request")
        yield http


def verification(phone, status="pending", sid=SID, *, created=False):
    return Response(
        201 if created else 200,
        json.dumps(
            {
                "sid": sid,
                "service_sid": SERVICE,
                "account_sid": ACCOUNT,
                "to": phone,
                "channel": "sms",
                "status": status,
                "valid": status == "approved",
            }
        ),
    )


def issue(client, phone):
    response = client.post("/auth/request-otp", json={"phone": phone})
    assert response.status_code == 200, response.text
    assert response.json().get("dev_code") is None


def check(client, phone):
    return client.post("/auth/verify-otp", json={"phone": phone, "code": "123456"})


def test_approved_once_by_verification_sid(client, transport):
    phone = "+84912345971"
    transport.side_effect = [verification(phone, created=True), verification(phone, "approved")]
    issue(client, phone)
    response = check(client, phone)
    assert response.status_code == 200, response.text
    assert response.json()["patient_token"]
    assert response.json()["phone"] == phone
    assert check(client, phone).status_code == 400

    start, verify = transport.call_args_list
    assert start.args[2] == BASE + "/Verifications"
    assert start.kwargs["data"]["To"] == phone
    assert start.kwargs["data"]["Channel"] == "sms"
    assert verify.args[2] == BASE + "/VerificationCheck"
    data = verify.kwargs["data"]
    assert data["VerificationSid"] == SID
    assert data["Code"] == "123456"
    assert "To" not in data


@pytest.mark.parametrize(
    "phone,status,recipient,sid",
    [
        ("+84912345972", "pending", None, SID),
        ("+84912345973", "approved", "+84912345999", SID),
        ("+84912345974", "approved", None, "VE" + "d" * 32),
    ],
)
def test_reject_unconfirmed_check(client, transport, phone, status, recipient, sid):
    transport.side_effect = [
        verification(phone, created=True),
        verification(recipient or phone, status, sid),
    ]
    issue(client, phone)
    response = check(client, phone)
    # Pending is a rejected code. A mismatched provider response is not a patient error.
    assert response.status_code == (400 if status == "pending" else 503)
    assert "patient_token" not in response.json()
    assert transport.call_count == 2


@pytest.mark.parametrize(
    "phone,checking,expected",
    [
        ("+84912345975", False, 429),
        ("+84912345976", False, 503),
        ("+84912345977", True, 429),
        ("+84912345978", True, 503),
    ],
)
def test_provider_failure(client, transport, phone, checking, expected):
    failure = (
        Response(
            429,
            json.dumps(
                {
                    "status": 429,
                    "code": 20429,
                    "message": "Too many requests",
                }
            ),
        )
        if expected == 429
        else Timeout("Verify timed out")
    )
    if checking:
        transport.side_effect = [verification(phone, created=True), failure]
        issue(client, phone)
        response = check(client, phone)
    else:
        transport.side_effect = [failure]
        response = client.post("/auth/request-otp", json={"phone": phone})
    assert response.status_code == expected
    assert response.json().get("dev_code") is None
    assert transport.call_count == (2 if checking else 1)


def test_missing_service(client, transport, monkeypatch):
    monkeypatch.delenv("TWILIO_VERIFY_SERVICE_SID")
    response = client.post("/auth/request-otp", json={"phone": "+84912345979"})
    assert response.status_code == 503
    transport.assert_not_called()


@pytest.mark.parametrize(
    "phone,expected",
    [
        ("+84212345980", 422),  # Rejected by the public API schema
        ("+84501234567", 400),  # Length is right, but the numbering plan is not
        ("+18005550100", 400),  # Toll-free, not mobile
    ],
)
def test_invalid_mobile(client, transport, phone, expected):
    response = client.post("/auth/request-otp", json={"phone": phone})
    assert response.status_code == expected
    transport.assert_not_called()


def test_no_downgrade_on_invalid_service(client, transport, monkeypatch):
    monkeypatch.setenv("TWILIO_VERIFY_SERVICE_SID", "invalid")
    monkeypatch.setenv("TWILIO_MESSAGING_SERVICE_SID", "MG" + "e" * 32)
    assert client.get("/auth/otp-options").json()["prefixes"] == []
    with patch("main.send_sms", side_effect=AssertionError("Unexpected SMS")):
        assert client.post("/auth/request-otp", json={"phone": "+84912345981"}).status_code == 503
    transport.assert_not_called()


def test_options_only_advertise_supported_destinations(client, transport, monkeypatch):
    monkeypatch.setenv("OTP_SMS_PREFIXES", "+84,+999,+7,+84,+91,invalid")
    assert client.get("/auth/otp-options").json()["prefixes"] == ["+84", "+91"]
    transport.assert_not_called()


def test_timeout_does_not_count_as_incorrect_code(client, transport):
    phone = "+84912345983"
    transport.side_effect = [
        verification(phone, created=True),
        Timeout(),
        verification(phone),
        verification(phone, "approved"),
    ]
    issue(client, phone)
    assert check(client, phone).status_code == 503
    assert main.OTP_STORE._entries[phone].attempts == 0
    assert check(client, phone).status_code == 400
    assert main.OTP_STORE._entries[phone].attempts == 1
    assert check(client, phone).status_code == 200


def test_provider_retries_are_bounded(client, transport):
    phone = "+84912345984"
    limit = main.OTP_MAX_PROVIDER_FAILURES
    transport.side_effect = [verification(phone, created=True)] + [Timeout() for _ in range(limit)]
    issue(client, phone)
    for _ in range(limit + 1):
        assert check(client, phone).status_code == 503
    assert transport.call_count == limit + 1


def test_country_policy_and_indian_identity(client, transport):
    assert client.get("/auth/otp-options").json()["prefixes"] == ["+84", "+91"]
    assert client.post("/auth/request-otp", json={"phone": "+33612345678"}).status_code == 503
    transport.assert_not_called()
    phone = "+919000004322"
    transport.side_effect = [verification(phone, created=True), verification(phone, "approved")]
    issue(client, phone)
    assert transport.call_args.kwargs["data"]["To"] == phone
    assert check(client, phone[3:]).json()["phone"] == phone[3:]


def test_no_replay_after_resend(client, transport):
    from datetime import timedelta

    phone = "+84912345982"
    new_sid = "VE" + "e" * 32

    def respond(*args, **kwargs):
        if args[2].endswith("/Verifications"):
            return verification(phone, sid=SID if transport.call_count == 1 else new_sid, created=True)
        if kwargs["data"]["VerificationSid"] == SID:
            main.OTP_STORE._entries[phone].issued_at -= timedelta(seconds=31)
            issue(client, phone)
            return verification(phone, "approved")
        return verification(phone, "approved", new_sid)

    transport.side_effect = respond
    issue(client, phone)
    assert check(client, phone).status_code == 400
    assert check(client, phone).status_code == 200
