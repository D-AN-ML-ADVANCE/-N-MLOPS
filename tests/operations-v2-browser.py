"""Chromium V2: use ONLY a fresh local fixture with QL_MAP_ROOMS=true and test seeds on port 8797."""
import os
from datetime import datetime, timedelta, timezone
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

SITE = 'http://127.0.0.1:' + str(int(os.getenv('QA_SITE_PORT', '8794')))
API = 'http://127.0.0.1:' + str(int(os.getenv('QA_V2_PORT', '8797')))
PIN = '123456'  # conftest seed only
errors = []


def local(route):
    r = route.request
    u = urlsplit(r.url)
    if r.url.startswith(SITE + '/') and not u.path.startswith('/api/'):
        return route.continue_()
    if u.hostname not in ('127.0.0.1', 'queueless-api-tpwt.onrender.com') or u.path.endswith('/stream'):
        return route.abort()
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


def assign(uid, doctor=False):
    s = m.locator('section').filter(has=m.get_by_role('heading', name='Staff assignments', exact=True)).last
    s.locator('select').first.select_option(str(uid))
    form = s.locator('form')
    form.locator('select').first.select_option('2')
    if doctor:
        form.locator('select').last.select_option(index=1)
    form.locator('[value=shift]').check()
    write(m, form.get_by_role('button', name='Save', exact=True), '/operations/staff/' + str(uid))
    m.reload()
    expect(m.get_by_text('Staff assignments', exact=True)).to_be_visible()


def times(form, start):
    for name, delta in [('open_at', start), ('close_at', start+60)]:
        form.locator('[name='+name+']').fill((datetime.now(timezone(timedelta(hours=7)))+timedelta(minutes=delta)).strftime('%Y-%m-%dT%H:%M'))


with sync_playwright() as pw:
    browser = pw.chromium.launch()
    api = pw.request.new_context(base_url=API)
    auth = api.post('/auth/staff-login', data=dict(employee_code='ADM-001', pin=PIN)).json()
    header = {'Authorization': 'Bearer ' + auth['access_token']}
    assert api.get('/operations/me', headers=header).json()['enabled']
    new = api.post('/auth/accounts', headers=header, data=dict(admin_pin=PIN, name='QA Successor', role='staff')).json()
    m = login('hospital', 'HOSP-001')
    assign(3, True)
    assign(4)
    expect(m.locator('input[name=code]')).to_have_count(0)
    rid = m.locator('#shift-room option').filter(has_text='P101').get_attribute('value')
    form = m.locator('form:has(select[name=room_id])')
    form.locator('[name=room_id]').select_option(str(rid))
    form.locator('[name=assigned_user_id]').select_option('3')
    times(form, -2)
    sid = write(m, form.locator('button[type=submit]'), '/rooms/shifts')['id']
    form.locator('[name=assigned_user_id]').select_option('3')
    expect(form.locator('[data-shift-conflict]')).to_contain_text(f'#{sid}')
    expect(form.locator('button[type=submit]')).to_be_disabled()
    form.locator('[data-shift-conflict] button').click()
    expect(m.locator(f'#duty-{sid}')).to_be_focused()
    print('PASS duplicate shift blocked and linked to correct handover')
    p = login('staff','DR-101',width=390)
    card = p.locator('article').filter(has_text='P101')
    signal = card.get_by_text('Send signal',exact=True)
    expect(signal).to_be_disabled()
    check = f'/rooms/shifts/{sid}/check-in'
    write(p, card.get_by_text('Check in', exact=True), check)
    write(p, signal, f'/rooms/{rid}/signal')
    button = p.locator('button').filter(has_text=' · #').first
    stale = login('staff', 'DR-101')
    stale_button = stale.locator('button').filter(has_text=' · #').first
    expect(stale_button).to_be_visible()
    previous = stale_button.inner_text()
    with p.expect_response(lambda r: r.request.method=='PUT' and r.url.endswith('/availability')) as response:
        button.click()
    assert response.value.ok and response.value.json()['availability_version'] == 1
    expect(button).not_to_have_text(previous)
    # A stale identical target is an idempotent success. Restore the initial state
    # so the stale tab actually attempts a conflicting write against version 2.
    with p.expect_response(lambda r: r.request.method == 'PUT' and r.url.endswith('/availability')) as restored:
        button.click()
    assert restored.value.ok and restored.value.json()['availability_version'] == 2
    expect(button).to_have_text(previous)
    with stale.expect_response(lambda r: r.request.method == 'PUT' and r.url.endswith('/availability')) as conflict:
        stale_button.click()
    assert conflict.value.status == 409
    expect(stale_button).to_have_text(button.inner_text())
    print('PASS doctor availability + stale version 409 + refreshed state',flush=True)
    b = login('staff', new['employee_code'], new['pin'])
    expect(b.get_by_text('No shifts', exact=True)).to_be_visible()
    expect(b.locator('button').filter(has_text=' · #')).to_have_count(0)
    row = m.locator('article').filter(has_text='P101')
    row.locator('[name=successor]').select_option('4')
    write(m,row.get_by_text('Hand over and pause intake'), '/handover')
    expect(row).to_contain_text('New intake paused')
    expect(b.locator(f'#duty-{sid}')).to_contain_text('Handover pending',timeout=17000)
    hand = write(b,b.get_by_text('Check in',exact=True),check)
    assert hand['accepts_new'] is True
    assert hand['checked_in_by']==hand['assigned_user_id']==4
    with p.expect_response(lambda r: r.request.method == 'POST' and r.url.endswith('/signal')) as denied:
        signal.click()
    assert denied.value.status == 403
    print('PASS stale shift rejected 403',flush=True)
    p.reload()
    expect(p.get_by_text('No shifts',exact=True)).to_be_visible()
    a = login('admin','ADM-001')
    a.goto(SITE+'/admin/rooms')
    a.get_by_text('Exception: create one emergency shift', exact=True).click()
    f = a.locator('form:has([name=admin_pin])')
    f.locator('select').first.select_option(str(rid))
    expect(a.locator('input[name=code]')).to_have_count(0)
    f.locator('[name=assigned_user_id]').select_option('3')
    times(f,90)
    f.locator('[name=reason]').fill('Emergency relief E73')
    f.locator('[name=admin_pin]').fill(PIN)
    write(a,f.locator('button'),'/operations/exception')
    expect(a.get_by_text('Emergency relief E73',exact=False)).to_be_visible()
    audit = a.locator('section').filter(has=a.locator('h3', has_text='Operations audit')).last
    for term, expected in [('QA-no-match-9988', 'No records'), ('relief e73', 'Emergency relief E73')]:
        audit.locator('[name=search]').fill(term)
        audit.get_by_role('button', name='Filter', exact=True).click()
        expect(audit.get_by_text(expected)).to_be_visible()
    print('PASS audit filters: empty and case-insensitive match', flush=True)
    m.reload()
    expect(m.get_by_text('Emergency relief E73',exact=False)).to_be_visible()
    assert not errors, errors
    print('PASS manager notice and admin audit; no page errors')
    for context in browser.contexts:
        for page in context.pages:
            page.unroute_all(behavior='wait')
    browser.close()
