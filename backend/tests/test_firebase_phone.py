"""Offline tests with a temporary service account and isolated replay database."""

import json
from concurrent.futures import ThreadPoolExecutor
from types import SimpleNamespace
from unittest.mock import Mock

import firebase_admin
import firebase_phone as adapter
import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi import HTTPException
from firebase_admin import auth
from sqlalchemy import create_engine

PHONE = "9876543210"
NOW = 1800000000


@pytest.fixture(scope="module")
def account(tmp_path_factory):
    path = tmp_path_factory.mktemp("firebase") / "account.json"
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    path.write_text(
        json.dumps(
            {
                "type": "service_account",
                "project_id": "test-phone",
                "client_email": "test@example.invalid",
                "token_uri": "https://example.invalid",
                "private_key": key.private_bytes(
                    serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()
                ).decode(),
            }
        )
    )
    return path


@pytest.fixture
def sdk(monkeypatch, tmp_path, account):
    monkeypatch.delenv("FIREBASE_AUTH_EMULATOR_HOST", raising=False)
    monkeypatch.setenv("FIREBASE_PROJECT_ID", "test-phone")
    monkeypatch.setenv("GOOGLE_APPLICATION_CREDENTIALS", str(account))
    monkeypatch.setenv("OTP_SMS_PREFIXES", "+91,+84,+91,invalid")
    monkeypatch.setattr(adapter, "time", SimpleNamespace(time=lambda: NOW))
    engine = create_engine(f"sqlite:///{tmp_path / 'proofs.db'}")
    adapter._used.create(engine)
    monkeypatch.setattr(adapter, "engine", engine)
    verify = Mock(
        return_value={
            "auth_time": NOW - 1,
            "phone_number": "+91" + PHONE,
            "firebase": {"sign_in_provider": "phone"},
        }
    )
    monkeypatch.setattr(auth, "verify_id_token", verify)
    assert adapter.prefixes() == ["+84", "+91"]
    app = adapter._settings()[2]
    yield verify
    firebase_admin.delete_app(app)
    engine.dispose()


def test_staff_requires_new_sign_in(sdk):
    with pytest.raises(HTTPException) as exc:
        adapter.verify(PHONE, 'private-token', not_before=NOW)
    assert exc.value.status_code == 400
    adapter.verify(PHONE, 'private-token', not_before=NOW-1)


def exchange(token):
    try:
        assert adapter.verify(PHONE, token) is None
    except HTTPException as exc:
        assert token not in exc.detail
        return exc.status_code
    return 200


@pytest.mark.parametrize(
    "key,value",
    [
        ("FIREBASE_PROJECT_ID", "another-project"),
        ("GOOGLE_APPLICATION_CREDENTIALS", ""),
        ("FIREBASE_AUTH_EMULATOR_HOST", "localhost:9099"),
        ("OTP_SMS_PREFIXES", ""),
    ],
)
def test_disabled(sdk, monkeypatch, key, value):
    monkeypatch.setenv(key, value)
    assert adapter.prefixes() == []
    assert exchange("private-token") == 503
    sdk.assert_not_called()


def test_disallowed_country(sdk, monkeypatch):
    monkeypatch.setenv("OTP_SMS_PREFIXES", "+84")
    assert exchange("private-token") == 503
    sdk.assert_not_called()


@pytest.mark.parametrize(
    "change",
    [
        {"auth_time": NOW - 300, "iat": NOW},
        {"auth_time": NOW + 6},
        {"auth_time": None},
        {"phone_number": PHONE},
        {"phone_number": "+919876543211"},
        {"firebase": None},
        {"firebase": {"sign_in_provider": "password"}},
    ],
)
def test_bad_claims(sdk, change):
    sdk.return_value.update(change)
    assert exchange("private-token") == 400


@pytest.mark.parametrize("offset", [1, 3, 5])
def test_small_clock_drift(sdk, offset):
    sdk.return_value.update(auth_time=NOW + offset, iat=NOW + offset)
    assert exchange("fresh-token") == 200
    assert sdk.call_args.kwargs["clock_skew_seconds"] == 5
    assert sdk.call_args.kwargs["check_revoked"] is True
    assert exchange("fresh-token") == 400


def test_revoked_and_outage(sdk):
    sdk.side_effect = auth.RevokedIdTokenError("private-token")
    assert exchange("private-token") == 400
    sdk.side_effect = OSError("private-token")
    assert exchange("private-token") == 503


def test_atomic_exchange_and_refresh(sdk):
    with ThreadPoolExecutor(max_workers=2) as pool:
        assert sorted(pool.map(exchange, ["private-token"] * 2)) == [200, 400]
    assert sdk.call_args.kwargs["check_revoked"] is True
    assert sdk.call_args.kwargs["app"].project_id == "test-phone"
    sdk.return_value["iat"] = NOW
    assert exchange("refreshed-token") == 400
    sdk.return_value["auth_time"] = NOW
    assert exchange("new-sign-in") == 200
