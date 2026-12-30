"""Shift roster, queue interventions and aggregate reports."""

from collections import defaultdict
from datetime import timedelta
from statistics import mean

import wait_model
from accounts import Mutation, verify_admin
from auth import require_role
from database import get_db
from fastapi import APIRouter, Depends, HTTPException, Query
from models.department import Department
from models.patient import Patient
from models.room_twin import Assignment, ClinicalStep, Room, RoomService, RoomShift, RoomState
from models.user import User
from permissions import JOBS, Audit, Duty, Restriction, StaffProfile, active, blocked, functions, log, now
from rooms_api import _bump_room_version, _today_start_utc
from sqlalchemy.orm import Session

router = APIRouter(prefix="/operations")
admin = Depends(require_role("admin"))
staff = Depends(require_role("staff"))
session = Depends(get_db)
period = Query(7, ge=1, le=90)


def utc(t):
    return t.isoformat() + "Z"


@router.get("/me")
def me(claims=staff, db: Session = session):
    row = active(db, int(claims["sub"]))
    if not row:
        return {"duty": None}
    duty, shift, room = row
    return {
        "duty": dict(
            job=duty.job,
            blocked=blocked(db, duty),
            title=JOBS[duty.job],
            room=room.code,
            room_id=room.id,
            department=duty.department,
            shift=shift.id,
            end=utc(shift.close_at),
            ready=bool(shift.checked_in_at),
        )
    }


@router.get("/orders")
def orders(claims=staff, db: Session = session):
    row = active(db, int(claims["sub"]))
    if not row or row[0].job != "lab" or not row[1].checked_in_at:
        raise HTTPException(403, "Chỉ dành cho kỹ thuật viên trực phòng.")
    duty, _, room = row
    entries = (
        db.query(ClinicalStep, Patient)
        .join(Patient, ClinicalStep.patient_id == Patient.id)
        .filter(
            ClinicalStep.room_id == room.id,
            ClinicalStep.status == "pending",
            Patient.department == duty.department,
            Patient.created_at >= _today_start_utc(),
        )
        .order_by(ClinicalStep.created_at)
    )
    return [dict(id=s.id, token=p.token_number, visit=p.id, name=p.name, type=s.type, note=s.note) for s, p in entries]


