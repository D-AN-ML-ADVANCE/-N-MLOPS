"""Canonical patient identifiers for the regions in frontend/lib/region.ts."""

import re
import os
import hmac
from fastapi import HTTPException


def email_only():
    return os.getenv('PATIENT_EMAIL_ONLY', 'false').lower() == 'true'


def mailbox_owner(email: str) -> str:
    # A separate, persistent secret: rotating JWT keys must not orphan visits.
    # EmailStr already normalizes the domain. Do not merge distinct local parts.
    key = os.getenv('PATIENT_MAILBOX_KEY', '')
    if len(key) < 32:
        raise HTTPException(503, 'Mailbox identity unavailable')
    return 'em_' + hmac.digest(key.encode(), email.encode(), 'sha256').hex()

from typing import Annotated

from pydantic import BeforeValidator

# National number lengths, excluding the international calling code.
_LENGTHS = {
    '+1': (10, 10),  # US and Canada
    '+44': (10, 10),
    '+33': (9, 9),
    '+34': (9, 9),
    '+86': (11, 11),
    '+65': (8, 8),
    '+81': (9, 10),
    '+82': (9, 10),
    '+61': (9, 9),
    '+49': (7, 11),
    '+63': (10, 10),
    '+66': (9, 9),
    '+62': (8, 12),
    '+55': (10, 11),
    '+52': (10, 10),
}


SUPPORTED_DIAL_CODES = frozenset(_LENGTHS) | {"+84", "+91"}


def canonical_phone(raw: object) -> str:
    """Keep Indian identifiers in legacy form, including leading zeros."""
    if isinstance(raw, str):
        if re.fullmatch(r'(?:\+91)?[0-9]{10}', raw):
            return raw[-10:]
        if re.fullmatch(r'\+84[35789][0-9]{8}', raw):
            return raw
        if re.fullmatch(r'\+[1-9][0-9]{1,14}', raw):
            dial = raw[:2] if raw.startswith('+1') else raw[:3]
            national = raw[len(dial):]
            if dial in _LENGTHS and not national.startswith('0'):
                minimum, maximum = _LENGTHS[dial]
                if minimum <= len(national) <= maximum:
                    return raw
    raise ValueError('Expected ten Indian digits or a supported international phone number (+countrycode and digits)')


PatientPhone = Annotated[str, BeforeValidator(canonical_phone)]
