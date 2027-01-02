import pytest
from sqlalchemy import create_engine, inspect
from operations_migration import migrate


def test_foreign_policy_stops_before_any_ddl():
    engine = create_engine('sqlite://')
    with engine.begin() as conn:
        conn.exec_driver_sql('CREATE TABLE staff_professions (employee integer, job text)')
    with pytest.raises(RuntimeError, match='PR11'):
        migrate(engine)
    assert inspect(engine).get_table_names() == ['staff_professions']
