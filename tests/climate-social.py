"""Playwright BASE_URL [local API port]. Only weather and public OPDs use fixtures."""
import sys
import time
from playwright.sync_api import expect, sync_playwright

base = sys.argv[1].rstrip('/')
errors = []


def forecast(route):
    now = int(time.time())
    route.fulfill(headers={'Access-Control-Allow-Origin': '*'}, json={
        'current': dict(time=now, temperature_2m=26, weather_code=1, is_day=1),
        'hourly': dict(time=[now + 3600 * i for i in range(1, 4)], temperature_2m=[39, -3, 20],
                       weather_code=[0, 71, 95], is_day=[1, 0, 0])})


def presence(route):
    req = route.request
    if req.method == 'POST':
        assert not {'authorization', 'cookie', 'referer'}.intersection(req.all_headers())
        assert set(req.post_data_json) <= {'secret', 'gesture', 'leave'}
    if len(sys.argv) == 2:
        return route.continue_()
    res = route.fetch(url='http://127.0.0.1:' + sys.argv[2] + '/map/presence', max_redirects=0)
    route.fulfill(response=res, headers={**res.headers, 'Access-Control-Allow-Origin': base})


def new_page(width):
    p = browser.new_page(viewport=dict(width=width, height=920), has_touch=width < 500, is_mobile=width < 500)
    p.on('pageerror', lambda error: errors.append(str(error)))
    p.route('**/opds', lambda r: r.fulfill(json=[], headers={'Access-Control-Allow-Origin': '*'}))
    p.route('**/map/presence', presence)
    p.route('https://api.open-meteo.com/**', forecast)
    p.add_init_script("localStorage.setItem('queueless.region','VN')")
    p.goto(base + '/clinic-2d?room=p102', wait_until='domcontentloaded')
    p.locator('.clinic-stage canvas').wait_for()
    expect(p.locator('[data-others]')).to_have_count(0)
    return p


with sync_playwright() as pw:
    browser = pw.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader',
                                       '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    a = new_page(390)
    for mode, sky, night in [('cooling', 'clear', 'false'), ('heating', 'snow', 'true'), ('fan', 'storm', 'true')]:
        a.locator('[data-hour-slider]').press('ArrowRight')
        expect(a.locator('[data-hvac]')).to_have_attribute('data-hvac', mode)
        expect(a.locator('[data-hvac]')).to_have_attribute('data-shield', 'true')
        expect(a.locator('[data-weather]')).to_have_attribute('data-weather', sky)
        expect(a.locator('[data-weather]')).to_have_attribute('data-night', night)
    a.get_by_role('button', name='Reset to now').click()
    expect(a.locator('[data-hvac]')).to_have_attribute('data-shield', 'false')
    print('Forecast and climate OK')
    a.get_by_role('button', name='Walk', exact=True).click()
    view = a.locator('[data-look]')
    for _ in range(2):
        a.locator('button[data-speed]').click()
    a.locator('[data-walk-auto]').click()
    expect(view).to_have_attribute('data-checkpoint', 'p102', timeout=100000)
    for num in (1, 2):
        a.locator(f'[data-door-seat="{num}"]').click()
        expect(view).to_have_attribute('data-seated', 'true')
        a.locator('[data-sit]').click()
        expect(view).to_have_attribute('data-seated', 'false')
        expect(view).to_have_attribute('data-checkpoint', 'p102')
    assert a.evaluate('document.documentElement.scrollWidth <= innerWidth')
    print('Both seats and checkpoint OK')
    b = new_page(1280)
    for p in (a, b):
        p.locator('[data-presence]').click()
    for p in (a, b):
        expect(p.locator('[data-others]')).to_have_attribute('data-others', '1', timeout=30000)
    a.locator('[data-gesture=wave]').click()
    expect(b.locator('[data-greeting]')).to_have_attribute('data-greeting', '0', timeout=12000)
    a.locator('[data-presence]').click()
    expect(b.locator('[data-others]')).to_have_attribute('data-others', '0', timeout=12000)
    b.locator('[data-presence]').click()
    b.wait_for_timeout(800)
    assert not errors, errors
    print('Two anonymous visitors, wave and disconnect OK')
    browser.close()
