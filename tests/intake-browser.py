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
    if req.url.startswith(base + '/api/'):
        return route.fulfill(response=route.fetch(url=api + url.path + ('?' + url.query if url.query else ''), max_redirects=0))
    if req.url.startswith((base + '/', api + '/')):
        return route.continue_()
    if not url.hostname.endswith('.onrender.com'):
        return route.abort()
    res = route.fetch(url=api + url.path + ('?' + url.query if url.query else ''), max_redirects=0)
    route.fulfill(response=res, headers={**res.headers, 'Access-Control-Allow-Origin': base})


def connect(page):
    # Route.fetch buffers until EOF. Let Chromium stream directly from the
    # disposable API instead, retaining the caller's headers and AbortSignal.
    page.add_init_script('''(() => {
        const send = window.fetch.bind(window);
        window.fetch = (input, init) => {
            const url = new URL(input instanceof Request ? input.url : input, location.href);
            const proxied = url.origin === location.origin && url.pathname.startsWith('/api/');
            if ((proxied || url.hostname === 'queueless-api-tpwt.onrender.com') &&
                (url.pathname.endsWith('/updates') || url.pathname.endsWith('/rooms/stream'))) {
                const local = '%s' + url.pathname + url.search;
                return send(input instanceof Request ? new Request(local, input) : local, init);
            }
            return send(input, init);
        };
    })()''' % api)
    page.route('**/*', intercept)


