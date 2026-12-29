from datetime import timedelta
from types import SimpleNamespace
import re

import pytest

import rooms_api
from conftest import patient_headers
from database import SessionLocal
from models.patient import Patient

VERIFY = '/rooms/visits/qr/verify'


@pytest.fixture
def ticket(client, registered):
    visit = registered()
    vid = visit['id']
    url = f'/rooms/visits/{vid}/ticket'
    owner = patient_headers(client, '9000000001')
    response = client.get(url, headers=owner)
    assert response.status_code == 200, response.text
    assert 'no-store' in response.headers['cache-control']
    return vid, url, owner, response.json()


def test_ticket_identity_and_contents(client, ticket):
    vid, url, owner, body = ticket
    assert client.get(url).status_code == 401  # default staff
    assert client.get(url, headers={'Authorization': ''}).status_code == 401
    assert client.get(url, headers=patient_headers(client, '9000000002')).status_code == 404
    assert client.post(VERIFY, headers=owner, json=body).status_code in (401, 403)
    assert set(body) == {'payload', 'signature', 'expires_in'}
    assert 0 < body['expires_in'] <= 300
    assert re.fullmatch(rf't1\.{vid}\.\d+\.[a-f0-9]{{24}}', body['payload'])
    assert re.fullmatch('[a-f0-9]{64}', body['signature'])
    result = client.post(VERIFY, json=body).json()
    assert result['valid'] and result['visit_id'] == vid
    assert result['payload'] == {'visit_id': vid}


def test_ticket_binding_expiry(client, ticket, monkeypatch):
    vid, _, _, body = ticket
    for change in ({'visit_id': vid + 1}, {'payload': body['payload'] + '0'},
                   {'signature': 'bad'}, {'payload': 't1.invalid'}):
        assert client.post(VERIFY, json=body | change).json()['valid'] is False
    expiry = int(body['payload'].split('.')[2])
    monkeypatch.setattr(rooms_api, 'time', SimpleNamespace(time=lambda: expiry))
    assert client.post(VERIFY, json=body).json()['valid'] is False


@pytest.mark.parametrize('change', ['completed', 'cancelled', 'phone', 'yesterday', 'deleted'])
def test_ticket_revocation(client, ticket, change):
    vid, url, owner, body = ticket
    with SessionLocal() as db:
        patient = db.get(Patient, vid)
        if change == 'deleted':
            db.delete(patient)
        elif change == 'phone':
            patient.phone = '9000000002'
        elif change == 'yesterday':
            patient.created_at -= timedelta(days=1)
        else:
            patient.status = change
        db.commit()
    assert client.get(url, headers=owner).status_code == 404
    assert client.post(VERIFY, json=body).json()['valid'] is False
