"""Additive schema only. Importing this module never seeds accounts or visits."""
from sqlalchemy import inspect, text


COLUMNS = {
    'doctors': {'availability_version': 'INTEGER NOT NULL DEFAULT 0'},
    'room_shifts': {name: 'INTEGER REFERENCES users(id)' for name in
                    ('assigned_user_id', 'checked_in_by', 'pending_user_id')},
}


def check_policy_schema(bind):
    # PR11 role restrictions cannot be inferred from V2 capabilities. Never silently
    # serve those accounts under a different (potentially broader) access policy.
    if {'staff_professions', 'employee_duties', 'duty_restrictions'} & set(inspect(bind).get_table_names()):
        raise RuntimeError('PR11 policy schema detected. Use its matching release; see docs/ICT-CUTOVER.md.')


def migrate(engine):
    from operations import StaffProfile, OperationAudit
    with engine.begin() as conn:
        if conn.dialect.name == 'postgresql':
            conn.execute(text('SELECT pg_advisory_xact_lock(71024033)'))
        elif conn.dialect.name == 'sqlite':
            conn.exec_driver_sql('BEGIN IMMEDIATE')
        check_policy_schema(conn)
        tables = set(inspect(conn).get_table_names())
        if not {'users', 'doctors', 'room_shifts'} <= tables:
            raise RuntimeError('Expected an existing QueueLess database')
        changed = []
        for table, specs in COLUMNS.items():
            columns = {c['name'] for c in inspect(conn).get_columns(table)}
            for name, ddl in specs.items():
                if name not in columns:
                    conn.exec_driver_sql(f'ALTER TABLE {table} ADD COLUMN {name} {ddl}')
                    changed.append(f'{table}.{name}')
        for model in (StaffProfile, OperationAudit):
            if model.__tablename__ not in tables:
                model.__table__.create(conn)
                changed.append(model.__tablename__)
        return changed


if __name__ == '__main__':
    import argparse
    import sqlite3
    from pathlib import Path
    from sqlalchemy import create_engine, URL
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--sqlite', required=True, type=Path)
    parser.add_argument('--backup', required=True, type=Path)
    args = parser.parse_args()
    path = args.sqlite.resolve(strict=True)
    if not path.is_file():
        parser.error('Not a database file')
    # Reserve a private file exclusively. Never overwrite a previous backup.
    args.backup.touch(mode=0o600, exist_ok=False)
    with sqlite3.connect(path.as_uri() + '?mode=ro', uri=True) as src, sqlite3.connect(args.backup) as dst:
        src.backup(dst)
        if dst.execute('PRAGMA integrity_check').fetchall() != [('ok',)]:
            raise RuntimeError('Backup verification failed. No migration attempted.')
    src.close()
    dst.close()
    engine = create_engine(URL.create('sqlite', database=str(path)))
    print('Added:', migrate(engine))
    if migrate(engine):
        raise RuntimeError('Migration not idempotent')
    print('Backup verified, migration idempotent.')
