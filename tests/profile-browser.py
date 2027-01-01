"""Local static email-only export (/api), SQLite TestClient and intercepted mail only.
Run from backend with CI dependencies and Playwright installed.
"""
import io
import json
import os
import sys
from pathlib import Path
from urllib.parse import urlsplit

import pyotp
from PIL import Image
from playwright.sync_api import expect, sync_playwright

origin = sys.argv[1].rstrip('/')
assert urlsplit(origin).hostname == '127.0.0.1'
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'backend' / 'tests'))
import conftest as fixture  # noqa: E402 - forces a new temporary database before main
import staff_mfa  # noqa: E402

mail = {}
app = fixture.main
app.OTP_DEBUG = False
app.resend_mail.enabled = lambda: True
app.resend_mail.send = lambda address, code: not mail.update({address: code})
app.resend_mail.send_reset = app.resend_mail.send
app.resend_mail.staff_alert = lambda *_: True
os.environ.update(PATIENT_EMAIL_ONLY='true', PATIENT_MAILBOX_KEY='test' * 12)
accounts = {'staff': 'DR-101', 'admin': 'ADM-001', 'hospital': 'HOSP-001'}
seeds = {code: {'totp': pyotp.random_base32()} for code in accounts.values()}
os.environ['STAFF_MFA_JSON'] = json.dumps(seeds)
image = io.BytesIO()
Image.new('RGB', (60, 80), 'blue').save(image, format='PNG')


def local(route):
    req = route.request
    cors = {'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true',
            'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS',
            'access-control-allow-headers': 'authorization, content-type',
            'access-control-expose-headers': 'Retry-After'}
    if req.url.startswith('https://queueless-api-tpwt.onrender.com/'):
        path = req.url.removeprefix('https://queueless-api-tpwt.onrender.com')
    elif req.url.startswith(origin + '/api/'):
        path = req.url[len(origin):]
    elif req.url.startswith(origin + '/'):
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


def delivery_retries(browser, role):
    page = browser.new_page(viewport={'width': 390, 'height': 844}, locale='en-US', service_workers='block')
    page.set_default_timeout(8000)
    responses = iter([503, 429, 200, 429, 503, 200])

    def deliver(route):
        if route.request.method == 'OPTIONS':
            return local(route)
        status = next(responses)
        headers = {'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true',
                   'access-control-expose-headers': 'Retry-After', 'Retry-After': '2'}
        result = {'delivery': 'email', 'expires_in_seconds': 300, 'resend_after_seconds': 2}
        route.fulfill(status=status, headers=headers, json=result if status == 200 else {'detail': 'Retry'})

    page.route('**/*', local)
    page.route('**/auth/staff-email/request', deliver)
    page.goto(origin + '/login/' + role)
    page.get_by_text('Forgot PIN?', exact=True).click()
    page.fill('#staff-email', 'fixture@example.org')
    page.fill('#employee-code', 'QA-RETRY')
    form = page.locator('#section-login-form')
    submit = form.locator('button[type=submit]')
    otp = form.locator('#email-otp')
    resend = form.get_by_role('button', name='Resend')

    def wait_for_send():
        expect(form).to_contain_text('Send again in')
        expect(form).not_to_contain_text('current code')
        expect(otp).to_have_count(0)
        expect(submit).to_be_disabled()
        expect(submit).to_be_enabled()

    submit.click()
    expect(form).to_contain_text('Email delivery failed')
    wait_for_send()
    submit.click()
    wait_for_send()
    submit.click()
    otp.fill('123456')
    resend.click()  # A throttled resend leaves the existing code usable.
    expect(resend).to_be_disabled()
    expect(submit).to_be_enabled()
    expect(otp).to_have_value('123456')
    resend.click()  # A failed replacement invalidates the previous generation.
    wait_for_send()
    submit.click()
    expect(otp).to_have_value('')
    assert next(responses, None) is None
    page.close()
    print('PASS', role, 'delivery retries', flush=True)


def editor(page, role):
    name = page.locator('[name=display_name]')
    name.fill('Owner ' + role)
    page.fill('[name=address]', 'Street 1\nCity')
    with page.expect_response('**/profile/me') as saved:
        page.locator('form:has([name=display_name]) button:not([type=button])').click()
    assert saved.value.status == 200
    expect(name).to_be_enabled()
    page.reload()
    expect(name).to_have_value('Owner ' + role)
    page.locator('input[type=file]').set_input_files(dict(name='self.png', mimeType='image/png', buffer=image.getvalue()))
    page.locator('form:has(input[type=file]) button').click()
    expect(page.locator('main img')).to_be_visible()
    page.wait_for_function("document.querySelector('main img')?.naturalWidth > 0")
    expect(page.locator('[name=address]')).to_have_value('Street 1\nCity')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')


