"""Run with BASE_URL [width]. 3D vertical navigation, no patient account."""
import os
import re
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

    panel=p.locator('[data-floor-picker]')
    quick=p.locator('[data-quick-floor]')
    quick.click()
    panel.locator('[data-method-tab=stairs]').click()
    expect(panel.locator('[data-to-level="3"]')).to_be_disabled()
    panel.locator('[data-method-tab=lift]').click()
    expect(panel.locator('[data-to-level="3"]')).to_be_enabled()
    if os.getenv('JCODE_SCRATCH_DIR'):
        panel.screenshot(path=str(Path(os.environ['JCODE_SCRATCH_DIR']) / f'choose58-{width}.png'))
    panel.locator('[data-to-level="3"]').click()
    p.locator('[data-stop-transfer]').click()
    expect(view).to_have_attribute('data-floor','1')
    print('method switch, cancel OK')
    view.focus()
    p.keyboard.press('t')
    expect(panel).to_be_visible()
    p.keyboard.press('3')
    expect(view).to_have_attribute('data-floor','3',timeout=180000)
    shot('quick3')
    expect(p.locator('[data-upper-map="3"] g')).to_have_attribute('transform', re.compile('translate.*'))
    print('direct floor 3 and locator OK')
    quick.click()
    panel.locator('[data-method-tab=stairs]').click()
    panel.locator('[data-to-level="2"]').click()
    expect(view).to_have_attribute('data-floor','2',timeout=20000)
    p.locator('[data-directory]').select_option('B01')
    p.locator('[data-go-ward]').click()
    expect(view).to_have_attribute('data-at','B01',timeout=60000)
    expect(view).to_have_attribute('data-guide','idle',timeout=20000)
    shot('walk58')
    # Hit the visible chair back, not a numbered HTML shortcut.
    canvas = view.locator('canvas').first
    box = canvas.bounding_box()
    before = canvas.screenshot()
    hit = canvas.tap if width < 500 else canvas.click
    hit(position=dict(x=box['width']*.31, y=box['height']*.66))
    expect(view).to_have_attribute('data-bench','3')
    expect(view).to_have_attribute('data-bench-room','B01')
    expect(view).to_have_attribute('data-seated','true')
    expect(p.locator('[data-door-card]')).to_have_count(0)
    expect(view).to_have_attribute('data-zone','')
    p.wait_for_timeout(400)
    assert canvas.screenshot() != before
    shot('B01-seated')
    p.locator('[data-rise-in-view]').click()
    expect(view).to_have_attribute('data-seated','false')
    print('B01 canvas chair tap and rise OK')
    expect(p.locator('[data-ward-seat]')).to_have_count(7)
    for seat in '1234567':
        p.locator('[data-ward-seat="'+seat+'"]').click()
        expect(view).to_have_attribute('data-bench',seat)
        expect(view).to_have_attribute('data-resting','true')
        expect(view).to_have_attribute('data-zone','')
        p.locator('[data-rise-ward]').click()
        expect(view).to_have_attribute('data-bench','')
    quick.click()
    panel.locator('[data-to-level="1"]').click()
    expect(view).to_have_attribute('data-floor','1',timeout=90000)
    print('stairs, room and return OK')
    assert not errors,errors
    browser.close()
