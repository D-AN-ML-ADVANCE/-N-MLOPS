import os
from datetime import UTC, timedelta

from models.patient import Patient
from models.room_twin import RoomShift
from permissions import Duty, now
from test_rooms_api import (
    _assign,
    _create_room,
    _intake,
    _open_checked_in_shift,
    _role_header,
    _snapshot_room,
)
from test_rooms_api import clear_rooms as clear_rooms


def employee(client, admin):
    created = client.post(
        "/auth/accounts", headers=admin, json=dict(name="Test duty", admin_pin=os.environ["ADMIN_PIN"], role="staff")
    ).json()
    uid = next(
        a["id"]
        for a in client.get("/auth/accounts", headers=admin).json()["accounts"]
        if a["employee_code"] == created["employee_code"]
    )
    token = client.post("/auth/staff-login", json=created).json()["access_token"]
    return uid, {"Authorization": "Bearer " + token}


def accept(client, shift, auth):
    path = f"/rooms/shifts/{shift['id']}/check-in"
    res = client.post(path, headers=auth)
    assert res.status_code == 200, res.text
    assert client.get("/operations/me", headers=auth).json()["duty"]["ready"]


def test_scope_handover_and_overload(client, db):
    admin = _role_header(client, "admin")
    uid, first = employee(client, admin)
    other, second = employee(client, admin)
    assert client.get("/patients", headers=first).status_code == 403
    room = _create_room(client, "P871", "general")
    shift = _open_checked_in_shift(client, room["id"])
    other_room = _create_room(client, "P872", "general")
    _open_checked_in_shift(client, other_room["id"])
    data = dict(admin_pin=os.environ["ADMIN_PIN"], shift=shift["id"], employee=uid, job="doctor", department="general")
    assert client.post("/operations/roster", json=data, headers=first).status_code == 403
    assert client.post("/operations/roster", json=data, headers=admin).status_code == 200
    assert client.post("/operations/roster", json=data, headers=admin).status_code == 409
    assert client.get("/operations/me", headers=first).json()["duty"]["job"] == "doctor"
    assert client.get("/patients", headers=first).status_code == 403
    assert not _snapshot_room(client, "general", "P871")[1]["eligible"]
    assert client.post(f"/rooms/shifts/{shift['id']}/check-in", headers=admin).status_code == 403
    accept(client, shift, first)
    matrix = client.get("/rooms/permission-matrix", headers=first).json()["rooms"]
    assert len(matrix) == 1 and matrix[0]["roles"]["staff"] and matrix[0]["code"] == "P871"
    for code, phone in [("P871", "9000000021"), ("P872", "9000000022")]:
        patient = _intake(client, phone).json()["id"]
        _assign(client, patient, _snapshot_room(client, "general", code)[1])
    assert len(client.get("/patients", headers=first).json()) == 1
    assert client.put(f"/patients/{patient}/call", headers=first).status_code == 403
    assert client.get("/aftercare/pharmacy", headers=first).status_code == 403
    assert client.get("/operations/board", headers=first).status_code == 403
    board = client.get("/operations/board", headers=admin).json()
    assert "9000000021" not in str(board)
    assert client.get("/operations/live", headers=first).status_code == 403
    live = client.get("/operations/live", headers=admin).json()
    assert (
        [r["id"] for r in live["shifts"]] == [r["id"] for r in board["shifts"]]
        and "models" not in live
        and "report" not in live
    )
    assert client.get("/operations/me", headers=first).json()["duty"]["employee_name"] == "Test duty"
    s = next(x for x in board["shifts"] if x["id"] == shift["id"])
    current = next(r for r in live["shifts"] if r["id"] == shift["id"])
    assert current["waiting"] == s["waiting"] == 1
    assert current["covered"] == ["general"] and current["duties"] == s["duties"]
    change = dict(shift=s["id"], version=s["version"], accepting=False, admin_pin=data["admin_pin"])
    assert client.post("/operations/intake", headers=admin, json=change).status_code == 200
    assert client.post("/operations/intake", headers=admin, json=change).status_code == 409
    data.update(employee=other, replace=s["duties"][0]["id"])
    assert client.post("/operations/roster", headers=admin, json=data).status_code == 200
    assert client.get("/patients", headers=first).status_code == 403
    assert client.get("/patients", headers=second).status_code == 403
    preview = client.get("/operations/me", headers=second).json()["duty"]
    assert not preview["ready"] and preview["workload"]["waiting"] == 1
    pending = client.get("/operations/board", headers=admin).json()
    row = next(x for x in pending["shifts"] if x["id"] == shift["id"])
    assert row["issues"] and not row["covered"] and not row["accepting"]
    assert pending["activity"]["denied"] > 0
    accept(client, shift, second)
    assert client.get("/patients", headers=second).status_code == 200
    db.get(RoomShift, shift["id"]).close_at = now() - timedelta(minutes=1)
    db.commit()
    assert client.get("/patients", headers=second).status_code == 403
    assert {"room": "P871", "waiting": 1} in client.get("/operations/board", headers=admin).json()["unstaffed"]
    assert any(a["action"] == "handover" for a in client.get("/operations/board", headers=admin).json()["audit"])
    db.query(Duty).filter(Duty.employee.in_([uid, other])).delete()
    db.commit()