with sync_playwright() as pw:
    browser = pw.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    patient = browser.new_page(viewport={'width': 785, 'height': 981}, color_scheme='dark')
    connect(patient)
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
    connect(staff)
    staff.set_default_timeout(15000)
    staff.goto(base + '/login/staff')
    staff.fill('#employee-code', 'DR-101')
    staff.fill('#pin', '123456')
    staff.click('button[type=submit]')
    staff.wait_for_url('**/doctor')
    staff.get_by_role('button', name='General Medicine', exact=False).first.click()
    control = staff.locator('fieldset').filter(has_text='I verified this priority').first
    control.locator('select').select_option('follow_up')
    expect(control.locator('button')).to_be_disabled()
    control.locator('input').check()
    with staff.expect_response(lambda r: r.request.method == 'PATCH' and r.url.endswith('/priority')) as change:
        control.locator('button').click()
    assert change.value.status == 200 and change.value.json()['priority'] == 'follow_up'
    expect(control.locator('select')).to_have_value('follow_up')
    print('PASS staff verification and priority change')
    # The no-show must return to the same hospital-day ticket, not a new visit.
    staff.get_by_role('button', name='Call Next Patient').click()
    staff.get_by_role('button', name='Skip Patient').click()
    for action, button, status in [('skip', 'Confirm', 'skipped'), ('requeue', 'Requeue', 'waiting')]:
        if action == 'requeue':
            staff.get_by_role('button', name='Resolved Today').click()
        endpoint = f"/patients/{visit['id']}/{action}"
        with staff.expect_response(lambda r: r.request.method == 'PUT' and r.url.endswith(endpoint)) as changed:
            staff.get_by_role('button', name=button, exact=True).click()
        assert changed.value.ok, changed.value.status
        row = changed.value.json()
        assert row['id'] == visit['id'] and row['status'] == status
        assert row['token_number'] == visit['token_number']
    print('PASS no-show and requeue preserve visit ID and same-day token')
    staff.goto(base + '/reception')
    staff.locator('#reception-priority').select_option('elderly')
    expect(staff.locator('button[type=submit]')).to_be_disabled()
    staff.locator('#confirm-intake-priority').check()
    staff.fill('#reception-name','Next')
    expect(staff.locator('#confirm-intake-priority')).not_to_be_checked()
    print('PASS reception reset confirmation on edit')
    # Two people, one authenticated phone. Prevent unconsented submission.
    patient.reload()
    expect(patient.locator('a[aria-current=page]')).to_contain_text('Demo')
    patient.get_by_role('link', name='Đăng ký cho người thân', exact=True).click()
    patient.fill('#name', 'Child Demo')
    patient.fill('#age', '7')
    expect(submit).to_be_disabled()
    patient.locator('#register-form input[type=checkbox]').check()
    with patient.expect_response(lambda r: r.url.endswith('/patients') and r.request.method == 'POST') as additional:
        submit.click()
    assert additional.value.status == 201
    child = additional.value.json()
    assert child['id'] != visit['id'] and child['token_number'] != visit['token_number']
    patient.wait_for_url('**/queue/' + str(child['id']))
    patient.goto(base + '/register')
    expect(patient.locator('a[href^="/queue/"]')).to_have_count(2)
    patient.locator(f'a[href="/queue/{child["id"]}"]').click()
    expect(patient.get_by_role('heading', level=1, name='Child Demo')).to_be_visible(timeout=12000)
    patient.get_by_role('button', name='Hiện mã QR lượt khám').click()
    image = patient.locator('svg[width="240"]').screenshot()
    if shots:
        patient.screenshot(path=Path(shots)/'family-qr.png')
    with staff.expect_response(lambda r: r.url.endswith('/qr/verify') and r.request.method == 'POST') as verification:
        staff.locator('input[type=file]').set_input_files({'name':'ticket.png','mimeType':'image/png','buffer':image})
    assert verification.value.json()['visit_id'] == child['id'] and verification.value.json()['valid']
    expect(staff.get_by_text('Child Demo',exact=True).first).to_be_visible()
    print('PASS two family tickets, owner selector, SVG -> PNG -> reception QR verification')
    # Synthetic camera input: stream a real rendered ticket, exercise the
    # same browser video decoder as a webcam without a physical device.
    staff.evaluate("""async src => {
        const img = new Image(); img.src = src; await img.decode();
        const c = document.createElement('canvas'); c.width = c.height = 480;
        navigator.mediaDevices.getUserMedia = async () => {
            const stream = c.captureStream(6);
            window.testTrack = stream.getVideoTracks()[0];
            c.getContext('2d').drawImage(img, 0, 0, 480, 480);
            return stream;
        };
    }""", 'data:image/png;base64,' + base64.b64encode(image).decode())
    with staff.expect_response(lambda r: r.url.endswith('/qr/verify') and r.request.method == 'POST') as scan:
        staff.get_by_role('button', name='Scan visit QR').click()
    assert scan.value.json()['visit_id'] == child['id']
    staff.wait_for_function("window.testTrack.readyState === 'ended'")
    print('PASS camera stream decode and stream release (synthetic input)')
    patient.get_by_role('link', name='Demo · 22').click()
    expect(patient.locator('h1')).to_contain_text('Demo')
    expect(patient.locator('svg[width="240"]')).to_have_count(0)
    staff.goto(base + '/doctor')
    staff.get_by_role('button', name='General Medicine', exact=False).first.click()

    def transfer(code, extra=()):
        staff.get_by_role('button', name='Call Next Patient').click()
        staff.get_by_role('button', name='Start Consultation').click()
        staff.get_by_label('Send patient to').select_option(code)
        for stop in extra:
            staff.locator('[data-next-room]').select_option(stop)
        with staff.expect_response(lambda r: r.url.endswith('/send') and r.request.method == 'POST') as sent_to:
            staff.get_by_role('button', name='Confirm transfer').click()
        assert sent_to.value.status == 200 and sent_to.value.json()['id'] == visit['id']

    transfer('p202', ['p304','p205'])
    patient.reload()
    expect(patient.locator('a[href*="room=p202"]').first).to_be_visible()
    expect(patient.locator('a[aria-current=page]')).to_contain_text('Demo')
    if shots:
        patient.screenshot(path=Path(shots)/'family-lab.png')
    patient.locator('a[href^="/journey?"]').first.click()
    expect(patient.locator('a[href*="room=p202"]').first).to_be_visible()
    expect(patient.locator('[data-care-later]')).to_contain_text('P304')
    expect(patient.locator('[data-care-later]')).to_contain_text('P205')
    patient.goto(base + f"/clinic-2d?visit={visit['id']}")
    expect(patient.locator('[data-auto-patient]')).to_contain_text('P202', timeout=20000)
    guide = patient.get_by_text('Thủ tục cho lượt này', exact=True)
    guide.click()
    coverage = patient.get_by_label('Hình thức khám', exact=True)
    kind = patient.get_by_label('Loại lượt khám', exact=True)
    coverage.select_option('bhyt')
    kind.select_option('return')
    card = guide.locator('..')
    for phrase in ['danh sách thuốc đang dùng', 'phiếu hẹn', 'cùng chi trả', 'điểm lấy mẫu']:
        expect(card).to_contain_text(phrase)
    expect(patient.locator('[data-care-later] a')).to_have_count(0)
    patient.get_by_label('Chọn lượt khám', exact=True).select_option(str(child['id']))
    expect(card).to_contain_text('giấy tờ của trẻ')
    guide.click()
    expect(coverage).to_have_value('')
    expect(kind).to_have_value('')
    expect(patient.locator('[data-care-later]')).to_have_count(0)
    staff.get_by_text('Pending tests', exact=True).click()
    for stop in ['p304','p205']:
        staff.locator('details[name=return-review] summary').click()
        staff.locator('details[name=return-review] input[type=checkbox]').check()
        with staff.expect_response(lambda r: r.url.endswith('/return') and r.request.method=='POST') as advanced:
            staff.locator('details[name=return-review] button').click()
        assert advanced.value.json()['care_target']==stop
        patient.goto(base + '/queue/' + str(visit['id']))
        expect(patient.locator(f'a[href*="room={stop}"]').first).to_be_visible()
        if stop=='p304':
            expect(patient.locator('[data-care-later]')).to_contain_text('P205')
            expect(patient.locator('a[href*="room=p205"]')).to_have_count(0)
        print('Confirmed only next room',stop)
    staff.get_by_text('Review return', exact=True).click()
    staff.get_by_label('I verified the patient’s identity',exact=False).check()
    with staff.expect_response(lambda r: r.url.endswith('/return') and r.request.method == 'POST') as returned:
        staff.get_by_role('button', name='Return to General Medicine').click()
    assert returned.value.status == 200 and returned.value.json()['token_number'] == visit['token_number']
    patient.goto(base + '/queue/' + str(visit['id']))
    expect(patient.get_by_text('Quay lại khoa · Nội tổng hợp')).to_be_visible()
    transfer('cardiology')
    patient.reload()
    expect(patient.get_by_text('Đã chuyển đến · Tim mạch')).to_be_visible()
    assert patient.evaluate('document.documentElement.scrollWidth <= innerWidth')
    print('PASS staff consultation -> lab -> map link and journey -> return original number -> specialty referral')
    patient.locator(f'a[href="/queue/{child["id"]}"]').click()
    patient.get_by_role('button', name='Hủy số thứ tự', exact=True).click()
    expect(patient.get_by_role('group').filter(has_text='Hủy số thứ tự này?')).to_contain_text('Child Demo')
    patient.get_by_role('button', name='Có, hủy số').click()
    expect(patient.get_by_text('Đã hủy số thứ tự', exact=True).first).to_be_visible()
    patient.goto(base + '/register')
    patient.wait_for_url('**/queue/' + str(visit['id']))
    expect(patient.get_by_text('Đã chuyển đến · Tim mạch')).to_be_visible()
    staff.goto(base + '/reception')
    with staff.expect_response(lambda r: r.url.endswith('/qr/verify') and r.request.method == 'POST') as revoked:
        staff.locator('input[type=file]').set_input_files({'name':'old.png','mimeType':'image/png','buffer':image})
    assert revoked.value.json()['valid'] is False
    print('PASS child cancellation invalidates QR and preserves adult ticket')
    # Let the last queue polls finish before tearing down their browser contexts.
    for page in (patient, staff):
        page.unroute_all(behavior='wait')
    browser.close()
