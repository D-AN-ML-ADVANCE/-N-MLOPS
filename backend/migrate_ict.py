"""Offline UTC+05:30 -> UTC+07:00 cutover. No app imports or automatic DB selection."""
import argparse
import json
import os
import sqlite3
from contextlib import closing
from pathlib import Path

from sqlalchemy import create_engine, inspect
from sqlalchemy.engine import make_url
from ict_preflight import inspect_cutover, day_sql


def migrate(conn):
    """Caller owns transaction, SQLite requires BEGIN IMMEDIATE before this call."""
    pg = conn.dialect.name == 'postgresql'
    sql = conn.exec_driver_sql
    if pg:
        sql("SET LOCAL lock_timeout = '5s'")
        sql("SET LOCAL TIME ZONE 'UTC'")
        sql('LOCK TABLE patients IN SHARE ROW EXCLUSIVE MODE')
        tables = set(inspect(conn).get_table_names())
        for table in ('room_shifts', 'follow_up_appointments'):
            if table in tables:
                sql(f'LOCK TABLE {table} IN SHARE ROW EXCLUSIVE MODE')
    indexes = inspect(conn).get_indexes('patients')
    if not any(i['unique'] and i['column_names'] == ['department','token_day','token_number']
               and i.get('dialect_options', {}).get('sqlite_where') is None
               and i.get('dialect_options', {}).get('postgresql_where') is None for i in indexes):
        raise ValueError('Missing full unique index for daily tickets')
    pre = inspect_cutover(conn)
    if any(pre[k] for k in ('missing_created', 'duplicate_groups_ict', 'crossing_shifts', 'appointments_to_review')):
        raise ValueError('Resolve date conflicts, shifts and outstanding appointments first')
    day = day_sql(pg, 'created_at', 420)
    old = day_sql(pg, 'created_at', 330)
    if sql(f'SELECT count(*) FROM patients WHERE token_day NOT IN ({old}, {day})').scalar_one():
        raise ValueError('Unexpected stored date: manual review required')
    where = f'token_day IS NULL OR token_day <> {day}'
    if pre['missing_token_day'] or pre['stored_day_mismatch']:
        # Move all affected keys out of the unique namespace before shifting consecutive days.
        sql(f'UPDATE patients SET token_day=NULL WHERE {where}')
        sql(f'UPDATE patients SET token_day={day} WHERE token_day IS NULL')
    after = inspect_cutover(conn)
    if after['patients'] != pre['patients'] or any(after[k] for k in (
            'missing_created','missing_token_day','stored_day_mismatch','duplicate_groups_ict')):
        raise ValueError('Verification failed')
    sql('CREATE TABLE IF NOT EXISTS ql_ict_cutover (version INTEGER PRIMARY KEY, applied_at TIMESTAMP NOT NULL, changed INTEGER NOT NULL)')
    changed = pre['missing_token_day'] + pre['stored_day_mismatch']
    sql(f'INSERT INTO ql_ict_cutover SELECT 1, CURRENT_TIMESTAMP, {changed} WHERE NOT EXISTS (SELECT 1 FROM ql_ict_cutover WHERE version=1)')
    return {'patients': after['patients'], 'changed': changed, 'mismatches': 0}


def run(url, backup=None, apply=False):
    url = make_url(url)
    if url.get_backend_name() == 'sqlite':
        path = Path(url.database).resolve(strict=True)
        url = 'sqlite:///' + path.as_uri() + '?mode=rw&uri=true'
    elif url.get_backend_name() != 'postgresql':
        raise ValueError('Unsupported database')
    engine = create_engine(url, hide_parameters=True)
    try:
        with engine.connect() as conn:
            if conn.dialect.name == 'sqlite':
                conn.exec_driver_sql('BEGIN IMMEDIATE')
                if conn.exec_driver_sql('PRAGMA integrity_check').scalar_one() != 'ok':
                    raise ValueError('Integrity failure')
                if apply:
                    target = Path(backup)
                    os.close(os.open(target, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600))
                    with closing(sqlite3.connect(path.as_uri()+'?mode=ro', uri=True)) as source, closing(sqlite3.connect(target)) as dest:
                        source.backup(dest)
                        if dest.execute('pragma integrity_check').fetchall() != [('ok',)]:
                            raise ValueError('Backup integrity failure')
            elif apply and (not backup or not Path(backup).is_file() or not Path(backup).stat().st_size):
                raise ValueError('Require externally verified pg_dump before apply')
            result = migrate(conn)
            if apply:
                conn.commit()
            else:
                conn.rollback()
            return dict(result, applied=apply)
    finally:
        engine.dispose()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--apply', action='store_true')
    parser.add_argument('--backup', help='New SQLite backup path or existing verified PG dump')
    args = parser.parse_args()
    if args.apply and not args.backup:
        parser.error('--apply requires --backup')
    try:
        print(json.dumps(run(os.environ['QL_MIGRATION_URL'], args.backup, args.apply)))
    except Exception as exc:
        raise SystemExit('Migration stopped: ' + type(exc).__name__ + '. Check preflight, locks, backup and schema.') from None