def test_model_versions(client, db):
    admin = _role_header(client, "admin")
    pin = {"admin_pin": os.environ["ADMIN_PIN"]}
    assert client.post("/operations/train", headers=admin, json=pin).status_code == 409
    for i in range(40):
        start = now() - timedelta(minutes=(40 - i) * 10)
        db.add(
            Patient(
                name="Sample",
                age=35,
                phone="9000000023",
                department="general",
                token_number=i + 1,
                created_at=start,
                called_at=start + timedelta(minutes=5),
                status="completed",
            )
        )
    db.commit()
    assert client.post("/operations/train", headers=admin, json=pin).status_code == 200

    def models():
        return client.get("/operations/board", headers=admin).json()["models"]

    version = models()["versions"][0]
    assert version["mae"] == 0 and version["samples"] == 8
    for selected in [version["id"], 0]:
        assert client.post("/operations/model", headers=admin, json=dict(**pin, version=selected)).status_code == 200
        assert models()["active"] == selected
        snapshot = client.get("/rooms/snapshot?service=general").json()
        if selected:
            assert snapshot["forecast"] == dict(version=selected, minutes=5, fallback=False)
            assert models()["monitoring"]["samples"] == 0
            from wait_model import WaitModel

            db.get(WaitModel, selected).trained = now() - timedelta(days=1)
            db.query(Patient).filter_by(phone="9000000023").update({Patient.called_at: now()})
            db.commit()
            assert models()["monitoring"]["alert"]
        else:
            assert "forecast" not in snapshot and models()["monitoring"] is None


def test_roles_on_real_endpoints(client, db):
    admin = _role_header(client, "admin")
    room = _create_room(client, "P873", "general")
    shift = _open_checked_in_shift(client, room["id"])
    pin = dict(admin_pin=os.environ["ADMIN_PIN"])
    headers = {}
    for job in ("desk", "dispatch", "doctor", "lab", "pharmacy", "nurse"):
        uid, headers[job] = employee(client, admin)
        payload = dict(**pin, shift=shift["id"], employee=uid, job=job, department="general")
        res = client.post("/operations/roster", json=payload, headers=admin)
        assert res.status_code == 200, res.text
        assert not client.get("/operations/me", headers=headers[job]).json()["duty"]["ready"]
        accept(client, shift, headers[job])
    patient = _intake(client, "9000000033").json()["id"]
    _assign(client, patient, _snapshot_room(client, "general", "P873")[1])
    for job in ("desk", "dispatch", "nurse", "pharmacy", "lab"):
        assert client.put(f"/patients/{patient}/consult", headers=headers[job]).status_code == 403
        assert (
            client.post(f"/rooms/visits/{patient}/events", json={"type": "consult"}, headers=headers[job]).status_code
            == 403
        )
    assert client.put(f"/patients/{patient}/consult", headers=admin).status_code == 403
    assert client.put("/patients/call-next?department=general", headers=headers["nurse"]).status_code == 200
    assert client.put(f"/patients/{patient}/consult", headers=headers["doctor"]).status_code == 200
    assert db.get(Patient, patient).called_at is not None
    assert db.get(Patient, patient).consulted_at is not None
    res = client.post(f"/rooms/visits/{patient}/clinical/orders", json={"type": "lab"}, headers=headers["doctor"])
    assert res.status_code == 201, res.text
    step = res.json()["id"]
    assert client.get("/operations/orders", headers=headers["lab"]).json()[0]["id"] == step
    assert client.post(f"/rooms/clinical/{step}/complete", headers=headers["doctor"]).status_code == 403
    assert client.post(f"/rooms/clinical/{step}/complete", headers=headers["lab"]).status_code == 200
    assert client.get("/aftercare/pharmacy", headers=headers["pharmacy"]).status_code == 200
    assert client.get("/rooms/awaiting", headers=headers["desk"]).status_code == 200
    assert client.get("/rooms/transfer-suggestions?service=general", headers=headers["dispatch"]).status_code == 200
    assert client.get("/rooms/transfer-suggestions?service=dental", headers=headers["dispatch"]).status_code == 403
    doctor = db.query(Duty).filter_by(shift=shift["id"], job="doctor").one()
    before = _snapshot_room(client, "general", "P873")[1]
    assert before["eligible"]
    assert (
        client.post(
            f"/auth/accounts/{doctor.employee}/action", headers=admin, json=dict(**pin, action="disable")
        ).status_code
        == 200
    )
    after = _snapshot_room(client, "general", "P873")[1]
    assert not after["eligible"] and after["room_version"] > before["room_version"]
    entry = db.query(Duty).filter_by(shift=shift["id"], job="desk").one()
    assert client.post("/operations/end", headers=admin, json=dict(**pin, duty=entry.id)).status_code == 200
    assert client.get("/rooms/awaiting", headers=headers["desk"]).status_code == 403
    db.query(Duty).filter_by(shift=shift["id"]).delete()
    db.commit()


