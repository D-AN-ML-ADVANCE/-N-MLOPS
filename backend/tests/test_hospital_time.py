from datetime import date, datetime, timedelta, timezone
from unittest import TestCase

from domain.hospital_time import (
    HOSPITAL_TIMEZONE, day_start_utc, ict_day_of, ict_now, ict_today,
    to_naive_utc, today_start_utc,
)


class HospitalCalendarTests(TestCase):
    def test_new_year_changes_at_1700_utc(self):
        midnight = datetime(2026, 12, 31, 17)
        before = midnight - timedelta(microseconds=1)
        self.assertEqual(ict_day_of(before), date(2026, 12, 31))
        self.assertEqual(today_start_utc(before), midnight - timedelta(days=1))
        self.assertEqual(ict_today(midnight), date(2027, 1, 1))
        self.assertEqual(today_start_utc(midnight), midnight)
        self.assertEqual(ict_now(midnight).hour, 0)
        self.assertEqual(ict_now(midnight).tzinfo, HOSPITAL_TIMEZONE)

    def test_aware_instant_preserves_offset_before_midnight(self):
        instant = datetime(2024, 3, 1, 1, tzinfo=timezone(timedelta(hours=9)))
        self.assertEqual(ict_day_of(instant), date(2024, 2, 29))
        self.assertEqual(to_naive_utc(instant), datetime(2024, 2, 29, 16))
        self.assertEqual(today_start_utc(instant), datetime(2024, 2, 28, 17))

    def test_stored_calendar_values(self):
        day = date(2027, 1, 1)
        self.assertIs(ict_day_of(day), day)
        self.assertIsNone(ict_day_of(None))
        self.assertEqual(ict_day_of(day_start_utc(day)), day)
