"""Server-only OTP transport. No redirects, retries, message or recipient logs."""

import base64
import http.client
import json
import os
import re
from urllib.parse import urlencode

import infobip_trial
from phone_numbers import SUPPORTED_DIAL_CODES


def _credentials() -> tuple[str, str, str]:
    account = os.getenv("TWILIO_ACCOUNT_SID", "").strip()
    service = os.getenv("TWILIO_MESSAGING_SERVICE_SID", "").strip()
    token = os.getenv("TWILIO_AUTH_TOKEN", "").strip()
    if not token or not re.fullmatch(r"AC[0-9a-fA-F]{32}", account) or not re.fullmatch(r"MG[0-9a-fA-F]{32}", service):
        return "", "", ""
    return account, service, token


def provider() -> str:
    explicit = os.getenv('OTP_SMS_PROVIDER', '').strip().lower()
    if explicit:
        return explicit
    # Missing or exhausted Infobip credentials never switch providers.
    return 'infobip'


def sms_prefixes() -> list[str]:
    if provider() == 'infobip':
        if infobip_trial.live_sender():
            return allowed_prefixes()
        numbers = infobip_trial.recipients()
        return [p for p in allowed_prefixes() if any(n.startswith(p) for n in numbers)]
    if provider() != 'twilio':
        return []
    return allowed_prefixes() if all(_credentials()) else []


def allowed_prefixes() -> list[str]:
    return sorted({p.strip() for p in os.getenv("OTP_SMS_PREFIXES", "").split(",")
                   if p.strip() in SUPPORTED_DIAL_CODES})


def send_sms(phone: str, code: str) -> bool:
    if not re.fullmatch(r"[0-9]{6}", code):
        return False
    destination = phone if phone.startswith("+") else "+91" + phone
    dial = "+1" if destination.startswith("+1") else destination[:3]
    if dial not in sms_prefixes():
        return False
    message = (f"QueueLess: Ma xac minh {code}. Khong chia se ma nay." if destination.startswith("+84")
               else f"QueueLess verification code: {code}. Do not share it.")
    if provider() == 'infobip':
        sender = infobip_trial.live_sender()
        if sender and dial == '+84':
            # Keep in sync with the exact OTP template submitted for Vietnam.
            message = f'{sender}: Ma OTP dang nhap ung dung QueueLess la {code}. Khong chia se ma nay.'
        return infobip_trial.send(destination, message)
    account, service, token = _credentials()
    body = urlencode({"To": destination, "MessagingServiceSid": service, "Body": message})
    auth = base64.b64encode(f"{account}:{token}".encode()).decode("ascii")
    conn = http.client.HTTPSConnection("api.twilio.com", timeout=6)
    try:
        conn.request("POST", f"/2010-04-01/Accounts/{account}/Messages.json", body, {
            "Authorization": "Basic " + auth, "Content-Type": "application/x-www-form-urlencoded",
        })
        response = conn.getresponse()
        if response.status not in (200, 201):
            return False
        result = json.loads(response.read(65536))
        return (isinstance(result, dict) and result.get("status") in ("accepted", "queued", "sending", "sent", "delivered")
                and bool(re.fullmatch(r"SM[0-9a-fA-F]{32}", str(result.get("sid", "")))))
    except (OSError, ValueError, http.client.HTTPException):
        return False
    finally:
        conn.close()