def test_export_restricted_in_production(client, monkeypatch):
    admin = _role_header(client, "admin")
    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.delenv("IDENTIFIED_EXPORT_ADMINS", raising=False)
    assert client.get("/admin/export/today.csv", headers=admin).status_code == 403
    assert client.get("/patients").status_code == 403
    monkeypatch.setenv("IDENTIFIED_EXPORT_ADMINS", os.environ["ADMIN_CODE"])
    assert client.get("/admin/export/today.csv", headers=admin).status_code == 200


def test_profession_and_restricted_duty(client, db):
    admin = _role_header(client, "admin")
    pin = os.environ["ADMIN_PIN"]

    def issue(role, job):
        return client.post(
            "/auth/accounts", headers=admin, json=dict(name="Test title", admin_pin=pin, role=role, job=job)
        )

    assert issue("hospital", "doctor").status_code == 422
    assert issue("staff", "admin").status_code == 422
    creds = issue("staff", "doctor").json()
    auth = {"Authorization": "Bearer " + client.post("/auth/staff-login", json=creds).json()["access_token"]}
    board = client.get("/operations/board", headers=admin).json()
    staff = next(s for s in board["staff"] if s["code"] == creds["employee_code"])
    assert staff["job"] == "doctor"
    room = _create_room(client, "P854", "general")
    shift = _open_checked_in_shift(client, room["id"])
    body = dict(admin_pin=pin, employee=staff["id"], shift=shift["id"], job="doctor", department="general")

    def roster(**changes):
        return client.post("/operations/roster", headers=admin, json={**body, **changes})

    assert roster(job="desk").status_code == 409
    assert roster(blocked=["dispense"]).status_code == 422
    pid = _intake(client, "9000000083").json()["id"]
    _assign(client, pid, _snapshot_room(client, "general", "P854")[1])
    assert roster(blocked=["call", "consult", "plan"]).status_code == 200
    accept(client, shift, auth)
    assert not _snapshot_room(client, "general", "P854")[1]["eligible"]
    assert client.get("/patients", headers=auth).status_code == 200
    assert client.put(f"/patients/{pid}/call", headers=auth).status_code == 403
    assert client.put("/patients/call-next?department=general", headers=auth).status_code == 403
    assert client.post(f"/rooms/visits/{pid}/events", json={"type": "call"}, headers=auth).status_code == 403
    assert client.post(f"/aftercare/visits/{pid}", json={}, headers=auth).status_code == 403
    old = db.query(Duty).filter_by(employee=staff["id"]).one()
    assert roster(replace=old.id, blocked=["consult"]).status_code == 200
    assert client.put(f"/patients/{pid}/call", headers=auth).status_code == 200
    assert client.put(f"/patients/{pid}/consult", headers=auth).status_code == 403
    db.query(Duty).filter_by(employee=staff["id"]).delete()
    db.commit()


