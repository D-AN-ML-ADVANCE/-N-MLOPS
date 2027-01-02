import pytest
from pydantic import ValidationError

from phone_numbers import canonical_phone
from rooms_api import VisitCreate
from schemas.patient import PatientCreate


@pytest.mark.parametrize('dial,low,high', [
    ('+1', 10, 10), ('+44', 10, 10), ('+33', 9, 9), ('+34', 9, 9),
    ('+86', 11, 11), ('+65', 8, 8), ('+81', 9, 10), ('+82', 9, 10),
    ('+61', 9, 9), ('+49', 7, 11), ('+63', 10, 10), ('+66', 9, 9),
    ('+62', 8, 12), ('+55', 10, 11), ('+52', 10, 10), ('+84', 9, 9),
])
def test_national_lengths(dial, low, high):
    for length in range(low, high + 1):
        number = dial + '8' * length
        assert canonical_phone(number) == number
    for length in (low - 1, high + 1):
        with pytest.raises(ValueError):
            canonical_phone(dial + '8' * length)


@pytest.mark.parametrize('prefix', '35789')
def test_vietnam_mobile(prefix):
    number = '+84' + prefix + '12345678'
    assert canonical_phone(number) == number


@pytest.mark.parametrize('raw', [
    None, 1234567890, b'1234567890', '', '１２３４５６７８９０', '1234567890\n',
    '123456789', '12345678901', '919876543210', '+91987654321', '+9198765432100',
    '+84212345678', '+840912345678', '+84912 345678', ' +84912345678',
    '+999123456789', '+440123456789', '+1-2025550100',
])
def test_invalid_input(raw):
    with pytest.raises(ValueError):
        canonical_phone(raw)


@pytest.mark.parametrize('model,fields', [
    (PatientCreate, {'department': 'general'}),
    (VisitCreate, {'service': 'general', 'idempotency_key': 'test'}),
])
def test_intake_phone(model, fields):
    for raw, expected in [
        ('0000000000', '0000000000'), ('+910000000000', '0000000000'),
        ('+919876543210', '9876543210'), ('+84912345678', '+84912345678'),
    ]:
        assert model(name='Test', age=30, phone=raw, **fields).phone == expected
    with pytest.raises(ValidationError):
        model(name='Test', age=30, phone='+84212345678', **fields)
