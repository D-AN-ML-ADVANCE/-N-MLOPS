from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta

import pytest

import appointments as ap
from conftest import patient_headers
from models import Department


def make(client, registered, phone='9000000011'):
    p = registered(phone=phone)
    pid = p['id']
    path = f'/aftercare/visits/{pid}'
    for action in ('call', 'consult'):
        assert client.put(f'/patients/{pid}/{action}').is_success
    body = dict(expected_token=p['token_number'], expected_department='general',
                follow_up_date=str(ap.now().date()+timedelta(days=3)), follow_up_department='general')
    assert client.post(path, json=body).is_success
    headers = patient_headers(client, phone)
    assert client.get(path+'/slots', headers=headers).status_code == 404
    assert client.put(f'/patients/{pid}/complete').is_success
    return path, headers


def reserve(client, person, time, expected=None):
    path, headers = person
    return client.post(path+'/slots', headers=headers, json=dict(time=time, expected=expected))


def test_booking_conflict_change_cancel(client, registered):
    a = make(client, registered)
    b = make(client, registered, '9000000012')
    path = a[0]+'/slots'
    assert client.get(path, headers=b[1]).status_code == 404
    assert client.get(path).status_code == 401
    response = client.get(path, headers=a[1])
    assert 'no-store' in response.headers['cache-control']
    slots = response.json()['slots']
    assert slots and not response.json()['booked']
    assert reserve(client, a, '23:59').status_code == 409
    with ThreadPoolExecutor(2) as pool:
        outcomes = list(pool.map(lambda person: reserve(client, person, slots[0]), [a,b]))
    assert sorted(r.status_code for r in outcomes) == [200,409]
    if not outcomes[0].is_success:
        a,b = b,a
    assert reserve(client, b, slots[1]).is_success
    assert reserve(client, a, slots[1], slots[0]).status_code == 409
    assert reserve(client, a, slots[2], slots[0]).json()['booked'] == slots[2]
    assert reserve(client, a, None, slots[0]).status_code == 409
    assert reserve(client, a, None, slots[2]).json()['booked'] is None
    assert reserve(client, b, slots[2], slots[1]).is_success


def test_check_in(client, registered, monkeypatch, db):
    person = make(client, registered)
    path, headers = person
    state = client.get(path+'/slots', headers=headers).json()
    slot = state['slots'][0]
    assert reserve(client, person, slot).is_success
    dept = db.query(Department).filter_by(code='general').one()
    with pytest.raises(ap.HTTPException) as conflict:
        ap.protect_bookings(db, dept, '23:00 - 23:30')
    assert conflict.value.status_code == 409
    db.rollback()
    url = '/aftercare/appointments?day='+state['date']
    assert client.get(url, headers=headers).status_code == 401
    rows = client.get(url).json()
    assert len(rows)==1 and rows[0]['time']==slot and 'phone' not in rows[0]
    check = path+'/check-in'
    body = dict(time=slot)
    assert client.post(check, json=body).status_code == 409
    future = (ap.now()+timedelta(days=3)).replace(hour=6)
    monkeypatch.setattr(ap, 'now', lambda: future)
    assert client.post(check, headers=headers, json=body).status_code == 401
    assert client.post(check, json=body).is_success
    assert client.post(check, json=body).status_code == 409
    assert client.get(path+'/slots', headers=headers).json()['checked_in']
    assert reserve(client, person, None, slot).status_code == 409


def test_opd_hours():
    assert ap.hours('9 AM - 10 AM') == ['09:00','09:30']
    assert ap.hours('13:15 to 14:00') == ['13:15']
    assert ap.hours('12 PM – 12:30 PM') == ['12:00']
    assert not ap.hours('Closed') and not ap.hours('25:00 - 26:00')
