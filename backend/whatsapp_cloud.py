"""WhatsApp-only delivery. QueueLess retains ownership of OTP validation and expiry."""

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


def _provider() -> str:
    return os.getenv('WHATSAPP_PROVIDER', 'meta').strip().lower()


def _bird_config() -> tuple[str, str] | None:
    key = os.getenv('BIRD_API_KEY', '').strip()
    match = re.fullmatch(r'bk_(us1|eu1)_[A-Za-z0-9_-]+', key)
    if match:
        return f'{match[1]}.platform.bird.com', key
    return None


def prefixes() -> list[str]:
    provider = _provider()
    if provider == 'bird':
        return allowed_prefixes() if _bird_config() else []
    return allowed_prefixes() if provider == 'meta' and _config() else []


def _bird_send(destination: str, code: str) -> bool:
    config = _bird_config()
    if not config:
        return False
    host, key = config
    payload = {'to': destination, 'template': {'slug': 'bird_otp', 'parameters': {'code': code}}}
    conn = http.client.HTTPSConnection(host, timeout=6)
    try:
        conn.request('POST', '/v1/whatsapp/messages', json.dumps(payload), {
            'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json',
        })
        response = conn.getresponse()
        if response.status != 202:
            return False
        body = json.loads(response.read(65536))
        return (isinstance(body, dict) and 'error' not in body
                and body.get('status') == 'accepted'
                and isinstance(body.get('id'), str) and body['id'].startswith('wam_')
                and len(body['id']) > 4)
    except (OSError, ValueError, RecursionError, http.client.HTTPException):
        return False
    finally:
        conn.close()


def send(phone: str, code: str) -> bool:
    """Return API acceptance, not delivery confirmation. Never retry or log OTPs."""
    if not re.fullmatch(r"[0-9]{4,8}", code):
        return False
    try:
        phone = canonical_phone(phone)
    except ValueError:
        return False
    destination = phone if phone.startswith("+") else "+91" + phone
    if not destination.startswith(tuple(allowed_prefixes())):
        return False
    provider = _provider()
    if provider == 'bird':
        return _bird_send(destination, code)
    config = _config() if provider == 'meta' else None
    if not config:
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
