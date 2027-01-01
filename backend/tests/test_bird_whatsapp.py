"""QueueLess OTP lifecycle with only the outgoing Bird HTTPS call simulated."""
import json
from unittest.mock import Mock

import pytest

import main
import whatsapp_cloud

PHONE = '+84912345678'


@pytest.fixture
def bird(monkeypatch):
    monkeypatch.setenv('PATIENT_EMAIL_ONLY', 'true')
    monkeypatch.setenv('PATIENT_PHONE_BACKUP', 'true')
    monkeypatch.setenv('OTP_SMS_PREFIXES', '+84')
    monkeypatch.setenv('WHATSAPP_PROVIDER', 'bird')
    monkeypatch.setenv('BIRD_API_KEY', 'bk_eu1_test_only')
    monkeypatch.setattr(main, 'OTP_STORE', main.otp_store('sms'))
    monkeypatch.setattr(main, 'OTP_DEBUG', False)
    monkeypatch.setattr(main, 'send_sms', Mock(side_effect=AssertionError('Unexpected SMS')))
    factory = Mock()
    monkeypatch.setattr(whatsapp_cloud.http.client, 'HTTPSConnection', factory)
    response = factory.return_value.getresponse.return_value
    response.status = 202
    response.read.return_value = b'{"status":"accepted","id":"wam_test"}'
    return factory


def test_bird_patient(client, bird):
    options = client.get('/auth/otp-options').json()
    assert options['whatsapp'] == ['+84'] and not options['prefixes']
    payload = {'phone': PHONE, 'channel': 'whatsapp'}
    result = client.post('/auth/request-otp', json=payload)
    assert result.status_code == 200 and result.json()['delivery'] == 'whatsapp'
    assert not result.json().get('dev_code')
    assert client.post('/auth/request-otp', json=payload).status_code == 429
    bird.assert_called_once_with('eu1.platform.bird.com', timeout=6)
    conn = bird.return_value
    method, path, raw, headers = conn.request.call_args.args
    assert (method, path) == ('POST', '/v1/whatsapp/messages')
    assert headers['Authorization'] == 'Bearer bk_eu1_test_only'
    code = json.loads(raw)['template']['parameters']['code']
    assert json.loads(raw) == {'to': PHONE, 'template': {'slug': 'bird_otp', 'parameters': {'code': code}}}
    proof = {'phone': PHONE, 'code': code}
    assert client.post('/auth/verify-otp', json=proof).json()['patient_token']
    assert client.post('/auth/verify-otp', json=proof).status_code == 400
    conn.close.assert_called_once()


@pytest.mark.parametrize('status,body', [(402, b'{}'), (429, b'{}'), (202, b'bad'),
    (202, b'{"status":"failed","id":"wam_test"}'), (202, b'{"status":"accepted"}')])
def test_reject(client, bird, status, body):
    conn = bird.return_value
    response = conn.getresponse.return_value
    response.status, response.read.return_value = status, body
    assert client.post('/auth/request-otp', json={'phone': PHONE, 'channel': 'whatsapp'}).status_code == 503
    conn.request.assert_called_once()
    conn.close.assert_called_once()


def test_region_and_prefix(bird, monkeypatch):
    assert not whatsapp_cloud.send('9876543210', '123456')
    monkeypatch.setenv('BIRD_API_KEY', 'bk_untrusted_test')
    assert not whatsapp_cloud.prefixes() and not whatsapp_cloud.send(PHONE, '123456')
    bird.assert_not_called()
    monkeypatch.setenv('BIRD_API_KEY', 'bk_us1_test_only')
    bird.return_value.request.side_effect = TimeoutError
    assert not whatsapp_cloud.send(PHONE, '123456')
    bird.assert_called_once_with('us1.platform.bird.com', timeout=6)
    bird.return_value.close.assert_called_once()
