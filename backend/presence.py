"""Anonymous map presence, local to one process. No account or location data."""
from collections import deque
from dataclasses import dataclass
from secrets import token_urlsafe
from threading import Lock
from time import monotonic
from typing import Literal

from fastapi import APIRouter, HTTPException, Response
from fastapi.exceptions import RequestValidationError
from fastapi.routing import APIRoute
from pydantic import BaseModel, ConfigDict

TTL = 15
MAX_VISITORS = 512
MAX_REQUESTS_PER_SECOND = 256
GESTURE_INTERVAL = 3
NO_STORE = {"Cache-Control": "no-store"}
Gesture = Literal["wave", "thanks", "hello"]


class PresenceUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, str_max_length=64)
    secret: str | None = None
    gesture: Gesture | None = None
    leave: bool = False


class _PrivateRoute(APIRoute):
    def get_route_handler(self):
        handle = super().get_route_handler()

        async def private(request):
            try:
                return await handle(request)
            except RequestValidationError:
                # Default validation errors echo input, potentially including a secret.
                raise HTTPException(422, "Invalid presence update", headers=NO_STORE) from None

        return private


router = APIRouter(route_class=_PrivateRoute)


@dataclass
class _Visitor:
    seen: float
    last_gesture: float | None = None


@dataclass(frozen=True)
class _Event:
    sent: float
    owner: str
    id: str
    gesture: Gesture


_lock = Lock()
_visitors: dict[str, _Visitor] = {}
_events: deque[_Event] = deque(maxlen=64)
_requests: deque[float] = deque()


def _throttled():
    raise HTTPException(429, "Try again later", headers={**NO_STORE, "Retry-After": "3"})


@router.post("/map/presence")
def presence(update: PresenceUpdate, response: Response):
    response.headers.update(NO_STORE)
    with _lock:
        now = monotonic()
        # A shared rolling limit also covers callers rotating secrets without tracking IPs.
        while _requests and _requests[0] <= now - 1:
            _requests.popleft()
        if len(_requests) >= MAX_REQUESTS_PER_SECOND:
            _throttled()
        _requests.append(now)

        for key, visitor in list(_visitors.items()):
            if visitor.seen <= now - TTL:
                del _visitors[key]
        while _events and _events[0].sent <= now - TTL:
            _events.popleft()

        secret = update.secret or ""
        if update.leave:
            _visitors.pop(secret, None)
            secret = ""
        else:
            visitor = _visitors.get(secret)
            if visitor is None:
                if len(_visitors) >= MAX_VISITORS:
                    _throttled()
                secret = token_urlsafe(32)
                visitor = _visitors[secret] = _Visitor(now)
            if update.gesture:
                if visitor.last_gesture is not None and now - visitor.last_gesture < GESTURE_INTERVAL:
                    _throttled()
                visitor.last_gesture = now
                _events.append(_Event(now, secret, token_urlsafe(12), update.gesture))
            visitor.seen = now

        return {
            "secret": secret,
            "others": len(_visitors) - int(not update.leave),
            "events": [
                {"id": event.id, "gesture": event.gesture}
                for event in _events if event.owner != secret and event.owner in _visitors
            ],
        }
