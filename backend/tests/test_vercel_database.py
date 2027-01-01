from pathlib import Path

import pytest

import database


@pytest.fixture(autouse=True)
def clean_env(monkeypatch):
    for key in ('APP_ENV', 'VERCEL', 'VERCEL_ENV', 'DATABASE_URL'):
        monkeypatch.delenv(key, raising=False)


@pytest.mark.parametrize('env', [
    {'VERCEL': '1'},
    {'VERCEL_ENV': 'preview'},
    {'VERCEL_ENV': 'production'},
    {'VERCEL': '1', 'APP_ENV': 'dev'},
    {'APP_ENV': 'production'},
])
def test_deployed_database_requires_postgres(monkeypatch, env):
    for key, value in env.items():
        monkeypatch.setenv(key, value)
    with pytest.raises(RuntimeError, match='PostgreSQL URL'):
        database._get_database_url()
    for url in ('***', 'sqlite:///:memory:', 'mysql://example/db'):
        monkeypatch.setenv('DATABASE_URL', url)
        with pytest.raises(RuntimeError, match='PostgreSQL URL'):
            database._get_database_url()
    monkeypatch.setenv('DATABASE_URL', 'postgres://example/db')
    monkeypatch.setattr(database, '_postgres_driver_available', lambda: False)
    with pytest.raises(RuntimeError, match='psycopg2'):
        database._get_database_url()
    monkeypatch.setattr(database, '_postgres_driver_available', lambda: True)
    assert database._get_database_url() == 'postgresql+psycopg2://example/db'


def test_local_dev_retains_sqlite(monkeypatch):
    expected = Path(database.__file__).resolve().with_name('queueless.db')
    assert database._get_database_url() == f'sqlite:///{expected}'
    monkeypatch.setenv('DATABASE_URL', 'postgresql://example/db')
    monkeypatch.setattr(database, '_postgres_driver_available', lambda: False)
    assert database._get_database_url() == f'sqlite:///{expected}'
    monkeypatch.setenv('DATABASE_URL', 'sqlite:///:memory:')
    assert database._get_database_url() == 'sqlite:///:memory:'
