"""Playwright: frontage, both ground gardens and upstairs winter garden. Local build URL only."""
import sys
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

base, mode, output = sys.argv[1:4]
width = 390 if mode == 'ground' else 820
with sync_playwright() as pw:
    browser = pw.chromium.launch(args=['--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    p = browser.new_page(viewport=dict(width=width, height=900), is_mobile=width==390, has_touch=width==390)
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.route('**/opds', lambda r: r.fulfill(json=[], headers={'Access-Control-Allow-Origin':'*'}))
    p.goto(base+'/clinic-2d?room=p102',wait_until='domcontentloaded')
    p.locator('.clinic-stage canvas').wait_for(timeout=60000)
    p.get_by_role('button', name='Walk', exact=True).click()
    view = p.locator('[data-look]')
    for _ in range(2):
        p.locator('button[data-speed]').click()

    def shot(label):
        p.wait_for_timeout(900)
        view.screenshot(path=str(Path(output)/(label+'.jpg')))
        assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
        print(label, flush=True)

    if mode == 'ground':
        shot('frontage')
        for n in (1, 2):
            p.locator(f'[data-transit="{n}"]').click()
            expect(view).to_have_attribute('data-near', str(n), timeout=150000)
            expect(view).to_have_attribute('data-guide','idle',timeout=20000)
            shot('courtyard'+str(n))
            for seat in (1, 2):
                p.locator(f'[data-garden-seat="{seat}"]').click()
                expect(view).to_have_attribute('data-seated','true')
                p.locator('[data-sit]').click()
                expect(view).to_have_attribute('data-seated','false')
    else:
        p.locator('[data-quick-floor]').click()
        p.locator('[data-floor-picker] [data-to-level="3"]').click()
        expect(view).to_have_attribute('data-floor','3',timeout=160000)
        p.locator('[data-directory]').select_option('C08')
        p.locator('[data-go-ward]').click()
        expect(view).to_have_attribute('data-at','C08',timeout=130000)
        expect(view).to_have_attribute('data-guide','idle',timeout=30000)
        p.locator('[data-ward-open]').click()
        p.locator('[data-ward-enter]').click(timeout=20000)
        expect(view).to_have_attribute('data-zone','C08',timeout=30000)
        expect(view).to_have_attribute('data-guide','idle',timeout=20000)
        shot('indoor-C08')
    assert not errors, errors
    browser.close()
    print('PASS', mode)
