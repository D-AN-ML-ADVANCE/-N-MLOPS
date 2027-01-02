"""Use the temporary SQLite database configured in conftest."""
from datetime import datetime, timedelta, timezone

import pytest

from models.patient import Patient
from models.room_twin import Assignment, Room, RoomService, RoomShift
from queue_eta import snapshot


START = datetime(2026, 12, 30, 18, 30)
NOW = datetime(2026, 12, 31, 7)


@pytest.fixture
def visit(client, db):
    room = Room(code='ETA1', name='Test')
    other = Room(code='ETA2', name='Other')
    db.add_all([room, other])
    db.flush()
    db.add(RoomShift(room_id=room.id, staff_name='Test', open_at=START, close_at=START + timedelta(days=1),
                     checked_in_at=START, status='open'))
    db.add(RoomService(room_id=room.id, service_code='eta', avg_minutes=10))

    def add(token, priority='regular', status='waiting', target=room, created=NOW, **fields):
        patient = Patient(name='Private', phone='0900000000', age=35, department='eta',
                          token_number=token, status=status, priority=priority, created_at=created, **fields)
        db.add(patient)
        db.flush()
        if target:
            db.add(Assignment(room_id=(other if target == 'other' else room).id,
                              patient_id=patient.id, assigned_at=created))
            db.flush()
        return patient

    return add


def test_room_order_and_remaining_time(db, visit):
    mine = visit(5, 'elderly')
    visit(3, 'pregnant')
    visit(8, 'emergency')
    visit(1, 'follow_up')
    visit(2, 'emergency', target='other')
    visit(4, status='skipped')
    visit(6, 'emergency', created=START - timedelta(seconds=1))
    visit(7, status='consulting', created=NOW - timedelta(minutes=4), consulted_at=NOW - timedelta(minutes=4))
    result = snapshot(db, mine, NOW, START)
    assert result == dict(room_code='ETA1', patients_ahead=2, queue_position=3, current_token=7,
                          estimated_wait_minutes=26, eta_at='2026-12-31T07:26:00Z', server_now='2026-12-31T07:00:00Z')
    later = snapshot(db, mine, NOW + timedelta(seconds=61), START)
    assert later['eta_at'] == result['eta_at']
    assert later['estimated_wait_minutes'] == 25


def test_idle_room_countdown(db, visit):
    visit(1)
    mine = visit(2)
    later = snapshot(db, mine, (NOW + timedelta(minutes=12)).replace(tzinfo=timezone.utc), START)
    assert later['eta_at'] == '2026-12-31T07:10:00Z'
    assert later['estimated_wait_minutes'] == 0
    assert later['current_token'] is None
    closed = snapshot(db, mine, START + timedelta(days=1), START)
    assert closed['estimated_wait_minutes'] is None and closed['eta_at'] is None


def test_called_and_unassigned(db, visit):
    assert snapshot(db, visit(1, target=None), NOW, START) is None
    assert snapshot(db, visit(2, status='completed'), NOW, START) is None
    called = visit(3, status='called', called_at=NOW)
    assert snapshot(db, called, NOW, START)['estimated_wait_minutes'] == 0
    assert snapshot(db, visit(4), NOW, START)['estimated_wait_minutes'] == 10
