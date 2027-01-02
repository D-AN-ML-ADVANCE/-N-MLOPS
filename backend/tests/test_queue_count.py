from models.patient import Patient


def test_department_rank_matches_priority_and_token_order(client, db, registered):
    ids = []
    for i, priority in enumerate(('regular', 'elderly', 'pregnant', 'emergency', 'follow_up', 'regular')):
        pid = registered(phone=f'916000000{i}')['id']
        ids.append(pid)
        db.get(Patient, pid).priority = priority
        db.commit()
    registered(phone='9160000006', department='dental')
    for index, expected in enumerate([5, 2, 3, 1, 4, 6]):
        data = client.get(f'/patients/{ids[index]}/queue-status').json()
        assert data['queue_position'] == expected
        assert data['patients_ahead'] == expected - 1
