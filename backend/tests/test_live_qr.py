import pytest
from models.patient import Patient

VERIFY = '/rooms/visits/qr/verify'


@pytest.mark.parametrize('change', ['deleted', 'phone', 'department', 'status', 'visit_id'])
def test_staff_qr_requires_current_visit(client, db, registered, change):
    pid = registered()['id']
    body = client.get(f'/rooms/visits/{pid}/qr').json()
    patient = db.get(Patient, pid)
    if change == 'deleted':
        db.delete(patient)
    elif change == 'visit_id':
        body['visit_id'] += 1
    else:
        setattr(patient, change, dict(phone='9000000002', department='dental', status='completed')[change])
    db.commit()
    result = client.post(VERIFY, json=body)
    assert result.json() == dict(valid=False, verified=False, payload=None, visit_id=None)
