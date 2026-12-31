"""Staff care workflows on the temporary SQLite database from conftest."""
from datetime import timedelta

import pytest

import appointments as ap
from conftest import patient_headers
from models import Department, User
from operations import OperationAudit, StaffProfile


@pytest.fixture
def actions(client, db):
    last = db.query(OperationAudit.id).order_by(OperationAudit.id.desc()).first()
    rows = db.query(OperationAudit.action).filter(OperationAudit.id > (last[0] if last else 0))
    return lambda: [action for action, in rows.order_by(OperationAudit.id)]


@pytest.fixture
def grant(client, db, monkeypatch):
    user = db.query(User).filter_by(employee_code='DR-101').one()
    original = user.department_id
    profile = db.get(StaffProfile, user.id)
    previous = profile.capabilities if profile else None
    if not profile:
        profile = StaffProfile(user_id=user.id)
        db.add(profile)

    def assign(action, department='general'):
        monkeypatch.setenv('QL_OPERATIONS_V2', '1')
        user.department_id = db.query(Department.id).filter_by(code=department).scalar()
        profile.capabilities = action
        db.commit()

    yield assign
    user.department_id = original
    if previous is None:
        db.delete(profile)
    else:
        profile.capabilities = previous
    db.commit()


@pytest.fixture
def consultation(client, registered, monkeypatch):
    monkeypatch.setenv('QL_OPERATIONS_V2', '0')
    visit = registered()
    pid = visit['id']
    for action in ('call', 'consult'):
        assert client.put(f'/patients/{pid}/{action}').is_success
    return pid, dict(expected_department='general', expected_token=visit['token_number'])


def test_handoff_requires_source_and_separate_clinical_permission(client, consultation, grant, actions):
    pid, snapshot = consultation
    send = f'/care/{pid}/send'
    order = dict(snapshot, target='p202')
    grant('clinical')
    assert client.post(send, json=order).status_code == 403
    grant('doctor', 'dental')
    assert client.post(send, json=order).status_code == 403
    grant('doctor')
    assert client.post(send, json=order).is_success
    assert client.get('/care/pending').status_code == 403
    grant('clinical')
    step, = client.get('/care/pending').json()
    path = f"/care/steps/{step['step_id']}/return"
    grant('clinical', 'dental')
    assert client.get('/care/pending').json() == []
    assert client.post(path).status_code == 403
    grant('doctor')
    assert client.post(path).status_code == 403
    grant('clinical')
    assert client.post(path).is_success
    assert client.get('/care/pending').json() == []
    assert actions() == ['care.send', 'care.return']


def test_prescription_source_and_appointment_destination(client, consultation, grant, monkeypatch, actions):
    pid, snapshot = consultation
    path = f'/aftercare/visits/{pid}'
    rx = dict(rx_ref='Rx_21-Z.1')
    due = ap.now() + timedelta(days=3)
    plan = dict(snapshot, **rx, follow_up_department='dental', follow_up_date=str(due.date()))
    owner = patient_headers(client, '9000000001')
    grant('pharmacy')
    assert client.post(path, json=plan).status_code == 403
    grant('doctor', 'dental')
    assert client.post(path, json=plan).status_code == 403
    grant('doctor')
    assert client.post(path, json=plan).is_success
    assert client.get(path).is_success
    grant('doctor', 'dental')
    assert client.get(path).status_code == 403
    assert client.get(path, headers=owner).json()['rx_ref'] == rx['rx_ref']
    monkeypatch.setenv('QL_OPERATIONS_V2', '0')
    assert client.put(f'/patients/{pid}/complete').is_success
    slots = path + '/slots'
    time = client.get(slots, headers=owner).json()['slots'][0]
    assert client.post(slots, headers=owner, json=dict(time=time, expected=None)).is_success
    monkeypatch.setattr(ap, 'now', lambda: due)
    pharmacy = '/aftercare/pharmacy'
    dispense = path + '/dispense'
    bookings = f'/aftercare/appointments?day={due.date()}'
    check = path + '/check-in'
    grant('intake')
    assert client.get(pharmacy).status_code == 403
    assert client.post(dispense, json=rx).status_code == 403
    assert client.get(bookings).json() == []
    assert client.post(check, json=dict(time=time)).status_code == 403
    grant('pharmacy', 'dental')
    assert client.get(pharmacy).json() == []
    assert client.post(dispense, json=rx).status_code == 403
    assert client.get(bookings).status_code == 403
    assert client.post(check, json=dict(time=time)).status_code == 403
    grant('pharmacy')
    assert client.get(pharmacy).json()[0]['patient_id'] == pid
    assert client.post(dispense, json=rx).is_success
    grant('intake', 'dental')
    assert client.get(bookings).json()[0]['patient_id'] == pid
    assert client.post(check, json=dict(time=time)).is_success
    assert actions() == ['aftercare.create', 'aftercare.dispense', 'appointment.check_in']
