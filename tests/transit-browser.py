"""Run with BASE_URL [width]. 3D vertical navigation, no patient account."""
import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

base = sys.argv[1].rstrip('/')
width = int(sys.argv[2]) if len(sys.argv) > 2 else 390
with sync_playwright() as pw:
    browser = pw.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader',
                                       '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    p = browser.new_page(viewport=dict(width=width, height=940), has_touch=width < 500, is_mobile=width < 500)
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.route('**/opds', lambda r: r.fulfill(json=[], headers={'Access-Control-Allow-Origin': '*'}))
    if '--clone' in sys.argv:
        p.goto(base + '/clinic-2d?room=b01', wait_until='domcontentloaded')
        view = p.locator('[data-look]')
        target = p.locator('[data-clone-target="B01"]')
        expect(target).to_be_visible(timeout=30000)
        for _ in range(2):
            p.locator('button[data-speed]').click()
        target.click()
        expect(view).to_have_attribute('data-floor', '2', timeout=100000)
        entries = p.locator('#wing-directory option').all_text_contents()
        for code in ['B01', 'B02', 'B03']:
            assert any(code in item and 'General Internal Medicine' in item for item in entries), entries
        target.click()
        expect(view).to_have_attribute('data-at', 'B01', timeout=90000)
        expect(view).to_have_attribute('data-room-permitted', 'false')
        assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
        assert not errors, errors
        browser.close()
        print('PASS B01 link, lift, directory, arrival and no anonymous entry')
        sys.exit(0)
    p.goto(base + '/clinic-2d?room=p102', wait_until='domcontentloaded')
    p.locator('.clinic-stage canvas').wait_for()
    p.get_by_role('button', name='Walk', exact=True).click()
    view = p.locator('[data-look]')
    for _ in range(2):
        p.locator('button[data-speed]').click()

    def shot(label):
        p.wait_for_timeout(500)
        if os.getenv('JCODE_SCRATCH_DIR'):
            view.screenshot(path=str(Path(os.environ['JCODE_SCRATCH_DIR']) / f'{label}-{width}.jpg'))
        assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')

    def select(n):
        p.locator(f'[data-transit="{n}"]').click()
        expect(view).to_have_attribute('data-near', str(max(n, 0)), timeout=100000)
        expect(view).to_have_attribute('data-guide', 'idle', timeout=15000)

    def travel(n):
        p.locator(f'[data-to-level="{n}"]').click()
        expect(view).to_have_attribute('data-floor', str(n), timeout=12000)
        expect(view).to_have_attribute('data-checkpoint', '')
        shot('floor'+str(n))
        print('floor', n)

    select(-1)
    shot('core')
    expect(p.locator('[data-to-level="3"]')).to_be_disabled()
    p.locator('[data-to-level="2"]').click()
    p.get_by_role('dialog').get_by_role('button', name='Cancel').click()
    expect(view).to_have_attribute('data-floor', '1')
    travel(2)
    view.focus()
    p.keyboard.down('w')
    try:
        expect(view).to_have_attribute('data-near', '-1', timeout=8000)
    finally:
        p.keyboard.up('w')
    select(-1)
    travel(3)
    select(0)
    travel(1)
    p.locator('[data-wheel-toggle]').click()
    expect(p.locator('[data-transit="-1"]')).to_be_disabled()
    travel(3)
    travel(1)
    p.locator('[data-wheel-toggle]').click()
    for i in (1, 2):
        select(i)
        shot('garden'+str(i))
        for n in (1, 2):
            p.locator(f'[data-garden-seat="{n}"]').click()
            expect(view).to_have_attribute('data-seated', 'true')
            p.locator('[data-sit]').click()
            expect(view).to_have_attribute('data-seated', 'false')
        print('garden', i)
    assert not errors, errors
    browser.close()
