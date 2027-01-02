"""Offline WebGL regression for the static map build (Playwright Chromium)."""
import sys
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

base = sys.argv[1].rstrip('/')
assert urlsplit(base).hostname in ('localhost', '127.0.0.1')
with sync_playwright() as pw:
    browser = pw.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    p = browser.new_page(viewport={'width': 980, 'height': 820}, reduced_motion='no-preference')
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.on('console', lambda m: errors.append(m.text) if 'Shader Error' in m.text else None)
    p.route('**/*', lambda r: r.continue_() if r.request.url.startswith(base + '/') else r.fulfill(json=[], headers={'Access-Control-Allow-Origin': '*'}))
    p.add_init_script("localStorage.setItem('ql.map.weather.city','off');localStorage.setItem('queueless.clinic.settings.v1',JSON.stringify({quality:'auto',density:0,shadows:true}))")
    p.goto(base + '/clinic-2d?room=p203', wait_until='domcontentloaded')
    host = p.get_by_test_id('clinic3d-canvas-host')
    canvas = host.locator('canvas').first
    exterior = p.locator('[data-exterior]')
    expect(exterior).to_be_enabled(timeout=40000)
    p.locator('button[aria-keyshortcuts="1"]').click()
    label = p.locator('[data-room-info]')
    expect(label).to_contain_text('P203', timeout=15000)
    exterior.click()
    tour = p.locator('[data-exterior-tour]')
    expect(label).to_have_count(0)
    tour.click()
    expect(tour).to_have_attribute('aria-pressed', 'true')
    p.wait_for_function("() => {const c=document.querySelector('[data-look] canvas');return c.width < c.clientWidth * .98}", timeout=15000)
    print('moving DPR', canvas.evaluate('c=>c.width/c.clientWidth'), flush=True)
    p.keyboard.press('Escape')
    expect(tour).to_have_attribute('aria-pressed', 'false')
    tour.click()
    expect(tour).to_have_attribute('aria-pressed', 'true')
    expect(tour).to_have_attribute('aria-pressed', 'false', timeout=60000)
    print('tour completed', flush=True)
    exterior.click()
    expect(label).to_contain_text('P203')
    for preset, dpr in [('high', 1.5), ('low', .8), ('auto', 1)]:
        p.locator('[data-map-settings]').click()
        quality = p.locator('select[name=quality]')
        if not quality.is_visible():
            quality.locator('xpath=ancestor::details/summary').click()
        quality.select_option(preset)
        p.locator('[data-save-settings]').click()
        p.wait_for_function("d=>{const c=document.querySelector('[data-look] canvas');return c && Math.abs(c.width/c.clientWidth-d)<.01}", arg=dpr, timeout=20000)
        canvas.screenshot(timeout=25000)
        print(preset, canvas.evaluate('c=>c.width/c.clientWidth'), host.get_attribute('data-triangles'), errors, flush=True)
        assert not errors, errors
    p.set_viewport_size({'width': 390, 'height': 844})
    p.emulate_media(reduced_motion='reduce')
    p.reload(wait_until='domcontentloaded')
    expect(exterior).to_be_enabled(timeout=40000)
    exterior.click()
    expect(exterior).to_have_attribute('aria-pressed', 'true')
    expect(tour).to_have_count(0)
    exterior.click()
    p.locator('[data-map-settings]').click()
    if not quality.is_visible():
        quality.locator('xpath=ancestor::details/summary').click()
    quality.select_option('ultra')
    p.locator('[data-save-settings]').click()
    p.wait_for_function("()=>{const c=document.querySelector('[data-look] canvas');return c && Math.abs(c.width/c.clientWidth-2)<.01}", timeout=20000)
    canvas.screenshot(timeout=25000)
    print('mobile reduced motion + ultra', canvas.evaluate('c=>c.width/c.clientWidth'), flush=True)
    assert not errors, errors
    browser.close()
