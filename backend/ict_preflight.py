"""Read-only ICT cutover checks. No app imports, schema changes or identifying output."""
import json
import os
import sys
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.engine import make_url


def day_sql(pg, col, minutes):
    if pg:
        return f"({col} + interval '{minutes} minutes')::date"
    # SQLite rounds .999999 up to the next second. Stored timestamps are naive UTC.
    return f"date(substr({col},1,19), '+{minutes} minutes')"


def inspect_cutover(conn):
    pg = conn.dialect.name == 'postgresql'
    if not pg and conn.dialect.name != 'sqlite':
        raise ValueError('SQLite or PostgreSQL required')
    tables = set(inspect(conn).get_table_names())
    if 'patients' not in tables:
        raise ValueError('Missing patients')
    cols = {c['name'] for c in inspect(conn).get_columns('patients')}
    def local_day(col):
        return day_sql(pg, col, 420)
    def count(sql):
        return conn.scalar(text('SELECT count(*) FROM ' + sql))
    day = local_day('created_at')
    old = day_sql(pg, 'created_at', 330)
    result = dict(
        patients=count('patients'),
        missing_created=count(f'patients WHERE {day} IS NULL'),
        midnight_window=count(f'patients WHERE {day} <> {old}'),
        stored_day_mismatch=count(f'patients WHERE token_day <> {day}') if 'token_day' in cols else None,
        missing_token_day=count('patients WHERE token_day IS NULL') if 'token_day' in cols else count('patients'),
        duplicate_groups_ict=count(f'''(SELECT 1 FROM patients WHERE {day} IS NOT NULL
            AND token_number IS NOT NULL GROUP BY lower(trim(department)), {day}, token_number
            HAVING count(*) > 1) AS conflicts'''),
        crossing_shifts=None, appointments_to_review=None,
    )
    if 'room_shifts' in tables:
        # Shift intervals are half-open: ending exactly at midnight does not cross days.
        last = "close_at - interval '1 microsecond'" if pg else "datetime(close_at, '-1 second')"
        result['crossing_shifts'] = count(f"room_shifts WHERE {local_day('open_at')} <> {local_day(last)}")
    if 'follow_up_appointments' in tables:
        result['appointments_to_review'] = count('follow_up_appointments WHERE checked_at IS NULL')
    return result


def main():
    url = make_url(os.environ['QL_PREFLIGHT_URL'])
    if url.get_backend_name() == 'sqlite':
        from pathlib import Path
        path = Path(url.database).resolve(strict=True)
        url = 'sqlite:///' + path.as_uri() + '?mode=ro&uri=true'
    elif url.get_backend_name() != 'postgresql':
        raise ValueError('Unsupported database')
    with create_engine(url).connect() as conn:
        if conn.dialect.name == 'postgresql':
            conn.exec_driver_sql('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY')
        else:
            conn.exec_driver_sql('PRAGMA query_only=ON')
            conn.exec_driver_sql('BEGIN')
        report = inspect_cutover(conn)
    print(json.dumps(report, sort_keys=True))
    return int(any(report[k] for k in ('missing_created', 'missing_token_day', 'stored_day_mismatch', 'duplicate_groups_ict')))


if __name__ == '__main__':
    try:
        sys.exit(main())
    except Exception:
        sys.exit('Cutover check failed. Check QL_PREFLIGHT_URL, schema and read permissions.')
