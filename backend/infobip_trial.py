"""Infobip SMS v3: shared trial sender, explicit recipients, UTC stop date."""
import http.client
import json
import os
import re
from datetime import datetime, timezone, date

from phone_numbers import canonical_phone


def recipients() -> set[str]:
    if not re.fullmatch(r'[!-~]+', os.getenv('INFOBIP_API_KEY', '').strip()):
        return set()
    try:
        stop = date.fromisoformat(os.getenv('INFOBIP_TRIAL_UNTIL', '').strip())
        if datetime.now(timezone.utc).date() >= stop:
            return set()
        numbers = {s.strip() for s in os.getenv('INFOBIP_TRIAL_TO', '').split(',')}
        for number in numbers:
            if not number.startswith('+'):
                return set()
            canonical_phone(number)
        return numbers
    except ValueError:
        return set()


def send(destination: str, text: str) -> bool:
    if destination not in recipients():
        return False
    digits = destination[1:]
    body = json.dumps({'messages': [{'sender': 'ServiceSMS', 'destinations': [{'to': digits}],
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
