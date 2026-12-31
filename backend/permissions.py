"""Employee permissions are evaluated from the current roster on each request."""

import os
from datetime import UTC, datetime

from auth import optional_access_token
from database import Base, get_db
from fastapi import Depends, HTTPException, Request
from models.patient import Patient
from models.room_twin import Assignment, ClinicalStep, Room, RoomService, RoomShift
from models.user import User
from sqlalchemy import JSON, Column, DateTime, ForeignKey, Integer, String
from sqlalchemy.orm import Session


def now():
    return datetime.now(UTC).replace(tzinfo=None)


class Duty(Base):
    __tablename__ = "employee_duties"
    id = Column(Integer, primary_key=True)
    employee = Column(Integer, nullable=False, index=True)
    shift = Column(Integer, nullable=False, index=True)
    job = Column(String, nullable=False)
    department = Column(String, nullable=False)
    ended = Column(DateTime)
    created = Column(DateTime, default=now)


class Audit(Base):
    __tablename__ = "operations_audit"
    id = Column(Integer, primary_key=True)
    at = Column(DateTime, default=now, index=True)
    actor = Column(Integer, nullable=False)
    action = Column(String, nullable=False)
    target = Column(String, nullable=False)
    outcome = Column(String, default="ok")


def log(db, actor, action, target, outcome="ok"):
    db.add(Audit(actor=int(actor), action=action, target=str(target), outcome=outcome))


JOBS = {
    "desk": "Lễ tân",
    "nurse": "Điều dưỡng",
    "doctor": "Bác sĩ",
    "lab": "Kỹ thuật viên",
    "pharmacy": "Dược sĩ",
    "dispatch": "Điều phối",
}
DESK = {"desk", "dispatch"}
CLINIC = {"doctor", "nurse"}
RULES = {
    "call-next": CLINIC,
    "call": CLINIC,
    "skip": CLINIC,
    "absent": CLINIC,
    "priority": CLINIC,
    "consult": {"doctor"},
    "complete": {"doctor"},
    "send": {"doctor"},
    "orders": {"doctor"},
    "plan": {"doctor"},
    "cancel": DESK,
    "requeue": DESK,
    "assignments": DESK,
    "transfer": DESK,
    "awaiting": DESK,
    "transfer-suggestions": DESK,
    "qr": DESK,
    "verify": DESK,
    "visits": {"desk"},
    "pending": {"lab"},
    "return": {"lab"},
    "pharmacy": {"pharmacy"},
    "dispense": {"pharmacy"},
    "appointments": {"desk"},
    "check-in": {"desk"},
    "signal": CLINIC | {"lab"},
    "queue": DESK | CLINIC,
    "patients": DESK | CLINIC,
    "journey": DESK | CLINIC,
    "{patient_id}": DESK | CLINIC,
    "queue-status": DESK | CLINIC,
}


class StaffProfile(Base):
    __tablename__ = "staff_professions"
    employee = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    job = Column(String, nullable=False)


class Restriction(Base):
    __tablename__ = "duty_restrictions"
    duty_id = Column(Integer, ForeignKey("employee_duties.id", ondelete="CASCADE"), primary_key=True)
    blocked = Column(JSON, nullable=False)


FUNCTIONS = {
    "call": "Gọi số",
    "skip": "Bỏ qua lượt",
    "absent": "Ghi nhận vắng",
    "priority": "Xác nhận ưu tiên",
    "consult": "Bắt đầu khám",
    "complete": "Kết thúc khám",
    "send": "Chuyển khoa hoặc gửi đi cận lâm sàng",
    "orders": "Tạo chỉ định tại phòng",
    "plan": "Lập kế hoạch sau khám",
    "cancel": "Hủy lượt",
    "requeue": "Đưa lại vào hàng đợi",
    "assignments": "Phân phòng",
    "transfer": "Chuyển phòng",
    "verify": "Xác minh QR",
    "visits": "Tiếp nhận tại quầy",
    "return": "Xác nhận kết quả",
    "dispense": "Xác nhận cấp thuốc",
    "check-in": "Xác nhận lịch tái khám",
}


def functions(job):
    return {k: v for k, v in FUNCTIONS.items() if job in RULES[k]}


def blocked(db, duty):
    row = db.get(Restriction, duty.id)
    return row.blocked if row else []


def active(db, uid):
    instant = now()
    return (
        db.query(Duty, RoomShift, Room)
        .join(RoomShift, RoomShift.id == Duty.shift)
        .join(Room, Room.id == RoomShift.room_id)
        .filter(
            Duty.employee == uid,
            Duty.ended.is_(None),
            Room.is_active.is_(True),
            RoomShift.status == "open",
            RoomShift.open_at <= instant,
            RoomShift.close_at > instant,
        )
        .first()
    )


def deny():
    raise HTTPException(403, "Ngoài chức trách, khoa, phòng hoặc ca được giao.")


def check_patient(db, patient):
    duty = db.info.get("duty")
    if not duty or patient is None:
        return
    if patient.department != duty.department:
        deny()
    if (
        duty.job in CLINIC
        and not db.query(Assignment.id)
        .filter_by(patient_id=patient.id, status="active", room_id=db.info["room"].id)
        .first()
    ):
        deny()


def room_scope(db, query):
    """Quầy dùng các phòng phục vụ khoa. Các chức danh khác chỉ thấy phòng trực."""
    duty = db.info.get("duty")
    query = query.filter(Room.is_active.is_(True))
    if not duty:
        return query
    if duty.job not in DESK:
        return query.filter(Room.id == db.info["room"].id)
    return query.filter(
        (Room.department_code == duty.department) | Room.services.any(RoomService.service_code == duty.department)
    )


