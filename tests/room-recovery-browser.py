"""Run from backend: python ../tests/room-recovery-browser.py http://127.0.0.1:8794"""
import json
import os
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

origin = sys.argv[1].rstrip('/')
if origin != f'http://127.0.0.1:{urlsplit(origin).port}':
    raise ValueError('Expected local static server on 127.0.0.1 with explicit port')
os.environ['QL_OPERATIONS_V2'] = '0'
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'backend' / 'tests'))
import conftest as fixture  # noqa: E402 - temporary SQLite before main


def local(route):
    req = route.request
    if urlsplit(req.url).path.endswith('/stream'):
        return route.abort()
    cors = {'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true',
            'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS',
            'access-control-allow-headers': 'authorization, content-type',
            'access-control-expose-headers': 'Retry-After'}
    if req.url.startswith('https://queueless-api-tpwt.onrender.com/'):
        path = req.url.removeprefix('https://queueless-api-tpwt.onrender.com')
    elif req.url.startswith(origin + '/api/'):
        path = req.url[len(origin + '/api'):]
    elif req.method in ('GET', 'HEAD') and req.url.startswith(origin + '/'):
        return route.continue_()
    else:
        return route.abort()
    if req.method == 'OPTIONS':
        return route.fulfill(status=204, headers=cors)
    headers = {k: v for k, v in req.headers.items() if k in ('authorization', 'content-type')}
    r = client.request(req.method, path, headers=headers, content=req.post_data_buffer)
    if r.status_code >= 400:
        print(req.method, urlsplit(req.url).path, r.status_code, flush=True)
    if 'retry-after' in r.headers:
        cors['retry-after'] = r.headers['retry-after']
    route.fulfill(status=r.status_code, headers=cors, body=r.content, content_type=r.headers.get('content-type'))


def post(path, payload, headers=None):
    response = client.post(path, json=payload, headers=headers)
    response.raise_for_status()
    return response.json()


