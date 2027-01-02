"""Twilio Verify adapter. Never return provider errors or credentials to clients."""

import logging
import os
import re

import phonenumbers as pn
from fastapi import HTTPException
from sms_delivery import allowed_prefixes
from twilio.base.exceptions import TwilioException, TwilioRestException
from twilio.http.http_client import TwilioHttpClient
from twilio.rest import Client


def enabled() -> bool:
    # A configured but invalid Verify SID must not downgrade to local codes.
    return bool(os.getenv("TWILIO_VERIFY_SERVICE_SID", "").strip())


def _settings() -> tuple[str, str, str] | None:
    service = os.getenv("TWILIO_VERIFY_SERVICE_SID", "").strip()
    account = os.getenv("TWILIO_ACCOUNT_SID", "").strip()
    token = os.getenv("TWILIO_AUTH_TOKEN", "").strip()
    if token and re.fullmatch(r"VA[0-9a-fA-F]{32}", service) and re.fullmatch(r"AC[0-9a-fA-F]{32}", account):
        return account, token, service
    return None


def prefixes() -> list[str]:
    return allowed_prefixes() if _settings() else []


def mobile_destination(phone: str) -> str:
    """Check a canonical patient key without ever changing its identity."""
    destination = phone if phone.startswith("+") else "+91" + phone
    try:
        parsed = pn.parse(destination, None)
    except pn.NumberParseException:
        raise HTTPException(400, "Invalid mobile number") from None
    if (
        not pn.is_valid_number(parsed)
        or (parsed.country_code == 1 and pn.region_code_for_number(parsed) not in {"US", "CA"})
        or pn.number_type(parsed) not in (pn.PhoneNumberType.MOBILE, pn.PhoneNumberType.FIXED_LINE_OR_MOBILE)
        or pn.format_number(parsed, pn.PhoneNumberFormat.E164) != destination
    ):
        raise HTTPException(400, "Invalid mobile number")
    return destination


def _request(phone: str, *, sid: str | None = None, code: str | None = None) -> str:
    settings = _settings()
    if not settings:
        raise HTTPException(503, "SMS unavailable")
    account, token, service = settings
    destination = mobile_destination(phone)
    dial = "+1" if destination.startswith("+1") else destination[:3]
    if dial not in allowed_prefixes():
        raise HTTPException(503, "SMS unavailable")

    # Avoid SDK request logging even if the application enables debug logging.
    transport = TwilioHttpClient(timeout=6, pool_connections=False, logger=logging.Logger("verify", logging.CRITICAL))
    api = Client(account, token, http_client=transport).verify.v2.services(service)
    try:
        if sid is None:
            result = api.verifications.create(to=destination, channel="sms")
        else:
            result = api.verification_checks.create(verification_sid=sid, code=code)
    except TwilioRestException as exc:
        if exc.status == 429:
            raise HTTPException(429, "Verification rate limited", headers={"Retry-After": "60"}) from None
        if sid and exc.status in (400, 404):
            raise HTTPException(400, "Invalid or expired verification") from None
        if exc.code in (60200, 60205):
            raise HTTPException(400, "Invalid mobile number") from None
        raise HTTPException(503, "SMS unavailable") from None
    except (TwilioException, OSError, ValueError, TypeError, AttributeError, KeyError):
        raise HTTPException(503, "SMS unavailable") from None

    if (
        result.to != destination
        or result.account_sid != account
        or result.service_sid != service
        or result.channel != "sms"
        or not isinstance(result.sid, str)
        or not re.fullmatch(r"VE[0-9a-fA-F]{32}", result.sid)
        or (sid is not None and result.sid != sid)
    ):
        raise HTTPException(503, "Unexpected verification response")
    if sid is None:
        if result.status != "pending":
            raise HTTPException(503, "SMS unavailable")
    elif result.status != "approved" or result.valid is not True:
        raise HTTPException(400, "Invalid or expired verification")
    return result.sid


def start(phone: str) -> str:
    return _request(phone)


def check(phone: str, sid: str, code: str) -> None:
    _request(phone, sid=sid, code=code)
