"""Meta WhatsApp Cloud OTP transport for an approved copy-code authentication template."""

import http.client
import json
import os
import re

from phone_numbers import canonical_phone
from sms_delivery import allowed_prefixes


def _config() -> tuple[str, str, str, str, str] | None:
    sender = os.getenv("WHATSAPP_PHONE_NUMBER_ID", "").strip()
    token = os.getenv("WHATSAPP_ACCESS_TOKEN", "").strip()
    template = os.getenv("WHATSAPP_OTP_TEMPLATE", "").strip()
    language = os.getenv("WHATSAPP_TEMPLATE_LANGUAGE", "en_US").strip()
    version = os.getenv("WHATSAPP_GRAPH_VERSION", "v25.0").strip()
    if (
        re.fullmatch(r"[0-9]+", sender)
        and re.fullmatch(r"[!-~]+", token)
        and re.fullmatch(r"[a-z0-9_]+", template)
        and re.fullmatch(r"[a-z]{2,3}(?:_[A-Z]{2})?", language)
        and re.fullmatch(r"v[0-9]+\.[0-9]+", version)
    ):
        return sender, token, template, language, version
    return None


def prefixes() -> list[str]:
    return allowed_prefixes() if _config() else []


def send(phone: str, code: str) -> bool:
    """Return API acceptance, not delivery confirmation. Never retry or log OTPs."""
    config = _config()
    if not config or not re.fullmatch(r"[0-9]{4,8}", code):
        return False
    try:
        phone = canonical_phone(phone)
    except ValueError:
        return False
    destination = phone if phone.startswith("+") else "+91" + phone
    if not destination.startswith(tuple(allowed_prefixes())):
        return False
    sender, token, template, language, version = config
    parameters = [{"type": "text", "text": code}]
    payload = {
        "messaging_product": "whatsapp",
        "to": destination[1:],
        "type": "template",
        "template": {
            "name": template,
            "language": {"code": language},
            "components": [
                {"type": "body", "parameters": parameters},
                {"type": "button", "sub_type": "url", "index": "0", "parameters": parameters},
            ],
        },
    }
    conn = http.client.HTTPSConnection("graph.facebook.com", timeout=6)
    try:
        conn.request(
            "POST",
            f"/{version}/{sender}/messages",
            json.dumps(payload),
            {
                "Authorization": "Bearer " + token,
                "Content-Type": "application/json",
            },
        )
        response = conn.getresponse()
        if response.status != 200:
            return False
        result = json.loads(response.read(65536))
        if not isinstance(result, dict) or "error" in result:
            return False
        messages = result.get("messages")
        if not isinstance(messages, list) or not messages or not isinstance(messages[0], dict):
            return False
        message = messages[0]
        return (
            isinstance(message.get("id"), str)
            and bool(message["id"].strip())
            and message.get("message_status", "accepted") == "accepted"
        )
    except (OSError, ValueError, RecursionError, http.client.HTTPException):
        return False
    finally:
        conn.close()
