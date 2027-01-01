"""QA_SITE_PORT=8820 QA_V2_PORT=8821: fresh disposable V2 SQLite only."""
import os
from datetime import datetime, timedelta, timezone
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

SITE = 'http://127.0.0.1:' + str(int(os.getenv('QA_SITE_PORT', '8820')))
API = 'http://127.0.0.1:' + str(int(os.getenv('QA_V2_PORT', '8821')))
PIN = '123456'  # conftest seed only
errors = []


def local(route):
    r = route.request
    u = urlsplit(r.url)
    if r.url.startswith(SITE + '/') and not u.path.startswith('/api/'):
        return route.continue_()
    if u.hostname not in ('127.0.0.1', 'queueless-api-tpwt.onrender.com') or u.path.endswith('/stream'):
        return route.abort()
    if u.path.endswith('/updates'):
        return route.continue_(url=API + u.path.removeprefix('/api'))
    res = route.fetch(url=API + u.path.removeprefix('/api') + ('?' + u.query if u.query else ''), max_redirects=0)
    route.fulfill(response=res, headers={**res.headers, 'access-control-allow-origin': SITE})


def login(role, code, pin=PIN, width=1280):
    p = browser.new_page(viewport=dict(width=width, height=880), service_workers='block', timezone_id='UTC', locale='en-US')
    p.route('**/*', local)
    p.route_web_socket('**/*', lambda socket: socket.close())
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.set_default_timeout(12000)
    p.goto(SITE + '/login/' + role)
    p.fill('#employee-code', code)
    p.fill('#pin', pin)
    p.locator('#section-login-form button[type=submit]').click()
    p.wait_for_url(SITE + '/' + ('doctor' if role == 'staff' else role))
    return p


def write(page, button, suffix):
    with page.expect_response(lambda r: r.request.method in ('POST','PUT') and r.url.endswith(suffix)) as event:
        button.click()
    assert event.value.ok, (suffix, event.value.status)
    print('PASS', suffix, flush=True)
    return event.value.json()


