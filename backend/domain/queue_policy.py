"""Room estimates use event times in naive UTC, never the polling clock."""
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from datetime import datetime, timedelta
from math import ceil

ACTIVE_STATUSES = ("waiting", "called", "consulting")
PRIORITY_ORDER = {"emergency": 1, "elderly": 2, "pregnant": 2, "follow_up": 3, "regular": 4}
DEFAULT_AVG_MINUTES = 8
SERVICE_ALIASES = {
    "cardio": "cardiology", "cardiac": "cardiology",
    "ortho": "orthopedics", "orthopaedics": "orthopedics", "gp": "general",
    "paeds": "pediatrics", "peds": "pediatrics", "paediatrics": "pediatrics",
    "neuro": "neurology",
}


def normalize_service(service: str | None) -> str:
    key = str(service or "").strip().lower()
    return SERVICE_ALIASES.get(key, key)


def queue_key(priority: str | None, token: int, patient_id: int) -> tuple[int, int, int]:
    return PRIORITY_ORDER.get(priority, PRIORITY_ORDER["regular"]), token, patient_id


@dataclass(frozen=True, slots=True)
class Entry:
    id: int
    priority: str | None
    token_number: int
    status: str
    department: str
    consulted_at: datetime | None
    called_at: datetime | None
    assigned_at: datetime

    @property
    def rank(self):
        return queue_key(self.priority, self.token_number, self.id)

    @property
    def started(self) -> datetime:
        return self.consulted_at or self.called_at or self.assigned_at


@dataclass(frozen=True, slots=True)
class Estimate:
    ahead: int
    current_token: int | None
    eta: datetime | None

    def remaining_minutes(self, now: datetime) -> int | None:
        if self.eta is None:
            return None
        return max(0, ceil((self.eta - now).total_seconds() / 60))


def estimate(mine: Entry, rows: Sequence[Entry], minutes: Mapping[str, float], *, on_duty: bool) -> Estimate:
    """Rows are active visits in one room. Unknown wait differs from overdue."""
    current = max((r for r in rows if r.status != "waiting"), default=None,
                  key=lambda r: (r.status == "consulting", r.started, r.id))
    token = current.token_number if current else None
    if mine.status != "waiting":
        return Estimate(0, token, mine.called_at or mine.started)
    ahead = [r for r in rows if r.status == "waiting" and r.rank < mine.rank]
    if not on_duty:
        return Estimate(len(ahead), token, None)

    def duration(row: Entry) -> timedelta:
        return timedelta(minutes=minutes.get(normalize_service(row.department)) or DEFAULT_AVG_MINUTES)

    eta = max([mine.assigned_at, *(r.assigned_at for r in ahead)])
    if current:
        eta = max(eta, current.started + duration(current))
    eta += sum((duration(r) for r in ahead), timedelta())
    return Estimate(len(ahead), token, eta)