@router.get("/board")
def board(days: int = period, claims=admin, db: Session = session):
    instant = now()
    start = _today_start_utc() - timedelta(days=days - 1)
    users = db.query(User).order_by(User.name).all()
    directory = {u.id: u.employee_code for u in users}
    departments = [d.code for d in db.query(Department).filter_by(is_active=True)]
    shifts = []
    services = defaultdict(set)
    for service in db.query(RoomService):
        services[service.room_id].add(service.service_code)
    waiting = defaultdict(list)
    stats = defaultdict(list)
    visits = (
        db.query(Patient.department, Patient.created_at, Patient.called_at, Patient.status, Assignment.room_id)
        .outerjoin(Assignment, (Assignment.patient_id == Patient.id) & (Assignment.status == "active"))
        .filter(Patient.created_at >= start)
    )
    for dept, created, called, status, room_id in visits:
        stats[dept].append((status, (called - created).total_seconds() / 60 if called and called >= created else None))
        if status == "waiting" and room_id:
            waiting[room_id].append(created)
    profiles = {x.employee: x.job for x in db.query(StaffProfile)}
    limits = {
        x.duty_id: x.blocked
        for x in db.query(Restriction).join(Duty, Duty.id == Restriction.duty_id).filter(Duty.ended.is_(None))
    }
    roster = defaultdict(list)
    for duty in (
        db.query(Duty)
        .filter(Duty.ended.is_(None))
        .join(RoomShift, RoomShift.id == Duty.shift)
        .filter(RoomShift.close_at > instant)
    ):
        roster[duty.shift].append(
            dict(
                id=duty.id,
                blocked=limits.get(duty.id, []),
                employee=duty.employee,
                job=duty.job,
                department=duty.department,
            )
        )
    for shift, room, state in (
        db.query(RoomShift, Room, RoomState)
        .join(Room, Room.id == RoomShift.room_id)
        .outerjoin(RoomState, RoomState.room_id == Room.id)
        .filter(RoomShift.status == "open", RoomShift.close_at > instant, Room.is_active.is_(True))
        .order_by(RoomShift.open_at)
    ):
        queue = waiting[room.id]
        oldest = int((instant - min(queue)).total_seconds() / 60) if queue else 0
        codes = services[room.id] | ({room.department_code} if room.department_code else set())
        shifts.append(
            dict(
                id=shift.id,
                room=room.code,
                start=utc(shift.open_at),
                end=utc(shift.close_at),
                current=shift.open_at <= instant,
                checked=bool(shift.checked_in_at),
                accepting=shift.accepts_new,
                version=state.version if state else 0,
                waiting=len(queue),
                oldest=oldest,
                overloaded=len(queue) >= 10 or oldest >= 30,
                departments=sorted(codes),
                duties=roster[shift.id],
            )
        )
    report = []
    for dept, rows in sorted(stats.items()):
        waits = sorted(w for _, w in rows if w is not None)
        report.append(
            dict(
                department=dept,
                visits=len(rows),
                completed=sum(s == "completed" for s, _ in rows),
                absent=sum(s in ("absent", "skipped") for s, _ in rows),
                samples=len(waits),
                average=round(mean(waits), 1) if waits else None,
                p90=round(waits[(9 * len(waits) - 1) // 10], 1) if waits else None,
            )
        )
    history = [
        dict(
            at=utc(a.at),
            actor=directory.get(a.actor, str(a.actor)),
            action=a.action,
            target=a.target,
            outcome=a.outcome,
        )
        for a in db.query(Audit).order_by(Audit.id.desc()).limit(100)
    ]
    return dict(
        jobs=JOBS,
        functions={job: functions(job) for job in JOBS},
        staff=[
            dict(id=u.id, job=profiles.get(u.id), name=u.name, code=u.employee_code)
            for u in users
            if u.role == "staff" and u.is_active
        ],
        shifts=shifts,
        departments=departments,
        report=report,
        audit=history,
        models=wait_model.list_models(db),
    )


class Roster(Mutation):
    shift: int
    employee: int
    job: str
    department: str
    replace: int | None = None
    blocked: list[str] | None = None


@router.post("/roster")
def assign(body: Roster, claims=admin, db: Session = session):
    actor = verify_admin(db, claims, body)
    user = db.query(User).filter_by(id=body.employee, role="staff", is_active=True).with_for_update().first()
    shift = db.query(RoomShift).filter_by(id=body.shift, status="open").with_for_update().first()
    if not user or not shift or shift.close_at <= now() or body.job not in JOBS:
        raise HTTPException(422, "Nhân viên, chức danh hoặc ca không hợp lệ.")
    room = db.get(Room, shift.room_id)
    if not room.is_active or not body.department:
        raise HTTPException(422, "Phòng hoặc khoa không hợp lệ.")
    if (
        body.job in ("doctor", "nurse")
        and room.department_code != body.department
        and not db.query(RoomService.id).filter_by(room_id=room.id, service_code=body.department).first()
    ):
        raise HTTPException(422, "Phòng không phục vụ khoa này.")
    if (
        body.job not in ("doctor", "nurse")
        and not db.query(Department.id).filter_by(code=body.department, is_active=True).first()
        and body.department != room.department_code
    ):
        raise HTTPException(422, "Khoa không tồn tại.")
    profile = db.get(StaffProfile, user.id)
    if profile and profile.job != body.job:
        raise HTTPException(409, "Chức danh không khớp với hồ sơ nhân viên.")
    if not profile:
        conflict = (
            db.query(Duty.id)
            .join(RoomShift, RoomShift.id == Duty.shift)
            .filter(
                Duty.employee == user.id,
                Duty.ended.is_(None),
                Duty.job != body.job,
                RoomShift.status == "open",
                RoomShift.close_at > now(),
            )
            .first()
        )
        if conflict:
            raise HTTPException(409, "Cần xử lý các ca khác chức danh trước khi gắn hồ sơ.")
        db.add(StaffProfile(employee=user.id, job=body.job))
    restrictions = set(body.blocked or [])
    if restrictions - set(functions(body.job)):
        raise HTTPException(422, "Quyền ngoài phạm vi chức danh.")
    if body.replace is not None:
        old = db.query(Duty).filter_by(id=body.replace, shift=shift.id, ended=None).with_for_update().first()
        if not old or old.job != body.job or old.department != body.department:
            raise HTTPException(409, "Phân công đã thay đổi.")
        if body.blocked is None:
            restrictions = set(blocked(db, old))
        old.ended = now()
        db.flush()
    overlap = (
        db.query(Duty)
        .join(RoomShift, RoomShift.id == Duty.shift)
        .filter(
            Duty.employee == user.id,
            Duty.ended.is_(None),
            RoomShift.status == "open",
            RoomShift.open_at < shift.close_at,
            RoomShift.close_at > shift.open_at,
        )
        .first()
    )
    if overlap:
        raise HTTPException(409, "Nhân viên đã có ca trùng giờ.")
    duty = Duty(employee=user.id, shift=shift.id, job=body.job, department=body.department)
    db.add(duty)
    db.flush()
    if restrictions:
        db.add(Restriction(duty_id=duty.id, blocked=sorted(restrictions)))
    if body.job == "doctor":
        shift.staff_name = user.name
    log(
        db,
        actor,
        ("permissions" if old.employee == user.id else "handover") if body.replace else "assign",
        f"{room.code} #{shift.id} {body.department} {body.job} {str(old.employee) + ' → ' if body.replace else ''}{user.id} blocked={sorted(restrictions)}",
    )
    db.commit()
    return {"ok": True}


class EndDuty(Mutation):
    duty: int


@router.post("/end")
def end_duty(body: EndDuty, claims=admin, db: Session = session):
    actor = verify_admin(db, claims, body)
    duty = db.query(Duty).filter_by(id=body.duty, ended=None).with_for_update().first()
    if not duty:
        raise HTTPException(409, "Phân công không còn hiệu lực.")
    duty.ended = now()
    log(db, actor, "end duty", f"#{duty.shift} {duty.job} {duty.employee}")
    db.commit()
    return {"ok": True}


class Intake(Mutation):
    shift: int
    version: int
    accepting: bool


@router.post("/intake")
def intake(body: Intake, claims=admin, db: Session = session):
    actor = verify_admin(db, claims, body)
    shift = db.query(RoomShift).filter_by(id=body.shift, status="open").with_for_update().first()
    if not shift or not shift.open_at <= now() < shift.close_at:
        raise HTTPException(409, "Ca không hoạt động.")
    _bump_room_version(db, shift.room_id, body.version)
    shift.accepts_new = body.accepting
    log(db, actor, "resume" if body.accepting else "pause", shift.id)
    db.commit()
    return {"ok": True}


@router.post("/train")
def train(body: Mutation, claims=admin, db: Session = session):
    actor = verify_admin(db, claims, body)
    version = wait_model.train(db)
    log(db, actor, "train", version)
    db.commit()
    return {"ok": True}


class SelectModel(Mutation):
    version: int


@router.post("/model")
def select_model(body: SelectModel, claims=admin, db: Session = session):
    actor = verify_admin(db, claims, body)
    wait_model.select(db, body.version)
    log(db, actor, "model", body.version)
    db.commit()
    return {"ok": True}
