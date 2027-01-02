"""Executable boundary and parity checks for the queue policy."""
import ast
from datetime import datetime, timedelta
from pathlib import Path

from domain.queue_policy import Entry, estimate, queue_key
from models.patient import Patient
from queue_queries import queue_order


def test_dependency_direction():
    backend = Path(__file__).resolve().parents[1]
    for path in [*(backend / 'domain').rglob('*.py'), backend / 'queue_eta.py', backend / 'queue_queries.py']:
        for node in ast.walk(ast.parse(path.read_text(encoding='utf-8'))):
            if isinstance(node, ast.ImportFrom):
                names = [node.module or '']
            elif isinstance(node, ast.Import):
                names = [alias.name for alias in node.names]
            else:
                continue
            for name in names:
                root = name.partition('.')[0]
                assert root not in {'main', 'rooms_api', 'fastapi'}, (path, name)
                if 'domain' in path.relative_to(backend).parts:
                    import sys
                    assert root in sys.stdlib_module_names | {'domain'}, (path, name)


def test_priority_sql_matches_python_across_services(client, db):
    data = [('regular', 1), ('pregnant', 3), ('elderly', 3), ('emergency', 8), ('follow_up', 2), ('regular', 9)]
    for index, (priority, token) in enumerate(data):
        db.add(Patient(name='Test', age=30, phone='0900000000', department=f'test{index}',
                       priority=priority, token_number=token, status='waiting'))
    db.flush()
    rows = db.query(Patient).filter(Patient.department.like('test%')).order_by(*queue_order()).all()
    assert [p.priority for p in rows] == ['emergency', 'pregnant', 'elderly', 'follow_up', 'regular', 'regular']
    assert queue_key('other', 9, 6) == queue_key('regular', 9, 6)
    assert rows == sorted(reversed(rows), key=lambda p: queue_key(p.priority, p.token_number, p.id))


def test_event_anchor_alias_and_unknown_duration():
    now = datetime(2026, 12, 31, 1)
    current = Entry(1, 'regular', 1, 'consulting', ' GP ', now, None, now)
    ahead = Entry(2, 'pregnant', 2, 'waiting', 'unknown', None, None, now)
    mine = Entry(3, 'elderly', 2, 'waiting', 'general', None, None, now)
    rows = [mine, ahead, current]
    result = estimate(mine, rows, {'general': 5}, on_duty=True)
    assert (result.ahead, result.current_token, result.eta) == (1, 1, now + timedelta(minutes=13))
    assert result.remaining_minutes(now + timedelta(seconds=59)) == 13
    assert result.remaining_minutes(now + timedelta(hours=1)) == 0
    closed = estimate(mine, rows, {}, on_duty=False)
    assert closed.ahead == 1 and closed.remaining_minutes(now) is None
    assert estimate(current, rows, {}, on_duty=False).eta == now
