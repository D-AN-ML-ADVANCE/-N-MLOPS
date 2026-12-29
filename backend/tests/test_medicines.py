from datetime import datetime, timedelta

import pytest

from aftercare import AftercareMedicine
from conftest import patient_headers
from models.patient import Patient
from rooms_api import HOSPITAL_TIMEZONE

ITEM = dict(name='Zeta', strength='10 mg', instructions='Example', quantity=1, unit='tablet')
REF = dict(rx_ref='RX-33')


@pytest.fixture
def consultation(client, registered):
    patient = registered()
    pid = patient['id']
    for action in ('call', 'consult'):
        assert client.put(f'/patients/{pid}/{action}').status_code == 200
    return pid, f'/aftercare/visits/{pid}', dict(expected_department='general', expected_token=patient['token_number'])


def test_ordered_medicines(client, consultation, db):
    pid, path, snapshot = consultation
    owner = patient_headers(client, '9000000001')
    other = patient_headers(client, '9000000002')
    items = [ITEM, dict(ITEM, name='Alpha', quantity=9999)]
    body = dict(snapshot, **REF, medicines=[dict(ITEM, name=' Zeta '), items[1]])
    assert client.post(path, json=body, headers=owner).status_code == 401
    assert client.post(path, json=body).json()['medicines'] == items
    assert client.post(path, json=body).status_code == 409
    assert client.get(path).json()['medicines'] == items
    assert client.get(path, headers=owner).json()['medicines'] == items
    assert client.get(path, headers=other).status_code == 403
    assert client.put(f'/patients/{pid}/complete').status_code == 200
    assert client.get('/aftercare/pharmacy').json()[0]['medicines'] == items
    assert client.get('/aftercare/mine', headers=other).json() == []
    assert client.post(path + '/dispense', json=REF).json()['medicines'] == items
    assert client.get('/aftercare/mine', headers=owner).json()[0]['medicines'] == items
    rows = db.query(AftercareMedicine).filter_by(patient_id=pid)
    assert rows.count() == 2
    db.query(Patient).filter_by(id=pid).delete()
    assert rows.count() == 0


def test_medicine_validation(client, consultation):
    _, path, snapshot = consultation
    tomorrow = datetime.now(HOSPITAL_TIMEZONE).date() + timedelta(days=1)
    unsigned = dict(snapshot, medicines=[ITEM], follow_up_date=str(tomorrow), follow_up_department='general')
    assert client.post(path, json=unsigned).status_code == 422
    limits = dict(name=100, strength=60, instructions=300, unit=24)
    invalid = [dict(ITEM, quantity=q) for q in (0, 10000, True, 1.5, '1', None)]
    invalid.append(dict(ITEM, extra=True))
    for key, limit in limits.items():
        invalid.append({k: v for k, v in ITEM.items() if k != key})
        invalid.extend({**ITEM, key: value} for value in ('', ' \t ', 'x' * (limit + 1)))
    for medicines in [None, [ITEM] * 21, *([ITEM, bad] for bad in invalid)]:
        assert client.post(path, json=dict(snapshot, **REF, medicines=medicines)).status_code == 422, medicines
    items = [dict(ITEM, **{k: 'x' * n for k, n in limits.items()})] * 20
    assert client.post(path, json=dict(snapshot, **REF, medicines=items)).json()['medicines'] == items
