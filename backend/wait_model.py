"""Versioned, advisory wait estimates. Never writes queue state."""

from collections import defaultdict, deque
from datetime import timedelta
from statistics import mean

from database import Base
from fastapi import HTTPException
from models.patient import Patient
from permissions import now
from sqlalchemy import JSON, Column, DateTime, Float, Integer


class WaitModel(Base):
    __tablename__ = "wait_models"
    id = Column(Integer, primary_key=True)
    trained = Column(DateTime, default=now)
    weights = Column(JSON, nullable=False)
    samples = Column(Integer)
    mae = Column(Float)
    rmse = Column(Float)
    baseline = Column(Float)


class Selection(Base):
    __tablename__ = "wait_selection"
    id = Column(Integer, primary_key=True)
    version = Column(Integer, nullable=False)


def predict(weights, department, count):
    intercept, slope = weights.get(department, weights["*"])
    return max(0, intercept + slope * count)


def fit(rows):
    x = mean(r[1] for r in rows)
    y = mean(r[2] for r in rows)
    slope = sum((n - x) * (w - y) for _, n, w in rows) / (1 + sum((n - x) ** 2 for _, n, _ in rows))
    return [y - slope * x, slope]


def observations(db, start, instant):
    visits = (
        db.query(Patient.department, Patient.created_at, Patient.called_at)
        .filter(Patient.created_at >= start - timedelta(minutes=30), Patient.created_at <= instant)
        .order_by(Patient.created_at, Patient.id)
    )
    queues = defaultdict(deque)
    samples = []
    for dept, created, called in visits:
        q = queues[dept]
        while q and q[0] <= created - timedelta(minutes=30):
            q.popleft()
        if called and start <= created <= called <= instant:
            samples.append((dept, len(q), (called - created).total_seconds() / 60, created, called))
        q.append(created)
    return samples


def train(db):
    instant = now()
    samples = observations(db, instant - timedelta(days=90), instant)
    if len(samples) < 30:
        raise HTTPException(409, "Cần tối thiểu 30 lượt có giờ gọi hợp lệ trong 90 ngày.")
    test = samples[int(len(samples) * 0.8) :]
    train_set = [r[:3] for r in samples if r[4] < test[0][3]]
    if len(train_set) < 20:
        raise HTTPException(409, "Cần ít nhất 20 lượt đã gọi trước giai đoạn kiểm định.")
    weights = {"*": fit(train_set)}
    groups = defaultdict(list)
    for row in train_set:
        groups[row[0]].append(row)
    for dept, rows in groups.items():
        if len(rows) >= 10:
            weights[dept] = fit(rows)
    errors = [abs(predict(weights, d, n) - w) for d, n, w, _, _ in test]
    reference = mean(r[2] for r in train_set)
    model = WaitModel(
        weights=weights,
        samples=len(test),
        mae=mean(errors),
        rmse=mean(e * e for e in errors) ** 0.5,
        baseline=mean(abs(r[2] - reference) for r in test),
    )
    db.add(model)
    db.flush()
    return model.id


def select(db, version):
    if version and not db.get(WaitModel, version):
        raise HTTPException(404, "Phiên bản không tồn tại.")
    db.merge(Selection(id=1, version=version))


def active_model(db):
    selection = db.get(Selection, 1)
    return db.get(WaitModel, selection.version) if selection and selection.version else None


def forecast(db, department, instant):
    model = active_model(db)
    if not model:
        return None
    count = (
        db.query(Patient.id)
        .filter(
            Patient.department == department,
            Patient.created_at > instant - timedelta(minutes=30),
            Patient.created_at <= instant,
        )
        .count()
    )
    return dict(
        version=model.id,
        minutes=round(predict(model.weights, department, count), 1),
        fallback=department not in model.weights,
    )


def monitor(db, model, instant):
    start = max(model.trained, instant - timedelta(days=7))
    errors = [abs(predict(model.weights, d, n) - w) for d, n, w, _, _ in observations(db, start, instant)]
    mae = mean(errors) if errors else None
    return dict(
        samples=len(errors),
        mae=round(mae, 2) if errors else None,
        alert=len(errors) >= 20 and mae > model.mae * 1.25 + 1,
    )


def list_models(db):
    current = active_model(db)
    instant = now()
    forecasts = {}
    if current:
        from sqlalchemy import func

        counts = dict(
            db.query(Patient.department, func.count(Patient.id))
            .filter(Patient.created_at > instant - timedelta(minutes=30), Patient.created_at <= instant)
            .group_by(Patient.department)
            .all()
        )
        forecasts = {dept: round(predict(current.weights, dept, count), 1) for dept, count in counts.items()}
    return dict(
        active=current.id if current else 0,
        forecasts=forecasts,
        monitoring=monitor(db, current, instant) if current else None,
        versions=[
            dict(
                id=m.id,
                date=m.trained.isoformat() + "Z",
                samples=m.samples,
                mae=round(m.mae, 2),
                rmse=round(m.rmse, 2),
                baseline=round(m.baseline, 2),
            )
            for m in db.query(WaitModel).order_by(WaitModel.id.desc())
        ],
    )
