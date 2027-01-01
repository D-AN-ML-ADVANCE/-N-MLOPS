"""Run with Playwright Python, QA_API_PYTHON=<backend venv python>, QA_SITE_PORT=8820.
Requires a local static export. Providers are replaced only inside a disposable API copy.
"""
import os
import shutil
import socket
import subprocess
import tempfile
import time
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import urlopen
from playwright.sync_api import expect, sync_playwright

SITE = 'http://127.0.0.1:' + str(int(os.getenv('QA_SITE_PORT', '8820')))
SERVER = '''
import main, uvicorn, sys
from pathlib import Path

def capture(channel, code):
    with Path('outbox').open('a') as f:
        f.write(channel + ' ' + code + chr(10))
    return True

if main.email_only():
    main.OTP_RESEND_SECONDS = 1  # accelerated clock for independent browser sessions
main.sms_provider = lambda: 'fixture'
main.sms_prefixes = lambda: ['+84']
main.firebase_web = lambda: dict(prefixes=['+84'],apiKey='fixture',projectId='fixture',appId='fixture')
main.send_sms = lambda phone, code: capture('sms', code)
main.resend_mail.enabled = lambda: True
main.resend_mail.send = lambda email, code: email in ('patient@example.org','other@example.org') and capture('mail', code)
uvicorn.run(main.app,host='127.0.0.1',port=int(sys.argv[1]),access_log=False,log_level='warning')
'''


