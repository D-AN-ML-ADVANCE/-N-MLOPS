import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

import presence


@pytest.fixture
def post(monkeypatch):
    app = FastAPI()
    app.include_router(presence.router)
    monkeypatch.setattr(presence, "_visitors", {})
    monkeypatch.setattr(presence, "_events", presence.deque(maxlen=64))
    monkeypatch.setattr(presence, "_requests", presence.deque())
    monkeypatch.setattr(presence, "monotonic", lambda: 0)
    with TestClient(app) as client:
        def send(status=200, **body):
            result = client.post("/map/presence", json=body)
            assert result.headers["cache-control"] == "no-store"
            assert result.status_code == status
            return result.json()
        yield send


def test_other_only_and_leave(post):
    a = post(secret="not-server-issued", gesture="wave")
    assert a["secret"] and a["secret"] != "not-server-issued"
    assert a["others"] == 0 and not a["events"]
    b = post(secret=None, gesture="thanks")
    assert b["others"] == 1 and b["secret"] != a["secret"]
    event, = b["events"]
    assert event == {"id": event["id"], "gesture": "wave"}
    assert event["id"] and a["secret"] not in str(b)
    assert post(secret=b["secret"], gesture=None) == b
    assert post(secret=a["secret"])["events"][0]["gesture"] == "thanks"
    assert post(secret=b["secret"], leave=True, gesture="hello")["others"] == 1
    assert post(secret=a["secret"]) == a


def test_event_expires_even_when_owner_refreshes(post, monkeypatch):
    a = post(gesture="hello")
    monkeypatch.setattr(presence, "monotonic", lambda: 14)
    post(secret=a["secret"])
    b = post()
    assert b["events"]
    monkeypatch.setattr(presence, "monotonic", lambda: 15)
    assert post(secret=b["secret"]) == {**b, "events": []}
    monkeypatch.setattr(presence, "monotonic", lambda: 29)
    assert post(secret=b["secret"])["others"] == 0
    assert post(secret=a["secret"])["secret"] != a["secret"]


def test_limits(post, monkeypatch):
    monkeypatch.setattr(presence, "MAX_VISITORS", 1)
    monkeypatch.setattr(presence, "MAX_REQUESTS_PER_SECOND", 3)
    key = post(gesture="wave")["secret"]
    post(429, secret=key, gesture="hello")
    post(429)
    post(429, secret=key)
    monkeypatch.setattr(presence, "monotonic", lambda: 3)
    assert post(secret=key, gesture="thanks")["secret"] == key


@pytest.mark.parametrize("body", [{"location": "private"}, {"gesture": "private"},
                                  {"secret": "private" * 10}, {"leave": "false"}])
def test_rejects_extra_or_invalid_data_without_echo(post, body):
    assert "private" not in str(post(422, **body))
    assert post()["others"] == 0
