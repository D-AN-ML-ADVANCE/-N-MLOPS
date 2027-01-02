"""Run with a Pages base URL. Desktop WebGL checkpoint round trip, no API writes."""
import sys
from playwright.sync_api import expect, sync_playwright

base = sys.argv[1].rstrip('/')
with sync_playwright() as pw:
    browser = pw.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader',
                                       '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    page = browser.new_page(viewport=dict(width=1280, height=920))
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.route('**/opds', lambda route: route.fulfill(json=[], headers={'Access-Control-Allow-Origin': '*'}))
    page.goto(base + '/clinic-2d?room=p102', wait_until='domcontentloaded')
    page.locator('.clinic-stage canvas').wait_for()
    page.get_by_role('button', name='Walk', exact=True).click()
    view = page.locator('[data-look]')
    auto = page.locator('[data-walk-auto]')
    expect(auto).to_be_visible(timeout=15000)
    expect(view).to_have_attribute('data-checkpoint', '')
    speed = page.locator('button[data-speed]')
    speed.click()
    speed.click()
    expect(speed).to_have_attribute('data-speed', '5')
    auto.click()
    expect(view).to_have_attribute('data-guide', 'arrived', timeout=100000)
    expect(view).to_have_attribute('data-checkpoint', 'p102')

    marker = page.locator('.clinic-minimap g')
    original = marker.evaluate('''g => {
        const {e, f} = g.transform.baseVal.getItem(0).matrix;
        return [e, f];
    }''')

    def wait_for_position(near):
        page.wait_for_function('''([x, y, near]) => {
            const g = document.querySelector('.clinic-minimap g');
            const {e, f} = g.transform.baseVal.getItem(0).matrix;
            return (Math.hypot(e - x, f - y) <= 1) === near;
        }''', arg=[*original, near], timeout=10000)

    view.focus()
    page.keyboard.down('s')
    try:
        expect(view).to_have_attribute('data-checkpoint', '', timeout=15000)
        wait_for_position(False)
    finally:
        page.keyboard.up('s')
    page.locator('[data-return-checkpoint]').click()
    expect(view).to_have_attribute('data-checkpoint', 'p102')
    expect(view).to_have_attribute('data-guide', 'arrived')
    wait_for_position(True)
    overview = page.locator('button[aria-keyshortcuts="1"]')
    overview.click()
    expect(overview).to_have_attribute('aria-pressed', 'true')
    expect(view).to_have_attribute('data-checkpoint', '')
    expect(page.locator('[data-return-checkpoint]')).to_be_hidden()
    # Preview is not arrival; an actual forward step into the door pad is.
    page.get_by_role('button',name='Go to door',exact=True).click()
    expect(view).to_have_attribute('data-checkpoint','')
    expect(auto).to_be_visible()
    view.focus()
    page.keyboard.down('w')
    try:
        expect(view).to_have_attribute('data-checkpoint','p102',timeout=12000)
    finally:
        page.keyboard.up('w')
    assert not errors, errors
    browser.close()
    print('P102 checkpoint arrival, departure, return and overview reset passed')
