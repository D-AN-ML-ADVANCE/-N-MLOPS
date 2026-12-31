import pytest

import rotate_staff_pin
from auth import hash_pin
from models.user import PortalAccess, User


@pytest.mark.parametrize('role', ['admin', 'hospital', 'staff'])
def test_rotate_revokes_session(client, db, monkeypatch, capsys, role):
    code = 'ROTATE-' + role.upper()
    user = User(employee_code=code, role=role, name='Test', pin_hash=hash_pin('123456'))
    db.add(user)
    db.flush()
    uid = user.id
    if role != 'admin':
        db.add(PortalAccess(user_id=uid, rooms='C08', revision=4))
    db.commit()

    def login(pin):
        return client.post('/auth/staff-login', json={'employee_code': code, 'pin': pin})

    def access(token):
        return client.get('/auth/map-access', headers={'Authorization': 'Bearer ' + token})

    token = login('123456').json()['access_token']
    assert access(token).status_code == 200
    monkeypatch.setattr(rotate_staff_pin.getpass, 'getpass', lambda _: '01234567')
    assert rotate_staff_pin.main([code]) == 0
    captured = capsys.readouterr()
    assert '01234567' not in captured.out + captured.err
    assert access(token).status_code == 401
    assert login('123456').status_code == 401
    assert access(login('01234567').json()['access_token']).status_code == 200
    grant = db.get(PortalAccess, uid)
    assert (grant.rooms, grant.revision) == (('', 1) if role == 'admin' else ('C08', 5))


@pytest.mark.parametrize('inputs', [('1234567',), ('１２３４５６７８',), ('01234567', '01234568')])
def test_invalid_input_never_opens_db(monkeypatch, inputs):
    answers = iter(inputs)
    monkeypatch.setattr(rotate_staff_pin.getpass, 'getpass', lambda _: next(answers))
    monkeypatch.setattr(rotate_staff_pin, 'SessionLocal', None)
    assert rotate_staff_pin.main(['ADM-001']) == 1
