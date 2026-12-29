"""Run with Playwright Python, a local static export and a disposable FastAPI database."""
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
    patient = browser.new_page(viewport={'width': 785, 'height': 981}, color_scheme='dark')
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
    control = staff.locator('fieldset').filter(has_text='I verified this priority').first
    control.locator('select').select_option('follow_up')
    expect(control.locator('button')).to_be_disabled()
    control.locator('input').check()
    with staff.expect_response(lambda r: r.request.method == 'PATCH' and r.url.endswith('/priority')) as change:
        control.locator('button').click()
    assert change.value.status == 200 and change.value.json()['priority'] == 'follow_up'
    expect(control.locator('select')).to_have_value('follow_up')
    print('PASS staff verification and priority change')
    staff.goto(base + '/reception')
    staff.locator('#reception-priority').select_option('elderly')
    expect(staff.locator('button[type=submit]')).to_be_disabled()
    staff.locator('#confirm-intake-priority').check()
    staff.fill('#reception-name','Next')
    expect(staff.locator('#confirm-intake-priority')).not_to_be_checked()
    print('PASS reception reset confirmation on edit')
    browser.close()
