import pytest
from conftest import patient_headers
from ticket_stream import revision
from fastapi import HTTPException


def test_private_invalidation_stream(client, registered):
    visit = registered()
    pid = visit['id']
    url = f'/patients/{pid}/updates?frames=1'
    owner = patient_headers(client, visit['phone'])
    assert client.get(url).status_code in (401, 403)
    assert client.get(url, headers=patient_headers(client,'9000000071')).status_code == 403
    stream = client.get(url, headers=owner)
    assert stream.text == 'data: ready\n\n' and 'no-store' in stream.headers['cache-control']
    token = owner['Authorization'].split()[1]
    before = revision(pid, token)
    assert client.put(f'/patients/{pid}/call').is_success
    assert revision(pid, token) != before
    with pytest.raises(HTTPException):
        revision(pid, 'invalid')


def test_open_stream_refreshes_after_call(client, registered):
    import asyncio
    from starlette.requests import Request
    from ticket_stream import updates

    visit = registered()
    pid = visit['id']
    bearer = patient_headers(client, visit['phone'])['Authorization'].encode()

    async def receive():
        return {'type': 'http.request', 'body': b'', 'more_body': False}

    request = Request({'type': 'http', 'headers': [(b'authorization', bearer)]}, receive)

    async def consume():
        response = await updates(pid, request, frames=2)
        frames = response.body_iterator
        assert await anext(frames) == 'data: ready\n\n'
        assert client.put(f'/patients/{pid}/call').is_success
        assert await anext(frames) == 'data: refresh\n\n'
        with pytest.raises(StopAsyncIteration):
            await anext(frames)

    asyncio.run(consume())
