"""Playwright: python tests/hospital-management.py FRONTEND_PORT DISPOSABLE_API_PORT"""
import sys
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright

origin = f'http://127.0.0.1:{int(sys.argv[1])}'
api = f'http://127.0.0.1:{int(sys.argv[2])}'


def proxy(route):
    url = urlsplit(route.request.url)
    if route.request.url.startswith(origin + '/') and not url.path.startswith('/api/'):
        return route.continue_()
    if url.hostname not in ('127.0.0.1', 'queueless-api-tpwt.onrender.com'):
        return route.abort()
    path = url.path.removeprefix('/api')
    res = route.fetch(url=api + path + ('?' + url.query if url.query else ''), max_redirects=0)
    route.fulfill(response=res, headers={**res.headers, 'Access-Control-Allow-Origin': origin})


with sync_playwright() as pw:
    browser = pw.chromium.launch()
    page = browser.new_page(viewport=dict(width=390, height=844), service_workers='block')
    page.route('**/*', proxy)
    page.set_default_timeout(15000)
    page.goto(origin + '/login/hospital')
    page.fill('#employee-code', 'HOSP-001')
    page.fill('#pin', '123456')  # disposable development seed only
    page.locator('#section-login-form button[type=submit]').click()
    page.wait_for_url(origin + '/hospital')
    page.get_by_role('button', name='Add department').click()
    save = page.locator('div').filter(has=page.locator('> input[name=dept_code]')).get_by_role('button', name='Save')
    expect(save).to_be_disabled()
    page.fill('input[name=dept_code]', 'qaclinic')
    page.fill('input[name=dept_name]', 'QA Clinic')
    save.click()
    card = page.locator('div').filter(has=page.locator('> div > div > h2', has_text='QA Clinic'))
    timing = card.locator('input[name^=dept_timing_]')
    expect(timing).to_be_disabled(timeout=15000)
    card.get_by_role('button', name='Add doctor').click()
    card.locator('input[name=doctor_name]').fill('QA Doctor')
    card.locator('input[name=doctor_room]').fill('QA-12')
    card.get_by_role('button', name='Save', exact=True).filter(visible=True).last.click()
    expect(timing).to_be_enabled(timeout=15000)
    timing.fill('9 AM - 5 PM')
    with page.expect_response(lambda r: r.request.method == 'PUT' and r.url.endswith('/schedule')) as update:
        card.get_by_role('button', name='Save', exact=True).click()
    assert update.value.ok, update.value.status
    page.reload()
    expect(timing).to_have_value('9 AM - 5 PM', timeout=15000)
    expect(card).to_contain_text('QA Doctor')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    print('PASS hospital login, add department, doctor prerequisite, schedule persists on reload, mobile width')
    browser.close()
