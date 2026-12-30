"""Run with a Pages base URL. Exercises WebGL; no patient or staff API writes."""
import sys
from playwright.sync_api import sync_playwright, expect

base = sys.argv[1].rstrip('/')
with sync_playwright() as pw:
    b = pw.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader',
                                 '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    errors = []
    for width in [390, 1280]:
        p = b.new_page(viewport=dict(width=width, height=920), has_touch=width<500, is_mobile=width<500)
        p.on('pageerror', lambda e: errors.append(str(e)))
        p.route('**/opds', lambda r: r.fulfill(json=[], headers={'Access-Control-Allow-Origin':'*'}))
        p.goto(base+'/clinic-2d?room=p203', wait_until='domcontentloaded')
        def click(name):
            p.get_by_role('button', name=name, exact=True).click()
        view = p.locator('[data-look]')
        click('QR kiosks')
        expect(p.locator('[data-interact]')).to_be_visible(timeout=15000)
        view.focus()
        p.keyboard.press('e')
        expect(p.locator('dialog[data-asset]')).to_have_attribute('data-asset','ticket')
        p.keyboard.press('Escape')
        click('Waiting hall')
        if width < 500:
            expect(p.locator('[data-sit]')).to_be_visible()
            p.locator('[data-sit]').tap()
            expect(view).to_have_attribute('data-seated','true')
            p.keyboard.press('f')
            expect(view).to_have_attribute('data-seated','false')
        print(width, 'station actions passed')
        p.goto(base+'/clinic-2d?room=p102', wait_until='domcontentloaded')
        p.locator('.clinic-stage canvas').wait_for()
        click('Walk')
        auto = p.locator('[data-walk-auto]')
        expect(auto).to_be_visible(timeout=15000)
        view.focus()
        p.keyboard.press('v')
        expect(view).to_have_attribute('data-third','true')
        p.locator('[data-wheel-toggle]').click()
        expect(view).to_have_attribute('data-wheelchair','true')
        p.keyboard.press('g')
        expect(view).to_have_attribute('data-guide','walking')
        p.wait_for_timeout(400)
        p.keyboard.press('Escape')
        expect(view).to_have_attribute('data-guide','idle')
        auto.click()
        expect(view).to_have_attribute('data-guide','walking')
        p.evaluate('window.dispatchEvent(new Event("blur"))')
        expect(view).to_have_attribute('data-guide','idle')
        auto.click()
        expect(view).to_have_attribute('data-guide','walking')
        p.keyboard.press('a')
        expect(view).to_have_attribute('data-guide','idle')
        auto.click()
        expect(view).to_have_attribute('data-guide','walking')
        p.evaluate('window.dispatchEvent(new CustomEvent("ql:room-moved"))')
        expect(view).to_have_attribute('data-guide','idle')
        expect(view).to_have_attribute('data-room','p102')
        p.locator('[data-wheel-toggle]').click()
        for _ in range(2):
            p.locator('[data-speed]').click()
        auto.click()
        expect(view).to_have_attribute('data-guide','walking')
        print(width,'camera, wheelchair, route cancellation passed')
        if width > 500:
            expect(view).to_have_attribute('data-guide','arrived',timeout=100000)
            pose = p.locator('.clinic-minimap g').get_attribute('transform')
            print('P102 arrival',pose)
            assert pose.endswith('rotate(0)'), pose
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
        p.close()
    assert not errors, errors
    b.close()
