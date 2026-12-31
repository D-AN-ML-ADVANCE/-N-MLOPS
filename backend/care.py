"""One visit, one active destination. Keep released department numbers reserved."""
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import Column, DateTime, ForeignKey, Integer, String, Index, func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, relationship

import operations
from auth import require_role
from database import Base, get_db
from models.department import Department
from models.patient import Patient
from models.room_twin import ClinicalStep, Room
from schemas.patient import Department as Outpatient

router = APIRouter(prefix='/care', tags=['care'])
FUNCTIONS = ('p202', 'p205', 'p304')
HOLD = 'care_pending'


class CareSequence(Base):
    """Only the remaining ordered room IDs, never notes or patient identifiers."""
    __tablename__ = 'care_sequences'
    handoff_id = Column(Integer, ForeignKey('care_handoffs.id', ondelete='CASCADE'), primary_key=True)
    remaining = Column(String(12), nullable=False)


class Handoff(Base):
    __tablename__ = 'care_handoffs'
    __table_args__ = (Index('ix_care_sequence', 'source', 'created_at', 'number'),)
    id = Column(Integer, primary_key=True)
    patient_id = Column(Integer, ForeignKey('patients.id', ondelete='CASCADE'), index=True, nullable=False)
    source = Column(String, nullable=False)
    number = Column(Integer, nullable=False)
    target = Column(String, nullable=False)
    created_at = Column(DateTime, nullable=False)
    sent_by = Column(String, nullable=False)
    returned_at = Column(DateTime)
    returned_by = Column(String)
    sequence = relationship(CareSequence, uselist=False, lazy='joined', cascade='all, delete-orphan')


def future(step):
    if not step or not step.sequence:
        return []
    return step.sequence.remaining.split(',')


def _ensure_open(db, targets):
    # The static map is available without Room records. Explicit closures override it.
    if targets and db.query(Room.id).filter(Room.code.in_([code.upper() for code in targets]),
                                             Room.is_active.is_(False)).first():
        raise HTTPException(409, 'A requested room is inactive.')


def _activate(db, patient, targets, author, now):
    step = Handoff(patient_id=patient.id, source=patient.department, number=patient.token_number,
                   target=targets[0], created_at=now, sent_by=author)
    if len(targets) > 1:
        step.sequence = CareSequence(remaining=','.join(targets[1:]))
    db.add(step)


def next_number(db, code, start, current):
    released = db.query(func.max(Handoff.number)).filter(
        Handoff.source == code, Handoff.created_at >= start).scalar()
    return max(released or 0, current or 0) + 1


def at_reception():
    return Patient.visit_step.is_distinct_from(HOLD)


def journey_steps(patient, rows):
    if not rows:
        return {}
    last = rows[-1]
    target = last.target if patient.visit_step == HOLD and last.returned_at is None else None
    return {'care_target': target, **({'care_remaining': future(last)} if target and last.sequence else {}), 'handoffs': [dict(source=r.source, target=r.target,
            returned=bool(r.returned_at), at=r.created_at.isoformat()+'Z') for r in rows]}


class Send(BaseModel):
    target: str = Field(max_length=32)
    next_targets: list[str] = Field(default_factory=list, max_length=2)
    expected_department: str = Field(max_length=100)
    expected_token: int = Field(gt=0, le=2147483647)


def _save(db, p, **extra):
    result = dict(id=p.id, department=p.department, status=p.status, token_number=p.token_number, **extra)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, 'Destination changed. Refresh and retry.')
    return result


@router.post('/{patient_id}/send')
def send(patient_id: int, body: Send, claims: dict = Depends(require_role('staff')), db: Session = Depends(get_db)):
    operations.require_cap(db, claims, 'doctor')
    from rooms_api import _today_start_utc, _active_assignment, _reserve_room_version
    start = _today_start_utc()
    if operations.enabled():
        operations.require_department(db, claims, body.expected_department)
    target = body.target
    testing = target in FUNCTIONS
    targets = [target, *body.next_targets]
    if body.next_targets and (any(code not in FUNCTIONS for code in targets) or len(set(targets)) != len(targets)):
        raise HTTPException(422, 'Only distinct functional rooms can form an order.')
    if testing:
        _ensure_open(db, targets)
    if target == body.expected_department or not (testing or target in {d.value for d in Outpatient}):
        raise HTTPException(422, 'Invalid destination.')
    if not testing and not db.query(Department).filter(Department.code == target, Department.is_active.is_(True)).with_for_update().first():
        raise HTTPException(409, 'Department unavailable.')
    if not 0 < patient_id <= 2147483647:
        raise HTTPException(404, 'Visit not found.')
    state = 'awaiting_assignment' if testing else 'waiting'
    changed = db.query(Patient).filter(Patient.id == patient_id, Patient.status == 'consulting',
        Patient.created_at >= start, Patient.department == body.expected_department,
        Patient.token_number == body.expected_token).update({Patient.status: state,
            Patient.visit_step: HOLD if testing else 'referred', Patient.called_at: None,
            Patient.consulted_at: None}, synchronize_session=False)
    from aftercare import has_plan
    if not changed or has_plan(db, patient_id) or db.query(ClinicalStep).filter_by(patient_id=patient_id, status='pending').first():
        db.rollback()
        raise HTTPException(409, 'Consultation changed or unfinished orders remain.')
    p = db.query(Patient).populate_existing().filter_by(id=patient_id).one()
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    previous = _active_assignment(db, p.id)
    if previous:
        _reserve_room_version(db, previous.room_id)
        operations.require_room_duty(db, claims, previous.room_id)
        # A functional detour suspends service, not the patient's room link.
        # Only a change of department invalidates that assignment.
        if not testing:
            previous.status, previous.closed_at = 'closed', now
    _activate(db, p, targets, str(claims['sub']), now)
    if not testing:
        current = db.query(func.max(Patient.token_number)).filter(
            Patient.department == target, Patient.created_at >= start).scalar()
        p.token_number = next_number(db, target, start, current)
        p.department = target
    if operations.enabled():
        operations.audit(db, claims, 'care.send', str(patient_id))
    return _save(db, p, care_target=target, care_remaining=body.next_targets) if body.next_targets else _save(db, p)