def run(browser):
    login = post('/auth/staff-login', {'employee_code': os.environ['ADMIN_CODE'], 'pin': os.environ['ADMIN_PIN']})
    token = login['access_token']
    headers = {'Authorization': f'Bearer {token}'}
    post('/rooms', {'code': '404', 'name': 'Legacy', 'department_code': 'general',
                    'services': [{'service_code': 'general', 'avg_minutes': 6}]}, headers)
    os.environ['QL_MAP_ROOMS'] = 'true'
    with fixture.main.SessionLocal.begin() as db:
        fixture.main.room_catalog.provision(db)
    rows = client.get('/rooms', headers=headers).json()
    ids = {r['code']: r['id'] for r in rows}
    other, target = ids['P102'], ids['P101']
    page = browser.new_page(timezone_id='UTC', locale='en-US', service_workers='block')
    page.route('**/*', local)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    session = json.dumps(dict(role='admin', name='Admin', token=token))
    page.add_init_script(f'localStorage.setItem("queueless.portal", {json.dumps(session)})')
    page.set_default_timeout(12000)
    page.goto(origin + '/admin')
    page.locator('#accounts summary').first.click()
    staff = next(x for x in client.get('/auth/accounts', headers=headers).json()['accounts']
                 if x['employee_code'] == os.environ['STAFF_CODE'])
    permissions = page.locator(f'[data-permissions="{staff["id"]}"]')
    permissions.click()
    modal = page.locator('dialog[open]')
    expect(modal.locator('input[type=checkbox]')).to_have_count(8)
    for hint in modal.locator('[aria-controls^="help-"]').all():
        hint.click()
        expect(hint).to_have_attribute('aria-expanded', 'true')
        expect(modal.locator('#' + hint.get_attribute('aria-controls'))).to_contain_text('Not for')
    modal.locator('[data-permission-dept]').select_option(index=1)
    for preset, expected in {'doctor': ['doctor','shift','queue'], 'dispatch':['dispatch','queue'],
                             'triage':['intake','priority'], 'clinical':['clinical','shift'],
                             'pharmacy':['pharmacy','shift'], 'shift':['shift'], 'clear':[]}.items():
        modal.locator(f'[data-preset="{preset}"]').click()
        checked = modal.locator('input:checked').evaluate_all('(nodes)=>nodes.map(n=>n.value)')
        assert sorted(checked) == sorted(expected), (preset, checked)
        if preset == 'doctor':
            expect(modal.locator('footer button')).to_be_disabled()
    modal.get_by_text('Reception preset').click()
    expect(modal.locator('input:checked')).to_have_count(3)
    modal.locator('footer button').click()
    expect(modal.get_by_role('status')).to_have_text('Saved')
    page.keyboard.press('Escape')
    permissions.click()
    for cap in ('intake', 'dispatch', 'queue'):
        expect(modal.locator(f'input[value="{cap}"]')).to_be_checked()
    modal.get_by_text('Clear all').click()
    modal.locator('footer button').click()
    expect(modal.get_by_role('status')).to_have_text('Saved')
    page.keyboard.press('Escape')
    print('PASS admin account permission hints, save, reopen, revoke')
    link = f'/admin/rooms?room={target}#shift-form'
    page.goto(origin + '/reception/twin')
    page.locator(f'a[href="{link}"]').first.click()
    page.wait_for_url(origin + link)
    room = page.locator('#shift-room')
    inventory = page.locator('#shift-inventory')
    checkin = page.locator('button#shift-checkin')
    expect(room).to_have_value(str(target))
    expect(page.locator('[data-map-room]')).to_have_count(24)
    expect(room.locator('option')).to_have_count(25)
    expect(room).not_to_contain_text('404')
    expect(page.locator('#room-code')).to_have_count(0)
    for code in fixture.main.room_catalog.OPD:
        page.locator(f'[data-map-room="{code}"]').click()
        expect(room).to_have_value(str(ids[code]))
    page.locator('[data-map-room="P101"]').click()
    now = datetime.now(timezone(timedelta(hours=7))).replace(second=0, microsecond=0)

    def submit(name, start, end, expected_room=target):
        opened = now + timedelta(hours=start)
        closed = now + timedelta(hours=end)
        page.fill('#shift-staff', name)
        page.fill('#shift-close', closed.strftime('%Y-%m-%dT%H:%M'))
        page.fill('#shift-open', opened.strftime('%Y-%m-%dT%H:%M'))
        with page.expect_response(lambda r: r.request.method == 'POST' and
                                  urlsplit(r.url).path.endswith('/rooms/shifts')) as result:
            page.locator('#shift-form button[type=submit]').click()
        response = result.value
        assert response.status == 201, response.text()
        payload = response.request.post_data_json
        assert payload['room_id'] == expected_room
        for key, expected in [('open_at', opened), ('close_at', closed)]:
            assert datetime.fromisoformat(payload[key].replace('Z', '+00:00')) == expected
        return response.json()

    current = submit('Current Nurse', -1, 2)
    expect(checkin).to_be_visible()
    page.goto(origin + '/doctor/room')
    page.locator('#doctor-room-select').select_option(str(target))
    page.locator(f'a[href="{link}"]').click()
    page.wait_for_url(origin + link)
    page.reload()
    expect(room).to_have_value(str(target))
    expect(inventory).to_contain_text('Current Nurse')
    expect(checkin).to_be_visible()
    room.select_option(str(other))
    expect(inventory).not_to_contain_text('Current Nurse')
    expect(checkin).to_have_count(0)
    submit('Upcoming Only', 2, 3, other)
    expect(inventory).to_contain_text('Upcoming Only')
    expect(checkin).to_have_count(0)
    room.select_option(str(target))
    expect(checkin).to_be_visible()
    page.fill('#shift-staff', 'Conflict Nurse')
    # 2..3 touches the end of -1..2, so the boundary is legal.
    submit_button = page.locator('#shift-form button[type=submit]')
    expect(submit_button).to_be_enabled()
    page.fill('#shift-open', now.strftime('%Y-%m-%dT%H:%M'))
    expect(submit_button).to_be_disabled()
    expect(inventory).to_contain_text('Current Nurse')
    expect(inventory).not_to_contain_text('Conflict Nurse')
    submit('Future Nurse', 3, 5)
    expect(inventory).to_contain_text('Future Nurse')
    expect(inventory).to_contain_text('Current Nurse')
    with page.expect_response(lambda r: r.request.method == 'POST' and
                              urlsplit(r.url).path.endswith('/check-in')) as checked:
        checkin.click()
    assert checked.value.status == 200, checked.value.text()
    assert urlsplit(checked.value.url).path.endswith(f"/rooms/shifts/{current['id']}/check-in")
    expect(checkin).to_have_count(0)
    page.reload()
    expect(room).to_have_value(str(target))
    for name in ('Current Nurse', 'Future Nurse'):
        expect(inventory).to_contain_text(name)
    expect(checkin).to_have_count(0)
    page.locator('[data-map-room="B01"]').click()
    second = submit('Second Nurse', -1, 2, ids['B01'])
    post(f"/rooms/shifts/{second['id']}/check-in", {}, headers)
    page.goto(origin + '/reception/twin')
    expect(page.locator('article').filter(has_text='P101')).to_contain_text('Ready', ignore_case=True)
    expect(page.locator(f'a[href="{link}"]')).to_have_count(0)
    expect(page.locator('article')).to_have_count(4)
    page.locator('#twin-service').select_option('cardiology')
    page.reload()
    expect(page.locator('#twin-service')).to_have_value('cardiology')
    expect(page.locator('article').filter(has_text='B04')).to_have_count(1)
    expect(page.locator('article')).to_have_count(4)
    from models.patient import Patient
    visits = [post('/rooms/visits', dict(name='QA Visit', phone=f'91000300{i:02}', age=34,
              service='general', priority='regular', idempotency_key=f'visit-test-{i}'), headers)['id']
              for i in range(4)]
    with fixture.main.SessionLocal.begin() as db:
        for i, pid in enumerate(visits):
            db.get(Patient, pid).status = 'waiting' if i else 'consulting'
    page.goto(origin + '/doctor/room?service=cardiology')
    expect(page.locator('#doctor-room-select')).to_contain_text('B04')
    page.locator('#doctor-service').select_option('general')
    page.locator('#doctor-room-select').select_option(str(ids['B02']))
    page.reload()
    expect(page.locator('#doctor-room-select')).to_have_value(str(ids['B02']))
    expect(page.locator('[data-unassigned]')).to_contain_text('3')
    page.goto(origin + '/doctor')
    page.get_by_role('button', name='General Medicine', exact=True).click()
    expect(page.get_by_text('Call Now', exact=True).first).to_be_disabled()
    expect(page.get_by_text('Complete Consultation', exact=False)).to_have_count(0)
    assert not errors, errors
    page.close()
    login = post('/auth/staff-login', {'employee_code': os.environ['STAFF_CODE'], 'pin': os.environ['STAFF_PIN']})
    page = browser.new_page(locale='en-US', service_workers='block', viewport={'width':390,'height':850})
    page.set_default_timeout(10000)
    page.route('**/*', local)
    page.on('pageerror', lambda error: errors.append(str(error)))
    session = json.dumps(dict(role='staff', name='QA', token=login['access_token']))
    page.add_init_script(f'localStorage.setItem("queueless.portal", {json.dumps(session)})')
    page.goto(origin + '/doctor')
    page.get_by_role('button', name='General Medicine', exact=True).click()
    page.get_by_text('Complete Consultation', exact=False).click()
    with page.expect_response(lambda r: r.url.endswith(f'/patients/{visits[0]}/complete')) as result:
        page.locator('[role=group] button').first.click()
    assert result.value.status == 200
    expect(page.get_by_text('Call Next Patient', exact=False)).to_be_enabled()
    page.goto(origin + '/reception?service=general')
    service_filter = page.locator('#desk-pending select[aria-label]').first
    service_filter.select_option('cardiology')
    page.reload()
    expect(service_filter).to_have_value('cardiology')
    service_filter.select_option('general')
    for code in ('P101', 'B01'):
        picker = page.locator(f'[data-room-ticket="{code}"]')
        expect(picker).to_be_enabled()
        expect(picker.locator('option')).to_have_count(4)
    for code in ('B02', 'B03'):
        expect(page.locator(f'[data-room-ticket="{code}"]')).to_have_count(0)
        expect(page.locator(f'[data-dispatch-room="{code}"] button').first).to_be_disabled()
    page.locator(f'[data-ticket-id="{visits[1]}"]').click()
    with page.expect_response(lambda r: r.url.endswith('/rooms/assignments')) as result:
        page.locator('[data-dispatch-room="P101"]').get_by_text('Send here').click()
    assert result.value.status in (200, 201)
    page.goto(origin + '/reception/twin')
    expect(page.locator('dl dd').first).to_have_text('2')
    expect(page.locator('dl dd').nth(1)).to_have_text('1')
    page.on('dialog', lambda dialog: dialog.accept())
    def event(button, expected):
        with page.expect_response(lambda r: r.url.endswith(f'/rooms/visits/{visits[1]}/events')) as response:
            button.click()
        assert response.value.ok, response.value.status
        with fixture.main.SessionLocal() as db:
            actual = db.get(Patient, visits[1]).status
            assert actual == expected, (actual, expected)
        print('PASS browser -> API -> DB', expected)

    page.goto(origin + '/reception?service=general')
    event(page.locator('[data-desk-call="P101"]'), 'called')
    page.goto(origin + '/doctor/room?service=general')
    page.locator('#doctor-room-select').select_option(str(target))
    event(page.get_by_role('button', name='Start consultation'), 'consulting')
    page.reload()
    page.locator('#doctor-room-select').select_option(str(target))
    event(page.get_by_role('button', name='Complete & free room'), 'completed')
    page.goto(origin + '/reception/twin?service=general')
    expect(page.locator('dl dd').first).to_have_text('2')
    expect(page.locator('dl dd').nth(1)).to_have_text('0')
    page.goto(origin + '/reception?service=general')
    page.locator('[data-room-ticket="B01"]').select_option(str(visits[2]))
    from models.room_twin import Assignment
    with fixture.main.SessionLocal() as db:
        assert not db.query(Assignment).filter_by(patient_id=visits[2]).count()
    with page.expect_response(lambda r: r.url.endswith('/rooms/assignments')) as result:
        page.locator('[data-dispatch-room="B01"]').get_by_text('Send here').click()
    assert result.value.ok
    page.reload()
    expect(page.locator('[data-room-ticket="B01"] option')).to_have_count(2)
    with fixture.main.SessionLocal() as db:
        assignment = db.query(Assignment).filter_by(patient_id=visits[2], status='active').one()
        assert assignment.room_id == ids['B01']
        assert db.get(Patient, visits[2]).status == 'waiting'
    print('PASS two ready, two closed; room-first and ticket-first persisted, no auto-call')
    assert not errors, errors
    page.close()
    print('PASS legacy room recovery, twin link, ICT, overlap and check-in')


with fixture.TestClient(fixture.main.app) as client, sync_playwright() as pw:
    chromium = pw.chromium.launch()
    run(chromium)
    chromium.close()
