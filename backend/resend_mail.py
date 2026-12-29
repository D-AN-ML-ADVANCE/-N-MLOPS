"""Optional Resend transport for plain-text verification codes. No retries or logging."""

import http.client
import json
import os
import re

_ADDRESS = r"[^@\s,;<>\x00-\x1f\x7f]+@[^@\s,;<>\x00-\x1f\x7f]+"


def _credentials() -> tuple[str, str]:
    key = os.getenv("RESEND_API_KEY", "").strip()
    sender = os.getenv("RESEND_FROM", "").strip()
    if not re.fullmatch(r"[!-~]+", key) or not sender.isprintable():
        return "", ""
    if not re.fullmatch(rf"{_ADDRESS}|[^<>,;]+<{_ADDRESS}>", sender):
        return "", ""
    return key, sender


def enabled() -> bool:
    return all(_credentials())


def send(email: str, code: str) -> bool:
    key, sender = _credentials()
    if not key or not re.fullmatch(_ADDRESS, email) or not re.fullmatch(r"[0-9]{6}", code):
        return False
    body = json.dumps(
        {
            "from": sender,
            "to": [email],
            "subject": "QueueLess verification code / Mã xác minh",
            "text": f"Mã xác minh / Verification code: {code}. Không chia sẻ mã này. Do not share this code.",
        }
    )
    conn = http.client.HTTPSConnection("api.resend.com", timeout=6)
    try:
        conn.request(
            "POST",
            "/emails",
            body,
            {
                "Authorization": "Bearer " + key,
                "Content-Type": "application/json",
                "User-Agent": "QueueLess/1.0",
            },
        )
        response = conn.getresponse()
        if response.status != 200:
            return False
        result = json.loads(response.read(65536))
        message_id = result.get("id") if isinstance(result, dict) else None
        return isinstance(message_id, str) and bool(message_id.strip())
    except (OSError, ValueError, http.client.HTTPException, RecursionError):
        return False
    finally:
        conn.close()
