from sqlalchemy import create_engine
from ict_preflight import inspect_cutover, main


def test_readonly_midnight_boundary_and_duplicates(tmp_path, monkeypatch, capsys):
    url = 'sqlite:///' + str(tmp_path / 'cutover.db')
    with create_engine(url).begin() as c:
        c.exec_driver_sql('CREATE TABLE patients(department TEXT, token_day DATE, token_number INTEGER, created_at TIMESTAMP)')
        c.exec_driver_sql("""INSERT INTO patients VALUES
            ('General','2026-12-31',1,'2026-12-31 16:59:59'),
            ('general','2026-12-31',2,'2026-12-31 17:00:00'),
            ('general','2026-12-31',3,'2026-12-31 18:29:59'),
            (' GENERAL ','2027-01-01',2,'2026-12-31 18:30:00')""")
        c.exec_driver_sql('CREATE TABLE room_shifts(open_at TIMESTAMP, close_at TIMESTAMP)')
        c.exec_driver_sql("""INSERT INTO room_shifts VALUES
            ('2026-12-31 15:00','2026-12-31 17:00'),('2026-12-31 16:59','2026-12-31 17:01')""")
    monkeypatch.setenv('QL_PREFLIGHT_URL', url)
    assert main() == 1
    assert 'general' not in capsys.readouterr().out.lower()
    with create_engine(url).connect() as c:
        report = inspect_cutover(c)
        assert report['patients'] == 4
        assert report['midnight_window'] == report['stored_day_mismatch'] == 2
        assert report['duplicate_groups_ict'] == report['crossing_shifts'] == 1
        assert report['appointments_to_review'] is None
        assert c.exec_driver_sql("SELECT count(*) FROM patients WHERE token_day='2026-12-31'").scalar() == 3
