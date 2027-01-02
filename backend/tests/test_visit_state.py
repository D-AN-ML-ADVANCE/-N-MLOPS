"""Clock boundaries and live permission changes on isolated accounts."""
from datetime import timedelta, datetime

import pytest

import appointments as ap
from models import User
from test_appointments import make, reserve


@pytest.mark.parametrize('minutes,status', [(-1, 'booked'), (0, 'due'), (29, 'due'), (30, 'late'), (1440, 'missed')])
def test_change_window(client, registered, monkeypatch, minutes, status):
    person = make(client, registered)
    path, owner = person
    state = client.get(path+'/slots', headers=owner).json()
    assert state['mutable'] and state['status']=='available'
    slot = state['slots'][0]
    assert reserve(client, person, slot).is_success
    moment = datetime.fromisoformat(state['date']+'T'+slot).replace(tzinfo=ap.HOSPITAL_TIMEZONE)+timedelta(minutes=minutes)
    monkeypatch.setattr(ap, 'now', lambda: moment)
    result = client.get(path+'/slots', headers=owner).json()
    assert result['status']==status and result['mutable']==(minutes<0)
    assert client.get('/aftercare/appointments?day='+state['date']).json()[0]['status']==status
    if minutes >= 0:
        assert not result['slots']
        assert reserve(client, person, None, slot).status_code==409
    if status in ('due','late'):
        assert client.post(path+'/check-in', json={'time':slot}).is_success
        assert client.get(path+'/slots', headers=owner).json()['status']=='checked_in'


@pytest.mark.parametrize('change', ['disabled','reassigned'])
def test_employee_session_rechecked(client, registered, db, change):
    path, owner = make(client, registered)
    user = db.query(User).filter_by(employee_code='DR-101').one()
    try:
        if change=='disabled':
            user.is_active=False
        else:
            user.role='hospital'
        db.commit()
        assert client.get('/aftercare/pharmacy').status_code == 401
        assert client.get(path).status_code == 401
        assert client.get(path, headers=owner).status_code == 200
        assert client.get('/patients/by-phone/9000000011').json() == client.get('/patients/by-phone/9000000011', headers={'Authorization':''}).json()
    finally:
        user.is_active=True
        user.role='staff'
        db.commit()
