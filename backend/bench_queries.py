"""Count SQL statements emitted by the read-heavy dashboard endpoints.

Usage: python bench_queries.py [--iterations N]

Correctness notes (fixed):
* ``queries=`` reports statements emitted during the *timed* iterations
  (total), not the warm-up call, which previously misreported the count.
* A fresh session is used per timed iteration would hide connection reuse,
  so one session is kept but expired between iterations to avoid identity-map
  caching making later iterations artificially cheap.
* Expired-session errors are not swallowed: if a benchmarked callable fails,
  the exception propagates instead of printing a misleading timing line.
"""

import argparse
import inspect
import time
from statistics import mean

from sqlalchemy import event

from database import SessionLocal, engine
from main import (
    get_admin_analytics,
    get_admin_overview,
    get_demo_overview,
    get_department_load,
    get_opd_status,
)

counter = {"n": 0}


@event.listens_for(engine, "before_cursor_execute")
def _count(conn, cursor, statement, parameters, context, executemany):
    counter["n"] += 1


def _invoke(func, session):
    """Call a FastAPI endpoint function with the session it declares.

    All benchmarked endpoints take ``db`` (Depends default), but go through
    this helper so a future signature change fails loudly here instead of
    silently benchmarking a default-session call.
    """
    params = inspect.signature(func).parameters
    if "db" in params:
        return func(db=session)
    if params:
        raise TypeError(f"{func.__name__} has parameters {list(params)} but no 'db'")
    return func()


def measure(label, func, iterations=40):
    if iterations < 1:
        raise ValueError("iterations must be >= 1")
    session = SessionLocal()
    try:
        # Warm up so connection setup and caches are not part of the sample.
        _invoke(func, session)
        session.expunge_all()

        durations = []
        queries_before = counter["n"]
        for _ in range(iterations):
            # Expire the identity map so repeat calls re-query the DB like a
            # fresh request would, instead of serving cached objects for free.
            session.expunge_all()
            started = time.perf_counter()
            _invoke(func, session)
            durations.append((time.perf_counter() - started) * 1000)
        timed_queries = counter["n"] - queries_before

        per_call = timed_queries / iterations
        print(
            f"{label:<26} queries/call={per_call:6.2f} (total={timed_queries})  "
            f"mean={mean(durations):6.2f} ms  max={max(durations):6.2f} ms"
        )
        return {"label": label, "queries_total": timed_queries, "queries_per_call": per_call,
                "mean_ms": mean(durations), "max_ms": max(durations)}
    finally:
        session.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Benchmark read-heavy dashboard endpoints.")
    parser.add_argument("--iterations", type=int, default=40)
    args = parser.parse_args()
    for label, func in (
        ("GET /opds", get_opd_status),
        ("GET /admin/department-load", get_department_load),
        ("GET /admin/analytics", get_admin_analytics),
        ("GET /admin/overview", get_admin_overview),
        ("GET /demo/overview", get_demo_overview),
    ):
        measure(label, func, iterations=args.iterations)
