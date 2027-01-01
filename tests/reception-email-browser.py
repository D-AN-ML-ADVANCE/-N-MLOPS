"""Local email-only reception, disposable legacy staff fixture. No real mail.
QA_SITE_PORT=... QA_API_PYTHON=... python tests/reception-email-browser.py
"""
import os
from pathlib import Path
import subprocess
import tempfile
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

SITE = 'http://127.0.0.1:' + str(int(os.environ['QA_SITE_PORT']))
SERVER = '''
import socket, uvicorn, main
s = socket.socket()
s.bind(('127.0.0.1', 0))
print(s.getsockname()[1], flush=True)
uvicorn.Server(uvicorn.Config(main.app, access_log=False, log_level='warning')).run(sockets=[s])
'''


def run(browser, api):
    page = browser.new_page(viewport={'width': 390, 'height': 844}, service_workers='block')
    page.set_default_timeout(12000)
    errors, writes, lost = [], [], []
    page.on('pageerror', lambda err: errors.append(str(err)))

    def intercept(route):
        req = route.request
        path = urlsplit(req.url).path
        if req.url.startswith(SITE + '/') and not path.startswith('/api/'):
            return route.continue_()
        if not req.url.startswith(SITE + '/api/') or path.endswith(('/updates', '/stream')):
            return route.abort()
        if req.method == 'POST' and path == '/api/rooms/visits':
            writes.append(req.post_data_json)
        result = route.fetch(url=api + req.url[len(SITE + '/api'):], max_redirects=0)
        if req.method == 'POST' and path == '/api/rooms/visits' and result.ok and not lost:
            lost.append(result.json()['id'])  # server committed, browser never received it
            return route.abort('failed')
        return route.fulfill(response=result)

    page.route('**/*', intercept)
    page.route_web_socket('**/*', lambda socket: socket.close())
    page.goto(SITE + '/login/staff')
    page.fill('#employee-code', 'DR-101')
    page.fill('#pin', '123456')  # disposable test seed only
    page.locator('#section-login-form button[type=submit]').click()
    page.wait_for_url(SITE + '/doctor')
    page.goto(SITE + '/reception')
    form = page.locator('#reception-intake form')
    name = form.locator('#reception-name')
    submit = form.locator('button[type=submit]')
    expect(name).to_be_visible()
    try:
        form.locator('#reception-service').select_option('cardiology')
        page.locator('select[aria-label]').filter(has=page.locator('option[value=dental]')).first.select_option('dental')
        expect(form.locator('#reception-service')).to_have_value('cardiology', timeout=1500)
        expect(form.locator('input[type=tel]')).to_have_count(0)
        name.fill('   ')
        expect(submit).to_be_disabled()
        name.fill('Fixture A')
        email = form.locator('input[type=email]')
        email.fill('invalid')
        submit.click()
        assert not writes and not email.evaluate('el=>el.validity.valid')
        email.fill('frontdesk@example.org')
        family = form.locator('input[type=checkbox]').first
        family.check()
        name.fill('Đặng Ánh')
        expect(family).not_to_be_checked()
        form.locator('#reception-priority').select_option('follow_up')
        expect(submit).to_be_disabled()
        form.locator('#confirm-intake-priority').check()
        form.locator('#reception-age').fill('35')
        expect(submit).to_be_disabled()
        form.locator('#reception-priority').select_option('regular')
        with page.expect_event('requestfailed', predicate=lambda r: r.method == 'POST' and r.url.endswith('/rooms/visits')):
            submit.evaluate('button=>{button.click();button.click()}')
        expect(submit).to_be_enabled()
        assert len(writes) == 1 and lost
        with page.expect_response(lambda r: r.request.method == 'POST' and r.url.endswith('/rooms/visits')) as response:
            submit.click()
        assert response.value.ok, response.value.status
        ticket = response.value.json()
        assert lost == [ticket['id']] and writes[0] == writes[1] and writes[0]['idempotency_key']
        row = page.locator(f'[data-ticket-id="{ticket["id"]}"]')
        expect(row).to_contain_text('Đặng Ánh')
        search = page.get_by_role('searchbox', name='Find a visit')
        search.fill('dang anh')
        expect(row).to_be_visible()
        search.fill(f'#{ticket["token_number"]}0')
        expect(row).to_have_count(0)
        search.fill(f'#{ticket["token_number"]}')
        expect(row).to_be_visible()
        search.fill(f'ID {ticket["id"]}')
        expect(row).to_be_visible()
        page.get_by_role('button', name='Clear search').press('Enter')
        expect(search).to_have_value('')
        expect(row).to_be_enabled()
        page.context.set_offline(True)
        expect(row).to_be_disabled()
        page.context.set_offline(False)
        expect(row).to_be_enabled()
        expect(email).to_have_value('')
        assert len(writes) == 2 and writes[0]['service'] == 'cardiology'
        assert writes[0]['email'] == 'frontdesk@example.org' and 'phone' not in writes[0]
        assert not errors, errors
        print('PASS service isolation, email-only, consent reset, priority review, double click + lost response replay, search, offline recovery')
    except Exception:
        if os.getenv('QA_SCREENSHOT'):
            page.screenshot(path=os.environ['QA_SCREENSHOT'], full_page=True)
        raise
    finally:
        page.unroute_all(behavior='wait')


with tempfile.TemporaryDirectory() as root:
    server = subprocess.Popen([os.environ['QA_API_PYTHON'], '-c', SERVER],
        cwd=Path(__file__).resolve().parents[1] / 'backend', stdout=subprocess.PIPE, text=True,
        env=dict(APP_ENV='test', PATIENT_EMAIL_ONLY='true', PATIENT_MAILBOX_KEY=os.urandom(32).hex(),
                 DATABASE_URL='sqlite:///' + root + '/db.sqlite', FRONTEND_ORIGINS=SITE))
    try:
        port = int(server.stdout.readline())
        with sync_playwright() as pw:
            browser = pw.chromium.launch()
            run(browser, f'http://127.0.0.1:{port}')
            browser.close()
    finally:
        server.terminate()
        server.wait(timeout=10)