with fixture.TestClient(app.app) as client, sync_playwright() as pw:
    browser = pw.chromium.launch()
    for role in ('staff', 'hospital'):
        delivery_retries(browser, role)
    for role, code in accounts.items():
        address = role + '@example.org'
        errors = []
        for mode in ('register', 'login'):
            page = browser.new_page(viewport={'width': 390, 'height': 844}, locale='en-US', service_workers='block')
            page.set_default_timeout(8000)
            page.route('**/*', local)
            page.on('pageerror', lambda exc, errors=errors: errors.append(str(exc)))
            page.goto(origin + '/login/' + role)
            if mode == 'register':
                if role != 'admin':
                    expect(page.locator('#staff-email')).to_have_count(0)
                page.locator('#section-login-form button[aria-pressed]').nth(2).click()
                if role != 'admin':
                    expect(page.locator('#pin')).to_have_count(0)
                    expect(page.locator('a[href="/activate"]').first).to_be_visible()
                    page.locator('[data-link-existing]').click()
            else:
                page.get_by_text('Forgot PIN?', exact=True).click()
            page.fill('#employee-code', code)
            submit = page.locator('#section-login-form button[type=submit]')
            if mode == 'register':
                page.fill('#pin', os.environ[role.upper() + '_PIN'])
            else:
                page.fill('#staff-email', address)
                submit.click()
                page.locator('#email-otp').wait_for()
                page.fill('#email-otp', mail.pop(address))
            submit.click()
            page.locator('#staff-otp').wait_for()
            page.fill('#staff-otp', pyotp.TOTP(seeds[code]['totp']).now())
            with page.expect_response('**/auth/staff-verify') as answer:
                submit.click()
            assert answer.value.status == 200
            if mode == 'register':
                page.wait_for_url('**/profile?as=portal')
                editor(page, role)
                page.fill('main input[type=email]', address)
                page.locator('main form:has(input[type=email]) button').click()
                otp = page.locator('main input[autocomplete=one-time-code]')
                otp.wait_for()
                otp.fill(mail.pop(address))
                page.locator('main form:has(input[autocomplete=one-time-code]) button').click()
                expect(page.locator('main')).to_contain_text(address)
                # Simulate a subsequent sign-in window in this isolated database.
                with fixture.SessionLocal.begin() as db:
                    db.query(staff_mfa.Challenge).delete()
            else:
                page.wait_for_url('**/profile?as=portal#pin-reset')
                expect(page.locator('#pin-reset')).to_be_focused()
                reset = page.locator('section:has(h2:text-is("Reset PIN"))')
                reset.locator('button').first.click()
                reset.locator('[name=code]').wait_for()
                expect(reset.locator('button').first).to_be_disabled()
                reset.locator('[name=code]').fill(mail.pop(address))
                reset.locator('[name=new_pin]').fill('724683')
                reset.locator('[name=confirm]').fill('724683')
                with page.expect_response('**/profile/pin/verify') as changed:
                    reset.locator('form button').click()
                assert changed.value.status == 200
                page.wait_for_url('**/login/' + role)
            assert not errors, errors
            page.close()
            print('PASS', role, mode, flush=True)
    page = browser.new_page(viewport={'width': 390, 'height': 844}, locale='en-US', service_workers='block')
    page.set_default_timeout(9000)
    page.route('**/*', local)
    page.goto(origin + '/verify')
    email = 'patient@example.org'
    page.fill('input[type=email]', email)
    page.click('button[type=submit]')
    page.wait_for_selector('input[name=code]')
    page.fill('input[name=code]', mail.pop(email))
    page.click('button[type=submit]')
    page.wait_for_url('**/register')
    page.locator('a[href="/profile?as=patient"]').first.click()
    editor(page, 'patient')
    page.on('dialog', lambda d: d.accept())
    page.locator('main fieldset > button').last.click()
    expect(page.locator('[name=display_name]')).to_have_value('')
    expect(page.locator('main img')).to_have_count(0)
    print('PASS patient login, update, photo and deletion')
    browser.close()
