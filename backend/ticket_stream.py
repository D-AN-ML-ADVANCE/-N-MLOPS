"""Private invalidations only; no identifier, clinical content or JWT in a frame."""
import asyncio

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import StreamingResponse

from auth import claims_may_access, decode_token, require_patient_token
from database import SessionLocal
from models import Patient, Assignment, RoomState
from care import Handoff

router = APIRouter()


def revision(pid, token):
    claims = decode_token(token, 'patient')  # expiry and server-side logout on every check
    with SessionLocal() as db:
        patient = db.get(Patient, pid)
        if not claims_may_access(claims, patient):
            raise HTTPException(403, 'Ticket unavailable')
        assignment = (db.query(Assignment.id, RoomState.version)
                      .outerjoin(RoomState, RoomState.room_id == Assignment.room_id)
                      .filter(Assignment.patient_id == pid, Assignment.status == 'active').first())
        step = (db.query(Handoff.id).filter_by(patient_id=pid, returned_at=None)
                .order_by(Handoff.id.desc()).first())
        return (patient.created_at, patient.status, patient.visit_step, patient.token_number,
                patient.department, patient.priority, assignment, step)


@router.get('/patients/{patient_id}/updates')
async def updates(patient_id: int, request: Request, frames: int = Query(60, ge=1, le=60),
                  claims: dict = Depends(require_patient_token)):
    if not 0 < patient_id <= 2147483647:
        raise HTTPException(404, 'Ticket unavailable')
    token = request.headers['authorization'].partition(' ')[2]
    initial = await asyncio.to_thread(revision, patient_id, token)

    async def events():
        previous = initial
        yield 'data: ready\n\n'
        for _ in range(1, frames):
            await asyncio.sleep(2)
            if await request.is_disconnected():
                return
            try:
                current = await asyncio.to_thread(revision, patient_id, token)
            except HTTPException:
                return
            if current[0] != initial[0]:
                return
            yield 'data: refresh\n\n' if current != previous else ': heartbeat\n\n'
            if current[1] in ('completed', 'cancelled', 'absent', 'skipped'):
                return
            previous = current

    return StreamingResponse(events(), media_type='text/event-stream',
                             headers={'X-Accel-Buffering': 'no', 'Cache-Control': 'private, no-store'})
