from conftest import patient_headers
from test_care import clear_handoffs, send
from test_rooms_api import _assign, _intake, _seeded_rooms, _snapshot_room, clear_rooms


def test_owner_map_access(client, clear_rooms):
    _seeded_rooms(client)
    phone = '9350000010'
    visit = _intake(client, phone).json()
    pid = visit['id']
    url = f'/rooms/visits/{pid}/map-access'
    owner = patient_headers(client, phone)
    other = patient_headers(client, '9350000011')
    _, room = _snapshot_room(client, 'general', 'P102')
    _assign(client, pid, room)
    for action, status, code in [(None, 'waiting', None), ('call', 'called', 'P102'),
                                 ('consult', 'consulting', 'P102'), ('complete', 'completed', None)]:
        if action:
            assert client.post(f'/rooms/visits/{pid}/events', json={'type': action}).status_code == 200
        result = client.get(url, headers=owner)
        assert result.status_code == 200
        assert 'no-store' in result.headers['cache-control']
        assert result.json() == dict(patient_id=pid, room_code=code,
                                     token_number=visit['token_number'], status=status)
        if action == 'call':
            assert client.get(url).status_code in (401, 403)  # staff
            assert client.get(url, headers={'Authorization': ''}, params={'phone': phone}).status_code == 401
            denied = client.get(url, headers=other)
            assert denied.status_code == 404
            assert 'no-store' in denied.headers['cache-control']


def test_only_current_care_target(client, registered, clear_handoffs):
    visit = registered()
    pid = visit['id']
    url = f'/rooms/visits/{pid}/map-access'
    owner = patient_headers(client, '9000000001')
    for action in ('call', 'consult'):
        assert client.put(f'/patients/{pid}/{action}').status_code == 200
        assert client.get(url, headers=owner).json()['room_code'] is None
    assert send(client, visit, 'p202', next_targets=['p304']).status_code == 200
    for code in ('P202', 'P304'):
        assert client.get(url, headers=owner).json()['room_code'] == code
        step, = client.get('/care/pending').json()
        assert client.post(f"/care/steps/{step['step_id']}/return").status_code == 200
    assert client.get(url, headers=owner).json()['room_code'] is None
