"""Infobip SMS v3. Trial by default; paid delivery requires explicit opt-in."""
import http.client
import json
import os
import re
from threading import Lock
from time import monotonic
from datetime import datetime, timezone, date

from phone_numbers import canonical_phone


_quota_lock = Lock()
_quota_until = 0.0
_quota_ok = False


def _free_sms_available() -> bool:
    """Quota mode requires a free SMS grant and no paid funds or credit."""
    conn = http.client.HTTPSConnection('api.infobip.com', timeout=3)
    try:
        conn.request('GET', '/account/1/total-balance', headers={
            'Authorization': 'App ' + os.environ['INFOBIP_API_KEY'].strip(),
            'Accept': 'application/json',
        })
        response = conn.getresponse()
        if response.status != 200:
            return False
        data = json.loads(response.read(65536))
        if not isinstance(data, dict) or not isinstance(data.get('freeMessages'), dict):
            return False
        remaining = data['freeMessages'].get('sms')
        return (type(remaining) is int and remaining > 0 and
                all(type(data.get(k)) in (float, int) and data[k] == 0
                    for k in ('balance', 'allowedMinus', 'monthlyLimit')))
    except (OSError, ValueError, http.client.HTTPException):
        return False
    finally:
        conn.close()


def _quota(*, refresh: bool) -> bool:
    # Cache public capabilities only. Recheck before every outbound SMS.
    global _quota_until, _quota_ok
    with _quota_lock:
        if refresh or monotonic() >= _quota_until:
            _quota_ok = _free_sms_available()
            _quota_until = monotonic() + 60
        return _quota_ok


def trial_mode() -> bool:
    return os.getenv('INFOBIP_MODE', 'trial').strip().lower() == 'trial'


def live_sender() -> str:
    # Never infer approval for charges from credit, a missing list or expired trial.
    if (os.getenv('INFOBIP_MODE', 'trial').strip().lower() != 'live'
            or os.getenv('INFOBIP_ALLOW_PAID') != '1'
            or os.getenv('INFOBIP_TRIAL_TO', '').strip()
            or os.getenv('INFOBIP_TRIAL_UNTIL', '').strip()
            or not re.fullmatch(r'[!-~]+', os.getenv('INFOBIP_API_KEY', '').strip())):
        return ''
    sender = os.getenv('INFOBIP_SENDER', '').strip()
    if sender.lower() in {'servicesms', 'infosms', 'democompany'}:
        return ''
    return sender if re.fullmatch(r'[A-Za-z][A-Za-z0-9]{0,10}|[1-9][0-9]{3,14}', sender) else ''


def recipients(*, check_quota: bool = True) -> set[str]:
    if not trial_mode() or not re.fullmatch(r'[!-~]+', os.getenv('INFOBIP_API_KEY', '').strip()):
        return set()
    try:
        stop = os.getenv('INFOBIP_TRIAL_UNTIL', '').strip()
        if stop != 'quota' and datetime.now(timezone.utc).date() >= date.fromisoformat(stop):
            return set()
        numbers = {s.strip() for s in os.getenv('INFOBIP_TRIAL_TO', '').split(',')}
        for number in numbers:
            if not number.startswith('+'):
                return set()
            canonical_phone(number)
        if stop == 'quota' and check_quota and not _quota(refresh=False):
            return set()
        return numbers
    except ValueError:
        return set()


def send(destination: str, text: str) -> bool:
    sender = live_sender()
    if not sender:
        if destination not in recipients(check_quota=False):
            return False
        if os.getenv('INFOBIP_TRIAL_UNTIL', '').strip() == 'quota' and not _quota(refresh=True):
            return False
        sender = 'ServiceSMS'
    digits = destination[1:]
    body = json.dumps({'messages': [{'sender': sender, 'destinations': [{'to': digits}],
                                     'content': {'text': text}}]})
    conn = http.client.HTTPSConnection('api.infobip.com', timeout=6)
    try:
        conn.request('POST', '/sms/3/messages', body, {
            'Authorization': 'App ' + os.environ['INFOBIP_API_KEY'].strip(),
            'Content-Type': 'application/json',
        })
        response = conn.getresponse()
        if response.status != 200:
            return False
        data = json.loads(response.read(65536))
        messages = data.get('messages') if isinstance(data, dict) else None
        if not isinstance(messages, list) or len(messages) != 1 or not isinstance(messages[0], dict):
            return False
        item = messages[0]
        mid, status = item.get('messageId'), item.get('status')
        return (item.get('destination') == digits and isinstance(mid, str) and bool(mid.strip())
                and isinstance(status, dict) and (status.get('groupName'), status.get('name')) in (
                    ('PENDING', 'PENDING_ACCEPTED'), ('DELIVERED', 'DELIVERED_TO_HANDSET')))
    except (OSError, ValueError, http.client.HTTPException):
        return False
    finally:
        conn.close()