with sync_playwright() as pw:
    browser = pw.chromium.launch()
    api = pw.request.new_context(base_url=API)

    def auth(code, pin=PIN):
        resp = api.post('/auth/staff-login', data={'employee_code':code,'pin':pin})
        return {'Authorization':'Bearer '+resp.json()['access_token']}

    manager = auth('HOSP-001')
    clerk = auth('DR-101')
    assert api.get('/operations/me',headers=manager).json()['enabled']
    admin = auth('ADM-001')
    directory = api.get('/operations/directory',headers=manager).json()
    dept = next(d['id'] for d in directory['departments'] if d['code']=='general')
    def grant(headers, caps):
        uid = api.get('/operations/me',headers=headers).json()['user_id']
        assert api.put(f'/operations/staff/{uid}',headers=manager,data=dict(revision=0,department_id=dept,capabilities=caps,doctor_id=next((d['id'] for d in directory['doctors'] if d['department_id']==dept),None) if 'doctor' in caps else None)).ok
        return uid
    grant(clerk, ['dispatch', 'queue', 'intake'])
    now = datetime.now(timezone.utc)
    duty = []
    destination = os.getenv('QA_DEST_ROOM', 'P102')
    for code in ['P101',destination]:
        account = api.post('/auth/accounts',headers=admin,data=dict(role='staff',name='QA '+code,admin_pin=PIN)).json()
        owner = auth(account['employee_code'],account['pin'])
        uid = grant(owner, ['shift','queue'] + (['doctor'] if code == destination else []))
        room = api.post('/rooms',headers=manager,data=dict(code=code,name='Exam '+code,department_code='general',services=[{'service_code':'general','avg_minutes':6}])).json()
        shift = api.post('/rooms/shifts',headers=manager,data=dict(room_id=room['id'],staff_name='Duty',assigned_user_id=uid,
            open_at=(now-timedelta(minutes=5)).isoformat(),close_at=(now+timedelta(hours=1)).isoformat())).json()
        duty.append((owner,shift['id']))
    desk = login('staff','DR-101')
    desk.goto(SITE+'/reception')
    expect(desk.locator('[data-dispatch-room]')).to_have_count(2,timeout=12000)
    patient = browser.new_page(viewport=dict(width=390,height=840), service_workers='block')
    patient.route('**/*',local)
    patient.on('pageerror',lambda e: errors.append(str(e)))
    patient.goto(SITE+'/verify')
    if os.getenv('QA_MOCK_OUTBOX'):
        from pathlib import Path
        patient.fill('input[type=email]', 'patient@example.org')
        patient.click('button[type=submit]')
        patient.wait_for_selector('input[name=code]')
        patient.fill('input[name=code]', Path(os.environ['QA_MOCK_OUTBOX']).read_text().strip())
        patient.click('button[type=submit]')
    else:
        patient.locator('#phone-country').select_option('VN')
        if patient.locator('input[value=sms]').count():
            patient.locator('input[value=sms]').check()
        patient.fill('#phone','0912345678')
        with patient.expect_response(lambda r:r.url.endswith('/auth/request-otp')) as sent:
            patient.click('button[type=submit]')
        patient.fill('#otp',sent.value.json()['dev_code'])
        patient.click('button[type=submit]')
    patient.wait_for_url('**/register')
    patient.fill('#name','Self Registration')
    patient.fill('#age','34')
    with patient.expect_response(lambda r:r.request.method=='POST' and r.url.endswith('/patients')) as created:
        patient.locator('#register-form button[type=submit]').click()
    v = created.value.json()
    pid, token = v['id'],v['token_number']
    patient.wait_for_url('**/queue/'+str(pid))
    step = patient.locator('[data-ticket-step]')
    expect(step).to_have_attribute('data-ticket-step', 'awaiting_assignment', timeout=20000)
    expect(step.locator('a')).to_have_count(0)
    for anchor in ['desk-call', 'desk-rooms', 'desk-pending']:
        desk.locator(f'[data-desk-steps] a[href="#{anchor}"]').click()
        expect(desk.locator('#' + anchor)).to_be_in_viewport()
    expect(desk.locator('[data-desk-call-empty]')).to_be_visible()
    ticket = desk.locator(f'[data-ticket-id="{pid}"]')
    expect(ticket).to_contain_text(f'#{token} Self Registration',timeout=12000)
    ticket.click()
    print('PASS new patient ticket arrived without reload',flush=True)
    send = desk.locator('[data-dispatch-room=P101] button')
    expect(send).to_be_disabled()
    expect(desk.locator('[data-no-ready-room]')).to_be_visible()
    for owner,sid in duty:
        assert api.post(f'/rooms/shifts/{sid}/check-in',headers=owner).ok
    expect(send).to_be_enabled(timeout=12000)
    expect(desk.locator('[data-no-ready-room]')).to_have_count(0)
    # A separate real socket proves delivery independently of the UI polling fallback.
    from urllib.request import Request, urlopen
    bearer = patient.evaluate("JSON.parse(localStorage.getItem('queueless.patient')).token")
    req = Request(f'{API}/patients/{pid}/updates?frames=4', headers={'Authorization': 'Bearer '+bearer})
    with urlopen(req, timeout=10) as stream:
        assert stream.readline() == b'data: ready\n'
        assigned = write(desk,send,'/rooms/assignments')
        assert any(line == b'data: refresh\n' for line in stream)
    print('PASS private SSE over HTTP after assignment', flush=True)
    assert assigned['patient_id']==pid and assigned['token_number']==token
    expect(ticket).to_have_count(0)
    expect(patient.locator('a[href*="room=p101&visit="]').first).to_be_visible(timeout=20000)
    desk.get_by_role('button',name='Transfer…',exact=True).click()
    form = desk.locator('fieldset').filter(has_text='Self Registration')
    form.locator('select').first.select_option(destination)
    form.locator('select').last.select_option('request')
    moved = write(desk,form.get_by_role('button',name='Confirm transfer'),'/assignments/transfer')
    assert moved['patient_id']==pid and moved['token_number']==token and moved['room_code']==destination
    assigned = patient.locator(f'[data-assigned-room="{destination}"]')
    expect(assigned).to_be_visible(timeout=20000)
    expect(step).to_have_attribute('data-ticket-step', 'waiting')
    expect(step).to_contain_text('Wait outside until called')
    assert patient.evaluate('document.documentElement.scrollWidth <= innerWidth')
    if destination == 'P102':
        expect(assigned.locator('a[href*="room=p102&visit="]')).to_be_visible()
    else:
        expect(assigned).to_contain_text(destination)
        expect(assigned.locator('a')).to_have_count(0)
    expect(patient.locator('a[href*="room=p101&visit="]')).to_have_count(0)
    # The doctor calls while a second transfer is ready to confirm.
    desk.get_by_role('button',name='Transfer…',exact=True).click()
    form.locator('select').first.select_option('P101')
    form.locator('select').last.select_option('request')
    confirm = form.get_by_role('button', name='Confirm transfer')
    expect(confirm).to_be_enabled()
    assert api.post(f'/rooms/visits/{pid}/events',headers=duty[1][0],data=dict(type='call',idempotency_key='call-after-transfer')).ok
    expect(desk.locator(f'[data-dispatch-room="{destination}"]')).to_contain_text(f'Called: #{token}',timeout=12000)
    expect(desk.get_by_role('button',name='Transfer…',exact=True)).to_have_count(0)
    expect(confirm).to_be_disabled()
    expect(step).to_have_attribute('data-ticket-step', 'called', timeout=15000)
    expect(step).to_contain_text('Your turn')
    expect(step).to_have_attribute('data-assigned-room', destination)
    print('PASS pending -> wait outside -> called at correct room; reception steps', flush=True)
    if destination == 'P102':
        doctor = duty[1][0]
        def event(action):
            return api.post(f'/rooms/visits/{pid}/events', headers=doctor, data=dict(type=action))
        assert event('complete').status == 409
        assert event('consult').ok
        expect(step).to_have_attribute('data-ticket-step', 'consulting', timeout=15000)
        expect(step.locator('a')).to_have_count(0)
        assert api.post(f'/rooms/visits/{pid}/clinical/orders',headers=doctor,data=dict(type='lab',note='QA CBC')).ok
        expect(patient.get_by_text('P202',exact=False).first).to_be_visible(timeout=12500)
        tech_account = api.post('/auth/accounts',headers=admin,data=dict(role='staff',name='QA lab',admin_pin=PIN)).json()
        tech = auth(tech_account['employee_code'],tech_account['pin'])
        grant(tech, ['clinical'])
        step, = api.get('/care/pending',headers=tech).json()
        assert step['id'] == pid and step['note'] == 'QA CBC'
        assert api.post(f"/care/steps/{step['step_id']}/return",headers=tech).ok
        expect(patient.get_by_role('timer')).to_be_visible(timeout=12500)
        expect(patient.get_by_role('heading',name=f'#{token}',exact=True)).to_be_visible()
        assert event('call').ok and event('consult').ok
        if os.getenv('QA_MOCK_OUTBOX'):
            extra = api.post('/rooms/visits', headers=clerk, data=dict(name='Next', age=29,
                email='next@example.org', service='general', idempotency_key='second')).json()
            room = next(r for r in api.get('/rooms/snapshot?service=general', headers=clerk).json()['rooms'] if r['code'] == destination)
            assert api.post('/rooms/assignments', headers=clerk, data=dict(patient_id=extra['id'],
                room_id=room['room_id'], expected_room_version=room['room_version'], idempotency_key='next-slot')).ok
            call = desk.locator('[data-desk-call=P102]')
            expect(desk.locator('[data-dispatch-room=P102]')).to_contain_text(f'Consulting: #{token}', timeout=12000)
            expect(call).to_have_count(0)
        assert event('complete').ok
        if os.getenv('QA_MOCK_OUTBOX'):
            expect(call).to_contain_text('#' + str(extra['token_number']), timeout=12000)
            expect(desk.get_by_text('Consultation finished', exact=True)).to_be_visible()
            result = write(desk, call, f"/rooms/visits/{extra['id']}/events")
            assert result['status'] == 'called' and result['id'] == extra['id']
            expect(call).to_have_count(0, timeout=12000)
            print('PASS room handoff: blocked during consultation, one click from desk after completion')
        expect(patient.get_by_role('timer')).to_have_count(0, timeout=12500)
        print('PASS V2 real API doctor -> P202 -> technician -> original ticket -> completion',flush=True)
    assert not errors,errors
    print(f'PASS same ticket P101 -> {destination}, patient sees move, called ticket cannot transfer')
    # Let the last polling callbacks finish before disposing their request contexts.
    for page in (desk, patient):
        page.unroute_all(behavior='wait')
    browser.close()
