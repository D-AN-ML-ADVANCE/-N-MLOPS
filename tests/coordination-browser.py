"""Run with Playwright Python, a local static export and a disposable FastAPI database."""
import base64
import os
import sys
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

base = 'http://127.0.0.1:' + str(int(sys.argv[1]))
api = 'http://127.0.0.1:' + str(int(sys.argv[2]))
shots = os.getenv('INTAKE_SHOTS')


def intercept(route):
    req = route.request
    url = urlsplit(req.url)
    if req.url.startswith(base + '/'):
        return route.continue_()
    if not url.hostname.endswith('.onrender.com'):
        return route.abort()
    res = route.fetch(url=api + url.path + ('?' + url.query if url.query else ''), max_redirects=0)
    route.fulfill(response=res, headers={**res.headers, 'Access-Control-Allow-Origin': base})


with sync_playwright() as pw:
    browser = pw.chromium.launch()
    family = browser.new_context(viewport={'width': 785, 'height': 981}, color_scheme='dark')
    patient = family.new_page()
    patient.route('**/*', intercept)
    patient.set_default_timeout(12000)
    patient.add_init_script("localStorage.setItem('queueless.locale','vi')")
    patient.goto(base + '/verify')
    patient.locator('#phone-country').select_option('VN')
    patient.fill('#phone', '0912345678')
    with patient.expect_response(lambda r: r.url.endswith('/auth/request-otp')) as sent:
        patient.click('button[type=submit]')
    assert sent.value.json()['delivery'] == 'debug'
    patient.fill('#otp', sent.value.json()['dev_code'])
    patient.click('button[type=submit]')
    patient.wait_for_url('**/register')
    patient.fill('#name', 'Demo')
    patient.fill('#age', '22')
    patient.fill('#symptoms', 'Demo\nvisit')
    submit = patient.locator('#register-form button[type=submit]')
    expect(submit).to_be_enabled()
    expect(patient.locator('#priority')).to_have_count(0)
    expect(patient.locator('#department')).to_have_count(0)
    for width in [785, 320, 390]:
        patient.set_viewport_size({'width': width, 'height': 981})
        assert patient.evaluate('document.documentElement.scrollWidth <= innerWidth')
        if shots:
            patient.screenshot(path=Path(shots)/f'intake-{width}.png', full_page=True)
    patient.locator('input[value=known]').check()
    choices = patient.locator('#department option').evaluate_all('options => options.map(o => o.value)')
    assert set(choices) == {'', 'general', 'dental', 'gastro', 'neurology', 'orthopedics', 'cardiology'}
    patient.locator('#department').select_option('cardiology')
    patient.locator('input[value=unsure]').check()
    with patient.expect_response(lambda r: r.url.endswith('/patients') and r.request.method == 'POST') as registration:
        submit.click()
    assert registration.value.status == 201
    assert 'priority' not in registration.value.request.post_data_json
    visit = registration.value.json()
    assert visit['priority'] == 'regular' and visit['department'] == 'general'
    patient.wait_for_url('**/queue/' + str(visit['id']))
    print('PASS no patient priority, 6 OPDs, unsure -> General, regular, multiline, mobile')
    staff = browser.new_page(viewport={'width': 390, 'height': 844})
    staff.route('**/*', intercept)
    staff.set_default_timeout(15000)
    staff.goto(base + '/login/staff')
    staff.fill('#employee-code', 'DR-101')
    staff.fill('#pin', '123456')
    staff.click('button[type=submit]')
    staff.wait_for_url('**/doctor')
    staff.get_by_role('button', name='General Medicine', exact=False).first.click()
    from datetime import datetime, timedelta, timezone
    staff.get_by_role('button',name='Call Next Patient').click()
    staff.get_by_role('button',name='Start Consultation').click()
    staff.get_by_text('Aftercare',exact=True).click()
    plan=staff.locator('form').filter(has_text='Signed external')
    plan.locator('input').first.fill('QA-29')
    plan.get_by_role('button', name='Add medicine').click()
    for label, value in [('Name','QA Item'), ('Strength','QA strength'), ('Quantity','3'), ('Unit','box'), ('Instructions','For testing only')]:
        plan.get_by_label(label, exact=label!='Quantity').fill(value)
    follow_day=(datetime.now(timezone.utc)+timedelta(days=5)).date().isoformat()
    plan.locator('input[type=date]').fill(follow_day)
    plan.locator('select').select_option('general')
    plan.locator('input[type=checkbox]').check()
    with staff.expect_response(lambda r:'/aftercare/visits/' in r.url and r.request.method=='POST') as save:
        plan.locator('button:not([type=button])').click()
    assert save.value.ok,save.value.status
    expect(staff.get_by_text('QA-29',exact=False).first).to_be_visible()
    staff.get_by_role('button',name='Complete Consultation').click()
    staff.get_by_role('button',name='Confirm',exact=True).click()
    staff.get_by_text('Pharmacy · awaiting dispensing').click()
    row=staff.locator('details[name=dispense]').first
    row.locator('summary').click(timeout=12000)
    patient.goto(base+'/')
    patient.get_by_text('Sau khám',exact=False).first.click()
    expect(patient.get_by_text('Chờ nhận thuốc',exact=False).first).to_be_visible()
    expect(patient.locator('a[href*="room=p405"]').first).to_be_visible()
    with patient.expect_download() as calendar:
        patient.get_by_text('Thêm vào lịch',exact=True).click()
    ics = calendar.value.path().read_text()
    assert 'DTSTART;VALUE=DATE:' in ics and 'QA-29' not in ics and 'Demo' not in ics
    print('PASS calendar date without patient details')
    expect(patient.get_by_text('QA Item', exact=True)).to_be_visible()
    expect(row.get_by_text('QA Item', exact=True)).to_be_visible()
    assert not patient.evaluate('document.documentElement.scrollWidth > innerWidth')
    print('PASS structured prescription at pharmacy and owner')
    if shots: patient.screenshot(path=Path(shots)/'aftercare29.png')
    row.locator('input').first.fill('WRONG')
    row.locator('input[type=checkbox]').check()
    expect(row.locator('button')).to_be_disabled()
    row.locator('input').first.fill('QA-29')
    expect(row.locator('input[type=checkbox]')).not_to_be_checked()
    row.locator('input[type=checkbox]').check()
    with staff.expect_response(lambda r:r.url.endswith('/dispense')) as save:
        row.locator('button').click()
    assert save.value.ok
    patient.reload()
    patient.get_by_text('Sau khám',exact=False).first.click()
    expect(patient.get_by_text('Đã cấp thuốc',exact=False).first).to_be_visible()
    expect(patient.locator('a[href*="department=general"]').first).to_be_visible()
    print('PASS plan, completion, pharmacy, exact reference, P405, patient status, follow-up')
    picker=patient.get_by_label('Chọn giờ (IST)')
    picker.select_option('09:00')
    patient.get_by_role('button',name='Đặt lịch',exact=True).click()
    expect(patient.get_by_text('Đã đặt · 09:00 IST')).to_be_visible()
    picker.select_option('09:30')
    patient.get_by_role('button',name='Đổi giờ',exact=True).click()
    expect(patient.get_by_text('Đã đặt · 09:30 IST')).to_be_visible()
    with patient.expect_download() as calendar:
        patient.get_by_text('Thêm vào lịch',exact=True).click()
    ics=calendar.value.path().read_text()
    assert 'T040000Z' in ics and 'T043000Z' in ics and 'QA' not in ics and 'Demo' not in ics
    staff.goto(base+'/reception')
    desk=staff.locator('section[aria-labelledby=appointment-title]')
    desk.locator('input[type=date]').fill(follow_day)
    expect(desk.locator('li')).to_contain_text('09:30')
    expect(desk.locator('li')).to_contain_text('Demo')
    if shots: patient.screenshot(path=Path(shots)/'booking33.png',full_page=True)
    # Simulate a slot crossing its cutoff while the cancellation prompt is open.
    cancel=patient.get_by_role('button',name='Hủy lịch',exact=True)
    cancel.click()
    pattern='**/aftercare/visits/*/slots'
    def due(route):
        route.fulfill(json=dict(date=follow_day,department='general',booked='09:30',slots=[],
                               checked_in=False,status='due',mutable=False),
                      headers={'Access-Control-Allow-Origin':base})
    patient.route(pattern,due)
    patient.evaluate("window.dispatchEvent(new Event('online'))")
    expect(patient.get_by_text('Đến giờ khám · 09:30 IST')).to_be_visible()
    expect(patient.get_by_role('button',name='Xác nhận hủy',exact=True)).to_have_count(0)
    expect(picker).to_have_count(0)
    patient.unroute(pattern,due)
    patient.evaluate("window.dispatchEvent(new Event('online'))")
    cancel.click()
    patient.get_by_role('button',name='Xác nhận hủy',exact=True).click()
    expect(patient.get_by_role('button',name='Đặt lịch',exact=True)).to_be_visible()
    staff.evaluate("window.dispatchEvent(new Event('focus'))")
    expect(desk.locator('li')).to_have_count(0)
    print('PASS booking, change time, private timed ICS, reception and cancellation')
    req=browser.new_context().request
    def login(code):
        response=req.post(api+'/auth/staff-login',data=dict(employee_code=code,pin='123456'))
        assert response.ok
        return {'Authorization':'Bearer '+response.json()['access_token']}
    admin=login('ADM-001'); clerk=login('DR-101')
    def post(path,data,headers=clerk):
        r=req.post(api+path,headers=headers,data=data)
        assert r.ok,(path,r.status)
        return r.json()
    now=datetime.now(timezone.utc)
    for code in ['P101','P102']:
        room=post('/rooms',dict(code=code,name='Test '+code,department_code='general',services=[dict(service_code='general',avg_minutes=6)]),admin)
        shift=post('/rooms/shifts',dict(room_id=room['id'],staff_name='Test shift',open_at=(now-timedelta(minutes=30)).isoformat(),close_at=(now+timedelta(hours=2)).isoformat(),accepts_new=True),admin)
        post('/rooms/shifts/'+str(shift['id'])+'/check-in',{})
    v=post('/rooms/visits',dict(phone='+84912345678',service='general',priority='regular',name='Test Transfer',age=25,idempotency_key='desk-test-29-intake'))
    rooms=req.get(api+'/rooms/snapshot?service=general',headers=clerk).json()['rooms']
    src=next(x for x in rooms if x['code']=='P101')
    post('/rooms/assignments',dict(room_id=src['room_id'],patient_id=v['id'],expected_room_version=src['room_version'],idempotency_key='desk-test-29-assign'))
    staff.add_init_script('''Object.defineProperty(window,'speechSynthesis',{value:{getVoices:()=>[{lang:'en-US'}],speak:u=>{window.uttered=u.text;u.onend()}}}); window.SpeechSynthesisUtterance=class {constructor(t){this.text=t}};''')
    account = patient.context.new_page()
    account.route('**/*',intercept)
    account.set_viewport_size({'width':320, 'height':700})
    account.goto(base+'/')
    staff.goto(base+'/reception')
    patient.goto(base+'/clinic-2d?room=p101&visit='+str(v['id']))
    staff.get_by_role('button',name='Use this suggestion').first.click()
    staff.get_by_role('button',name='Transfer…').first.click()
    move=staff.get_by_role('button',name='Confirm transfer').first
    expect(move).to_be_visible()
    if shots:
        move.scroll_into_view_if_needed();staff.screenshot(path=Path(shots)/'desk29.png')
    with staff.expect_response(lambda r:r.url.endswith('/assignments/transfer') and r.request.method=='POST') as result:
        move.click()
    assert result.value.ok
    assert result.value.request.post_data_json['reason']=='overload'
    assert not staff.evaluate('window.uttered')
    speak=staff.get_by_role('button',name='Announce',exact=True)
    speak.click()
    staff.wait_for_function('window.uttered !== undefined')
    assert staff.evaluate('window.uttered')==f"Token {v['token_number']}, room P102."
    staff.evaluate('window.speechSynthesis.getVoices=()=>[]')
    speak.click()
    expect(staff.get_by_text('Read aloud: Token',exact=False)).to_be_visible()
    print('PASS staffed transfer, explicit reason and manual PA (mock voice + missing voice fallback)')
    route=patient.get_by_role('button',name='Xem đường mới')
    expect(route).to_be_visible(timeout=16000)
    expect(patient.get_by_text('Phòng P102',exact=False).first).to_be_visible(timeout=12000)
    expect(account.get_by_role('button',name='Xem đường mới')).to_be_visible(timeout=14000)
    assert account.evaluate('document.documentElement.scrollWidth <= innerWidth')
    assert staff.evaluate('document.documentElement.scrollWidth <= innerWidth')
    account.get_by_role('button',name='Xem đường mới').click()
    account.wait_for_url('**/clinic-2d?room=p102&visit=*',timeout=15000)
    print('PASS account and synchronized 3D room bar')
    if shots:patient.screenshot(path=Path(shots)/'map-move29.png')
    route.click()
    patient.wait_for_function('location.search.includes("room=p102")')
    expect(route).to_have_count(0)
    print('PASS 3D transfer alert and reroute')
    post('/rooms/visits/'+str(v['id'])+'/events',dict(type='call'))
    speak.click()
    expect(staff.get_by_text('Cannot verify current queue.',exact=False)).to_be_visible()
    print('PASS stale announcement blocked')
    # Let the last queue polls finish before tearing down their browser contexts.
    for page in (patient, staff, account):
        page.unroute_all(behavior='wait')
    browser.close()