def run(browser, api, outbox):
    submitted = []
    def local(route):
        request = route.request
        url = urlsplit(request.url)
        if request.url.startswith(SITE + '/') and not url.path.startswith('/api/'):
            return route.continue_()
        if url.hostname not in ('127.0.0.1', 'queueless-api-tpwt.onrender.com'):
            return route.abort()
        if 'text/event-stream' in request.headers.get('accept', ''):
            return route.abort()  # don't buffer a long-lived stream with route.fetch
        # Compare the same backend paths for direct and same-origin proxy builds.
        path = url.path.removeprefix('/api') if url.path.startswith('/api/') else url.path
        if request.method == 'POST':
            submitted.append((path, request.post_data_json))
        response = route.fetch(url=api + path + ('?' + url.query if url.query else ''), max_redirects=0)
        route.fulfill(response=response, headers={**response.headers, 'access-control-allow-origin': SITE})

    def fresh():
        page = browser.new_page(viewport={'width':390,'height':844}, locale='en-US', service_workers='block')
        page.set_default_timeout(10000)
        page.route('**/*', local)
        page.goto(SITE + '/verify')
        page.locator('#phone-country').select_option('VN')
        page.fill('#phone', '0912345678')
        expect(page.locator('input[value=email]')).to_be_checked()
        expect(page.locator('input[value=firebase]')).to_be_visible()
        return page

    def code():
        return outbox.read_text().splitlines()[-1].split()[1]

    if os.getenv('QA_EMAIL_ONLY') == '1':
        page = browser.new_page(viewport={'width':390,'height':844}, locale='en-US', service_workers='block')
        page.route('**/*', local)
        page.goto(SITE + '/register')
        page.wait_for_url('**/verify')
        page.fill('input[type=email]', 'patient@example.org')
        expect(page.locator('input[type=tel],#phone-country')).to_have_count(0)
        page.click('button[type=submit]')
        page.wait_for_selector('input[name=code]')
        page.fill('input[name=code]', code())
        page.click('button[type=submit]')
        page.wait_for_url('**/register')
        page.reload()
        expect(page.locator('form').first).to_be_visible()
        assert 'em_' not in page.locator('body').inner_text()
        page.fill('#name', 'Email Fixture')
        page.fill('#age', '34')
        page.locator('input[value=unsure]').check()
        page.locator('#register-form button[type=submit]').click()
        page.wait_for_url('**/queue/*')
        ticket = page.url
        assert urlsplit(ticket).path.split('/')[-1].isdigit(), ticket
        expect(page.locator('body')).to_contain_text('Email Fixture')
        assert 'em_' not in page.locator('body').inner_text()
        assert any(path == '/patients' for path, data in submitted)
        page.unroute_all(behavior='wait')
        page.context.close()

        for address in ['other@example.org', 'patient@example.org']:
            page = browser.new_page(viewport={'width':1280,'height':840}, locale='en-US', service_workers='block')
            page.route('**/*', local)
            page.goto(SITE + '/check-token')
            page.wait_for_url('**/verify?next=/check-token')
            page.fill('input[type=email]', address)
            page.click('button[type=submit]')
            page.wait_for_selector('input[name=code]')
            page.fill('input[name=code]',code())
            page.click('button[type=submit]')
            if address.startswith('other'):
                page.wait_for_url('**/register?visits=1')
                expect(page.locator('a[href="/register"]').first).to_be_visible()
                expect(page.locator('body')).not_to_contain_text('Email Fixture')
            else:
                page.wait_for_url(ticket)
                expect(page.locator('body')).to_contain_text('Email Fixture')
                page.reload()
                expect(page.locator('body')).to_contain_text('Email Fixture')
            assert 'em_' not in page.locator('body').inner_text()
            page.unroute_all(behavior='wait')
            page.context.close()
        assert all('phone' not in data for path,data in submitted if path in ('/patients','/auth/email/login/request','/auth/email/login/verify'))
        assert [line.split()[0] for line in outbox.read_text().splitlines()] == ['mail'] * 3
        print('PASS first email, registration, other mailbox isolated, ticket recovered after fresh OTP + reload')
        return

    page = fresh()
    page.locator('input[value=sms]').check()
    page.click('button[type=submit]')
    page.wait_for_selector('#otp')
    page.fill('#otp', code())
    page.click('button[type=submit]')
    page.wait_for_url('**/register')
    box = page.locator('details').filter(has_text='Link login email')
    box.locator('summary').click()
    box.locator('input').fill('patient@example.org')
    box.locator('button:not([type=button])').click()
    box.locator('input[autocomplete=one-time-code]').wait_for()
    box.locator('input').fill(code())
    box.locator('button:not([type=button])').click()
    expect(box.locator('[role=status]')).to_be_visible()
    page.context.close()
    print('PASS manual SMS backup and email enrollment')
    page = fresh()
    page.fill('input[type=email]', 'patient@example.org')
    page.click('button[type=submit]')
    page.wait_for_selector('#otp')
    page.fill('#otp', code())
    page.click('button[type=submit]')
    page.wait_for_url('**/register')
    assert [line.split()[0] for line in outbox.read_text().splitlines()] == ['sms','mail','mail']
    print('PASS fresh session via email, no automatic SMS')


with tempfile.TemporaryDirectory() as tmp:
    root = Path(tmp)
    source = Path(__file__).resolve().parents[1] / 'backend'
    for file in source.glob('*.py'):
        shutil.copy(file, root)
    for directory in ('models', 'schemas', 'demo_data', 'domain'):
        if (source / directory).is_dir():
            shutil.copytree(source / directory, root / directory)
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        port = sock.getsockname()[1]
    api = 'http://127.0.0.1:' + str(port)
    server = subprocess.Popen([os.environ['QA_API_PYTHON'], '-c', SERVER, str(port)], cwd=root,
        env=dict(APP_ENV='test', OTP_DEBUG='false', PATIENT_EMAIL_ONLY='true' if os.getenv('QA_EMAIL_ONLY') == '1' else 'false',
                 PATIENT_MAILBOX_KEY=os.urandom(32).hex(), FRONTEND_ORIGINS=SITE, DATABASE_URL='sqlite:///' + str(root / 'fixture.db')))
    try:
        for _ in range(100):
            try:
                with urlopen(api + '/auth/otp-options', timeout=1):
                    break
            except OSError:
                if server.poll() is not None:
                    raise RuntimeError('API exited')
                time.sleep(0.1)
        with sync_playwright() as pw:
            run(pw.chromium.launch(), api, root / 'outbox')
    finally:
        server.terminate()
        server.wait(timeout=10)
