from datetime import datetime, timedelta

import rooms_api
from database import SessionLocal
from models.room_twin import Room, RoomShift
from test_rooms_api import _role_header, clear_rooms


def test_legacy_inventory_and_check_in(client, monkeypatch, clear_rooms):
    now = datetime(2027, 1, 1, 9)
    monkeypatch.setattr(rooms_api, '_utcnow', lambda: now)
    monkeypatch.setenv('QL_OPERATIONS_V2', '0')
    admin = _role_header(client, 'admin')
    url = '/rooms/shifts/legacy'
    with SessionLocal() as db:
        ids = []
        for i, (start, end) in enumerate([(1, 2), (0, 1), (1, 2), (-1, 0), (-1, 1), (-1, 1)]):
            room = Room(code=f'L{i}', name=f'Room {i}', department_code='general', is_active=i != 5)
            db.add(room)
            db.flush()
            shift = RoomShift(room_id=room.id, staff_name='A', status='closed' if i == 4 else 'open',
                              open_at=now + timedelta(hours=start), close_at=now + timedelta(hours=end))
            db.add(shift)
            db.flush()
            ids.append(shift.id)
        db.commit()

    for role in ('staff', 'hospital'):
        assert client.get(url, headers=_role_header(client, role)).status_code == 403
    data = client.get(url, headers=admin).json()
    assert data['as_of'] == now.isoformat()
    assert [s['id'] for s in data['shifts']] == [ids[1], ids[0], ids[2]]

    def check(i):
        return client.post(f'/rooms/shifts/{ids[i]}/check-in', headers=admin)

    for i in (0, 3, 4, 5):
        assert check(i).status_code == 409
    confirmed = check(1).json()
    assert confirmed['checked_in_at'] == now.isoformat()
    assert client.get(url, headers=admin).json()['shifts'][0] == confirmed
    monkeypatch.setattr(rooms_api, '_utcnow', lambda: now + timedelta(hours=1))
    assert check(1).json() == confirmed
    monkeypatch.setenv('QL_OPERATIONS_V2', '1')
    assert client.get(url, headers=admin).status_code == 404