def scoped(db, query):
    duty = db.info.get("duty")
    if duty:
        query = query.filter(Patient.department == duty.department)
        if duty.job in CLINIC:
            query = query.filter(
                Patient.id.in_(db.query(Assignment.patient_id).filter_by(status="active", room_id=db.info["room"].id))
            )
    return query


def number(raw):
    try:
        value = int(str(raw))
        if 0 < value <= 2147483647:
            return value
    except ValueError:
        pass
    raise HTTPException(422, "Invalid identifier")


async def action_body(request: Request):
    route = request.scope["route"].path
    if route in (
        "/rooms/assignments",
        "/rooms/assignments/transfer",
        "/rooms/visits/{patient_id}/events",
        "/rooms/visits",
    ):
        data = await request.json()
        if not isinstance(data, dict):
            raise HTTPException(422, "Expected object")
        return data
    return {}


def authorize(db, claims, request, path, data):
    from appointments import Appointment
    from care import Handoff

    uid = int(claims["sub"])
    role = claims["role"]
    params = request.path_params
    action = path.split("/")[-1]
    if action == "events":
        action = str(data.get("type"))
    if path.startswith("/aftercare/visits/") and action == "{patient_id}":
        action = "plan"
    if path.startswith("/rooms/clinical/"):
        action = "return"
    if role == "admin":
        if path == "/admin/export/today.csv" and os.getenv("APP_ENV") == "production":
            codes = os.getenv("IDENTIFIED_EXPORT_ADMINS", "").split(",")
            if db.get(User, uid).employee_code not in {code.strip() for code in codes}:
                deny()
        if path.startswith("/patients") or (action in RULES and path != "/rooms/shifts/{shift_id}/check-in"):
            deny()
        return
    if role != "staff":
        return
    if path in {"/rooms/live", "/rooms/snapshot", "/rooms/stream"}:
        return
    current = active(db, uid)
    if not current:
        # The original local demo uses one shared, seeded employee.
        if (
            os.getenv("ALLOW_DEMO_STAFF") == "1"
            and os.getenv("APP_ENV", "").lower() not in {"production", "prod"}
            and (
                db.get(User, uid).employee_code == os.getenv("STAFF_CODE", "DR-101")
                and not db.query(Duty.id).filter_by(employee=uid).first()
            )
        ):
            return
        deny()
    duty, shift, room = current
    db.info.update(duty=duty, room=room)
    if path == "/rooms/shifts/{shift_id}/check-in":
        if number(params["shift_id"]) != shift.id:
            deny()
        return
    if action == "call-next" and request.query_params.get("department", "").strip().lower() != duty.department:
        deny()
    if action == "transfer-suggestions" and request.query_params.get("service", "").strip().lower() != duty.department:
        deny()
    if path in {"/rooms", "/rooms/permission-matrix"} and request.method == "GET":
        return
    if not shift.checked_in_at or duty.job not in RULES.get(action, set()):
        deny()
    capability = {"call-next": "call", "qr": "verify"}.get(action, action)
    if (
        capability in FUNCTIONS
        and (request.method != "GET" or capability == "verify")
        and capability in blocked(db, duty)
    ):
        deny()
    if "room_id" in params and duty.job not in DESK and number(params["room_id"]) != room.id:
        deny()
    rid = params.get("room_id") or data.get("to_room_id") or data.get("room_id")
    if (
        rid is not None
        and duty.job in DESK
        and not room_scope(db, db.query(Room.id)).filter(Room.id == number(rid)).first()
    ):
        deny()
    if path == "/rooms/visits" and (
        str(data.get("service")).lower().strip() != duty.department or data.get("priority") not in (None, "regular")
    ):
        deny()
    pid = params.get("patient_id") or data.get("patient_id")
    if path in ("/rooms/assignments", "/rooms/assignments/transfer"):
        number(pid)
        number(rid)
    if action == "check-in":
        item = db.get(Appointment, number(pid))
        if not item or item.department != duty.department:
            deny()
    elif pid is not None:
        check_patient(db, db.get(Patient, number(pid)))
    if "step_id" in params:
        sid = number(params["step_id"])
        if path.startswith("/care/"):
            step = db.get(Handoff, sid)
            if not step or step.target.upper() != room.code.upper() or step.source != duty.department:
                deny()
        else:
            step = db.get(ClinicalStep, sid)
            if not step or step.room_id != room.id:
                deny()
            check_patient(db, db.get(Patient, step.patient_id))


body_dependency = Depends(action_body)
token_dependency = Depends(optional_access_token)
session_dependency = Depends(get_db)


def guard(request: Request, data=body_dependency, claims=token_dependency, db: Session = session_dependency):
    path = request.scope["route"].path
    if (
        not claims
        or claims.get("kind") != "staff"
        or not path.startswith(
            ("/patients", "/rooms", "/care/", "/aftercare/", "/doctors/", "/hospital/", "/admin/export")
        )
    ):
        yield
        return
    verb = request.method + " " + path
    target = ",".join(f"{k}={v}" for k, v in request.path_params.items() if k.endswith("_id") and str(v).isdecimal())[
        :120
    ]
    if path in {"/rooms/assignments", "/rooms/assignments/transfer"}:
        target = "patient_id=" + str(number(data.get("patient_id")))
    if path.endswith("/events"):
        action = data.get("type")
        if isinstance(action, str) and action in RULES:
            verb += " " + action
    try:
        authorize(db, claims, request, path, data)
        yield
    except HTTPException as exc:
        if exc.status_code == 403:
            db.rollback()
            log(db, claims["sub"], verb, target, "denied")
            db.commit()
        raise
    else:
        if request.method != "GET" or path.startswith("/admin/export"):
            log(db, claims["sub"], verb, target)
            db.commit()
