"""Hospital calendar: ICT wall time, naive UTC timestamps in storage."""
from datetime import date, datetime, time, timedelta, timezone

HOSPITAL_TIMEZONE = timezone(timedelta(hours=7))


def to_naive_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value
    return value.astimezone(timezone.utc).replace(tzinfo=None)


def ict_now(now: datetime | None = None) -> datetime:
    """Return an aware ICT instant. Naive inputs represent UTC, not host time."""
    if now is None:
        return datetime.now(HOSPITAL_TIMEZONE)
    if now.tzinfo is None:
        now = now.replace(tzinfo=timezone.utc)
    return now.astimezone(HOSPITAL_TIMEZONE)


def ict_day_of(dt: datetime | date | None) -> date | None:
    """Stored token days are already calendar dates. Preserve missing values."""
    return ict_now(dt).date() if isinstance(dt, datetime) else dt


def ict_today(now: datetime | None = None) -> date:
    return ict_now(now).date()


def day_start_utc(day: date) -> datetime:
    return to_naive_utc(datetime.combine(day, time.min, HOSPITAL_TIMEZONE))


def today_start_utc(now: datetime | None = None) -> datetime:
    return day_start_utc(ict_today(now))