@router.get('/pending')
def pending(claims: dict = Depends(require_role('staff')), db: Session = Depends(get_db)):
    operations.require_cap(db, claims, 'clinical')
    from rooms_api import _today_start_utc
    rows = db.query(Handoff, Patient, ClinicalStep.note).join(Patient, Patient.id == Handoff.patient_id).outerjoin(
        ClinicalStep, (ClinicalStep.patient_id == Patient.id) & (ClinicalStep.created_at == Handoff.created_at)
        & (ClinicalStep.status == 'pending')).filter(
        Patient.created_at >= _today_start_utc(), Patient.visit_step == HOLD,
        Patient.status == 'awaiting_assignment', Handoff.target.in_(FUNCTIONS), Handoff.returned_at.is_(None)
    )
    if operations.enabled():
        rows = rows.filter(Handoff.source == operations.department_code(db, claims))
    rows = rows.order_by(Handoff.id).all()
    return [dict(step_id=h.id, id=p.id, name=p.name, age=p.age, department=p.department,
                 token_number=p.token_number, target=h.target, **({'note': note} if note else {}),
                 **({'care_remaining': future(h)} if h.sequence else {})) for h, p, note in rows]


@router.post('/steps/{step_id}/return')
def return_results(step_id: int, claims: dict = Depends(require_role('staff')), db: Session = Depends(get_db)):
    operations.require_cap(db, claims, 'clinical')
    from rooms_api import _today_start_utc
    start = _today_start_utc()
    if not 0 < step_id <= 2147483647:
        raise HTTPException(404, 'Step not found.')
    steps = db.query(Handoff).filter(Handoff.id == step_id)
    if operations.enabled():
        source = steps.with_entities(Handoff.source).scalar()
        if source is None:
            raise HTTPException(409, 'Step not pending.')
        operations.require_department(db, claims, source)
        steps = steps.filter(Handoff.source == source)
    changed = steps.filter(Handoff.target.in_(FUNCTIONS),
        Handoff.returned_at.is_(None), Handoff.created_at >= start).update({
            Handoff.returned_at: datetime.now(timezone.utc).replace(tzinfo=None),
            Handoff.returned_by: str(claims['sub'])}, synchronize_session=False)
    if not changed:
        db.rollback()
        raise HTTPException(409, 'Step not pending.')
    step = db.get(Handoff, step_id)
    remaining = future(step)
    if remaining and (not all(t in FUNCTIONS for t in remaining) or len(set([step.target,*remaining])) != len(remaining)+1):
        db.rollback()
        raise HTTPException(409, 'Order changed.')
    changed = db.query(Patient).filter(Patient.id == step.patient_id, Patient.created_at >= start,
        Patient.department == step.source, Patient.token_number == step.number,
        Patient.status == 'awaiting_assignment', Patient.visit_step == HOLD).update({
            Patient.status: 'awaiting_assignment' if remaining else 'waiting',
            Patient.visit_step: HOLD if remaining else 'returned'}, synchronize_session=False)
    if not changed:
        db.rollback()
        raise HTTPException(409, 'Visit changed.')
    if operations.enabled():
        operations.audit(db, claims, 'care.return', str(step_id))
    patient = db.query(Patient).populate_existing().filter_by(id=step.patient_id).one()
    if remaining:
        _ensure_open(db, remaining[:1])
        step.sequence = None
        _activate(db, patient, remaining, step.sent_by, datetime.now(timezone.utc).replace(tzinfo=None))
        return _save(db, patient, care_target=remaining[0], care_remaining=remaining[1:])
    # The room console creates one lab order and one handoff atomically.
    # send() excludes outstanding orders, so a plain referral has none.
    order = db.query(ClinicalStep).filter_by(patient_id=patient.id, status='pending',
                                               created_at=step.created_at).one_or_none()
    if order:
        order.status = 'done'
        order.completed_at = datetime.now(timezone.utc).replace(tzinfo=None)
        order.completed_by = str(claims['sub'])
    from rooms_api import _active_assignment, _reserve_room_version
    assignment = _active_assignment(db, patient.id)
    if assignment:
        _reserve_room_version(db, assignment.room_id)
    return _save(db, patient)
