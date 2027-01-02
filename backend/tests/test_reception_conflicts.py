"""Reception cancellation must apply to the visit as viewed."""

import pytest

from test_rooms_api import (
    _assign, _intake, _seeded_rooms, _snapshot_room, clear_rooms,
)


@pytest.fixture
def waiting(client, clear_rooms):
    _seeded_rooms(client)
    pid = _intake(client, '9100010710').json()['id']
    room = _snapshot_room(client, 'general', 'P101')[1]
    assignment = _assign(client, pid, room)
    return pid, dict(type='cancel', expected_status='waiting',
                     expected_assignment_id=assignment['assignment_id'], idempotency_key='desk-cancel')


def test_assignment_after_view_and_cancel_replay(client, waiting):
    pid, cancel = waiting
    url = f'/rooms/visits/{pid}/events'
    stale = dict(type='cancel', expected_status='awaiting_assignment')
    assert client.post(url, json=stale).status_code == 409
    for _ in range(2):
        assert client.post(url, json=cancel).json()['status'] == 'cancelled'
    assert client.post(url, json=dict(type='skip', idempotency_key='desk-cancel')).status_code == 409


def test_transfer_after_view(client, waiting):
    pid, cancel = waiting
    src, dst = [_snapshot_room(client, 'general', code)[1] for code in ('P101', 'P102')]
    moved = client.post('/rooms/assignments/transfer', json=dict(
        patient_id=pid, to_room_id=dst['room_id'], reason='load balance',
        expected_from_version=src['room_version'], expected_to_version=dst['room_version'],
    ))
    assert moved.status_code == 200, moved.text
    url = f'/rooms/visits/{pid}/events'
    assert client.post(url, json=cancel).status_code == 409
    assert client.post(url, json={'type': 'call'}).json()['room_code'] == 'P102'


def test_call_after_view_and_legacy_cancel(client, waiting):
    pid, cancel = waiting
    url = f'/rooms/visits/{pid}/events'
    call = dict(type='call', idempotency_key='doctor-call')
    assert client.post(url, json=call).json()['status'] == 'called'
    assert client.post(url, json=dict(cancel, idempotency_key='doctor-call')).status_code == 409
    assert client.post(url, json=cancel).status_code == 409
    assert client.post(url, json={'type': 'cancel'}).json()['status'] == 'cancelled'


def test_awaiting_cancel(client, clear_rooms):
    pid = _intake(client, '9100010711').json()['id']
    url = f'/rooms/visits/{pid}/events'
    assert client.post(url, json=dict(type='cancel', expected_status='waiting')).status_code == 409
    cancel = dict(type='cancel', expected_status='awaiting_assignment', idempotency_key='awaiting')
    for _ in range(2):
        assert client.post(url, json=cancel).json()['status'] == 'cancelled'
