"""Run on the local static email-only build. All API calls intercepted."""
import json
import os
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

SITE = 'http://127.0.0.1:' + str(int(os.getenv('QA_SITE_PORT', '8794')))


def check(browser, role, width, capabilities, links):
    page = browser.new_page(viewport={'width': width, 'height': 860}, service_workers='block')
    page.set_default_timeout(6000)
    errors, writes = [], []
    page.on('pageerror', lambda error: errors.append(str(error)))
    patient = role == 'patient'
    kind = 'patient' if patient else 'portal'
    session = dict(phone='em_' + 'a'*64) if patient else dict(role=role, name='Fixture')
    session['token'] = 'local-only'
    page.add_init_script(f'localStorage.setItem("queueless.{kind}",{json.dumps(json.dumps(session))})')

    def route(r):
        req = r.request
        path = urlsplit(req.url).path
        if req.method in ('GET', 'HEAD') and req.url.startswith(SITE + '/') and not path.startswith('/api/'):
            return r.continue_()
        headers = {'access-control-allow-origin': SITE, 'access-control-allow-headers': 'authorization,content-type'}
        if req.method == 'OPTIONS':
            return r.fulfill(status=204, headers=headers)
        if req.method != 'GET':
            writes.append((req.method, path))
            return r.abort()
        fixtures = {
            '/operations/me': dict(enabled=True, capabilities=capabilities, user_id=1, role=role),
            '/rooms/snapshot': dict(rooms=[]),
            '/profile/me': dict(version=1, role=role, display_name='Original', birth_date=None, address='Home'),
        }
        return r.fulfill(json=fixtures.get(path.removeprefix('/api'), []), headers=headers)

    page.route('**/*', route)
    if not patient:
        page.goto(SITE + '/reception/twin')
        nav = page.locator('nav').filter(has=page.locator('[aria-current=page]'))
        expect(nav).to_have_count(1)
        assert set(nav.locator('a').evaluate_all('xs=>xs.map(x=>x.pathname)')) == links
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.goto(SITE + '/profile?as=' + kind)
    name = page.locator('[name=display_name]')
    address = page.locator('[name=address]')
    undo = page.get_by_role('button', name='Undo', exact=True)
    redo = page.get_by_role('button', name='Redo', exact=True)
    expect(undo).to_be_disabled()
    name.fill('Draft')
    address.fill('Changed')
    undo.press('Enter')
    expect(address).to_have_value('Home')
    undo.click()
    expect(name).to_have_value('Original')
    redo.click()
    expect(name).to_have_value('Draft')
    address.fill('Other')
    expect(redo).to_be_disabled()
    page.reload()
    expect(undo).to_be_disabled()
    expect(name).to_have_value('Original')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    assert not writes and not errors, (writes, errors)
    page.close()
    print('PASS', role, width, capabilities, flush=True)


with sync_playwright() as pw:
    browser = pw.chromium.launch()
    check(browser, 'admin', 1280, [], {'/admin', '/admin/rooms'})
    check(browser, 'hospital', 390, [], {'/hospital'})
    check(browser, 'staff', 320, ['intake'], {'/doctor', '/reception'})
    check(browser, 'staff', 390, ['doctor'], {'/doctor', '/reception', '/doctor/room'})
    check(browser, 'patient', 320, [], set())
    browser.close()
