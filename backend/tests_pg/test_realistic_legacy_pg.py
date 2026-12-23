"""Loop3-B: 200-intake/20-thread storm against REAL Postgres over HTTP.

Gated by tests_pg/conftest.py (skips without QL_TEST_POSTGRES_URL, never
silently falls back to SQLite). OTP_DEBUG is false in this suite, so patient
tokens are minted directly via auth.create_token -- the intake HTTP calls
themselves are still real TestClient requests against the PG-backed app.
"""
import itertools
import os
import time
from concurrent.futures import ThreadPoolExecutor

import pytest

import auth
import main
from fastapi.testclient import TestClient

pytestmark = pytest.mark.usefixtures("db_session")

_counter = itertools.count(9960000000)


def _phone():
    return str(next(_counter))


@pytest.fixture(scope="module")
def pg_client():
    with TestClient(main.app) as c:
        yield c


def _patient_hdr(phone):
    tok = auth.create_token(kind="patient", subject=phone, phone=phone)
    return {"Authorization": f"Bearer {tok}"}


def test_loop3B_pg_storm_200_intake_20_threads_no_dup_gap_no_500(pg_client, db_session):
    # PG conftest drops/recreates schema then TRUNCATEs per test; departments
    # from seed_initial_data were inserted at import -- re-seed if truncated away.
    main.seed_initial_data()
    depts = ["general", "cardiology", "orthopedics", "dental"]
    per_dept = 50
    jobs = [(d, _phone()) for d in depts for _ in range(per_dept)]
    headers = {ph: _patient_hdr(ph) for _, ph in jobs}

    def intake(job):
        dept, ph = job
        return dept, pg_client.post("/patients", json={
            "name": "PGStorm", "age": 30, "phone": ph,
            "department": dept, "priority": "regular"}, headers=headers[ph])

    t0 = time.perf_counter()
    with ThreadPoolExecutor(max_workers=20) as ex:
        results = list(ex.map(intake, jobs))
    elapsed = time.perf_counter() - t0
    statuses = [r.status_code for _, r in results]
    assert 500 not in statuses, [r.text for _, r in results if r.status_code == 500][:3]
    assert all(s == 201 for s in statuses), {s: statuses.count(s) for s in set(statuses)}
    by_dept = {}
    token_days = set()
    for dept, r in results:
        body = r.json()
        by_dept.setdefault(dept, []).append(body["token_number"])
        token_days.add(str(body.get("token_day")))
    for dept, tokens in by_dept.items():
        assert sorted(tokens) == list(range(1, per_dept + 1)), (dept, len(tokens))
    # DB-side cross-check: (department, token_day, token_number) unique + contiguous.
    rows = (db_session.query(main.Patient.department, main.Patient.token_day,
                             main.Patient.token_number).all())
    assert len(rows) == 200, len(rows)
    assert len({(d, str(td), tn) for d, td, tn in rows}) == 200
    assert len(token_days) == 1, token_days  # single IST day for the whole storm
    print(f"\n[loop3B-PG] intake200_pg={elapsed:.2f}s token_days={token_days}")
