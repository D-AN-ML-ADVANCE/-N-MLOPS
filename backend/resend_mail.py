"""Optional Resend transport for plain-text verification codes. No retries or logging."""

import http.client
import json
import os
import re

_ADDRESS = r"[^@\s,;<>\x00-\x1f\x7f]+@[^@\s,;<>\x00-\x1f\x7f]+"


def _valid_recipient(email: str) -> bool:
    if not isinstance(email, str) or not 3 <= len(email) <= 254:
        return False
    local, _, domain = email.partition('@')
    return bool(local and domain and '@' not in domain and all(
        c not in ',;<>' and not c.isspace() and ord(c) >= 32 and ord(c) != 127
        for c in email
    ))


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
    if not re.fullmatch(r"[0-9]{6}", code):
        return False
    return _deliver(email, "QueueLess verification code / Mã xác minh",
                    f"Mã xác minh / Verification code: {code}. Không chia sẻ mã này. Do not share this code.")


def send_invitation(email: str, code: str, role: str) -> bool:
    label = 'Nhân viên / Staff' if role == 'staff' else 'Quản lý bệnh viện / Hospital manager'
    return _deliver(email, 'QueueLess: Mời kích hoạt / Account invitation',
                    f'{label} · Mã tài khoản / Account code: {code}\n'
                    'https://youngboyyenduyen2004.app/activate\n'
                    'Trong 24 giờ, nhập mã và email này, xác minh OTP, đặt PIN và thiết lập ứng dụng xác thực. '
                    'Không chia sẻ mã. Nếu không mong đợi thư này, hãy bỏ qua.\n'
                    'Within 24 hours, enter this code and email, verify the OTP, set a PIN and add an authenticator. '
                    'Never share your codes. Ignore unexpected invitations.')


def send_reset(email: str, code: str) -> bool:
    if not re.fullmatch(r'[0-9]{6}', code):
        return False
    return _deliver(email, 'QueueLess: Đặt lại PIN / Reset PIN',
                    f'OTP: {code}. Hết hạn sau 5 phút. Đây không phải PIN. Không chia sẻ mã. '
                    'This is a PIN reset code, valid for 5 minutes. Never share it. '
                    'If you did not request this, contact your administrator.')


def staff_alert(email: str) -> bool:
    return _deliver(email, "QueueLess: xác minh đăng nhập / Sign-in alert",
                    "Mã nhân viên và PIN vừa được nhập đúng. Nếu không phải bạn, hãy yêu cầu quản trị viên khóa tài khoản ngay. Không chia sẻ OTP. "
                    "Your employee code and PIN were accepted. If this was not you, ask IT to disable access immediately. Never share your OTP.")


def _deliver(email: str, subject: str, message: str) -> bool:
    key, sender = _credentials()
    if not key or not _valid_recipient(email):
        return False
    body = json.dumps(
        {
            "from": sender,
            "to": [email],
            "subject": subject,
            "text": message,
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