def test_desk_scope_with_shared_room(client, db):
    from models.room_twin import Assignment, RoomService

    admin = _role_header(client, "admin")
    desk = _create_room(client, "P850", "general")
    other = _create_room(client, "P851", "dental")
    shared = _create_room(client, "P852", "dental")
    shift = _open_checked_in_shift(client, desk["id"])
    db.add(RoomService(room_id=shared["id"], service_code="general", avg_minutes=8))
    db.commit()
    visible = _intake(client, "9000000075", service="general").json()["id"]
    private = _intake(client, "9000000076", service="dental").json()["id"]
    for pid in [visible, private]:
        db.add(Assignment(room_id=shared["id"], patient_id=pid, status="active"))
    db.query(Patient).filter(Patient.id.in_([visible, private])).update({"status": "waiting"})
    db.commit()
    for job in ("desk", "dispatch", "nurse"):
        uid, auth = employee(client, admin)
        payload = dict(
            admin_pin=os.environ["ADMIN_PIN"], shift=shift["id"], employee=uid, job=job, department="general"
        )
        assert client.post("/operations/roster", headers=admin, json=payload).status_code == 200
        accept(client, shift, auth)
        directory = client.get("/rooms", headers=auth).json()
        expected = {desk["id"]} if job == "nurse" else {desk["id"], shared["id"]}
        assert {r["id"] for r in directory} == expected
        assert client.get(f"/rooms/{other['id']}/queue", headers=auth).status_code == 403
        queue = client.get(f"/rooms/{shared['id']}/queue", headers=auth)
        if job == "nurse":
            assert queue.status_code == 403
        else:
            assert [item["id"] for item in queue.json()] == [visible]
            assert "9000000076" not in queue.text
        db.query(Duty).filter_by(employee=uid).delete()
        db.commit()


def test_cancel_future_shift_then_change_profession(client, db):
    admin = _role_header(client, "admin")
    uid, auth = employee(client, admin)
    room = _create_room(client, "P879", "general")
    pin = dict(admin_pin=os.environ["ADMIN_PIN"])
    start = now() + timedelta(hours=2)
    created = client.post(
        "/rooms/shifts",
        headers=admin,
        json=dict(
            room_id=room["id"],
            staff_name="Test",
            open_at=start.isoformat() + "Z",
            close_at=(start + timedelta(hours=2)).isoformat() + "Z",
            accepts_new=True,
        ),
    )
    assert created.status_code == 201, created.text
    sid = created.json()["id"]
    assert (
        client.post(
            "/operations/roster",
            headers=admin,
            json=dict(**pin, employee=uid, shift=sid, job="doctor", department="general"),
        ).status_code
        == 200
    )
    path = f"/auth/accounts/{uid}/action"
    payload = dict(**pin, action="profession", job="nurse")
    assert client.post(path, headers=admin, json=payload).status_code == 409
    row = next(s for s in client.get("/operations/board", headers=admin).json()["shifts"] if s["id"] == sid)
    cancel = dict(**pin, shift=sid, version=row["version"])
    assert client.post("/operations/cancel-shift", headers=auth, json=cancel).status_code == 403
    assert (
        client.post(
            "/operations/cancel-shift", headers=admin, json={**cancel, "version": row["version"] + 1}
        ).status_code
        == 409
    )
    assert client.post("/operations/cancel-shift", headers=admin, json=cancel).status_code == 200
    assert db.query(Duty).filter_by(employee=uid, ended=None).count() == 0
    assert client.post(path, headers=admin, json=payload).status_code == 200
    assert client.get("/operations/me", headers=auth).status_code in (401, 403)
    db.query(Duty).filter_by(employee=uid).delete()
    db.commit()


def test_vietnam_midnight():
    from datetime import date, datetime

    from database import hospital_day_of
    from rooms_api import HOSPITAL_TIMEZONE

    assert hospital_day_of(datetime(2026, 12, 31, 16, 59, 59)) == date(2026, 12, 31)
    boundary = datetime(2026, 12, 31, 17, 0, tzinfo=UTC)
    assert hospital_day_of(boundary) == date(2027, 1, 1)
    assert boundary.astimezone(HOSPITAL_TIMEZONE).hour == 0
