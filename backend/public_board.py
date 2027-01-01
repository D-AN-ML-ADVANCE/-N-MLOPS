"""One short-lived public snapshot per worker; no DB session held by idle clients."""
import asyncio
import json
import time
from threading import Lock

from database import SessionLocal
from fastapi import APIRouter, Query, Request
from fastapi.responses import StreamingResponse


def routes(read_board):
    router = APIRouter()
    lock = Lock()
    cached = None
    valid_until = 0.0

    def snapshot():
        nonlocal cached, valid_until
        with lock:
            if time.monotonic() >= valid_until:
                with SessionLocal() as db:
                    rows = read_board(db)
                cached = json.dumps(rows, separators=(',', ':'), allow_nan=False)
                valid_until = time.monotonic() + 1.8
            return cached

    @router.get('/opds/stream')
    async def stream(request: Request, frames: int = Query(60, ge=1, le=60)):
        first = await asyncio.to_thread(snapshot)

        async def events():
            previous = first
            yield f'retry: 2000\ndata: {first}\n\n'
            for _ in range(1, frames):
                await asyncio.sleep(2)
                if await request.is_disconnected():
                    return
                current = await asyncio.to_thread(snapshot)
                yield ('event: pulse\ndata: ok\n\n' if previous == current else f'data: {current}\n\n')
                previous = current

        return StreamingResponse(events(), media_type='text/event-stream',
                                 headers={'X-Accel-Buffering': 'no', 'Cache-Control': 'no-store, no-transform'})

    return router
