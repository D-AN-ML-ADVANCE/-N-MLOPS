"""Run with python tests/walk-look-browser.py http://127.0.0.1:8794"""
import sys
from playwright.sync_api import sync_playwright, expect


def check(page, base, touch):
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(base + '/clinic-2d?room=p203', wait_until='domcontentloaded')
    stage = page.locator('.clinic-stage')
    canvas = stage.locator('canvas').first
    canvas.wait_for()
    page.get_by_role('button', name='QR kiosks', exact=True).click()
    marker = stage.locator('.clinic-minimap g')
    marker.wait_for(state='attached')
    view = stage.locator('[data-look]')
    dialog = page.locator('dialog[data-asset]')
    toggle = stage.locator('[data-look-toggle]')
    canvas.scroll_into_view_if_needed()
    page.wait_for_timeout(500)
    box = canvas.bounding_box()

    def point(x, y):
        return (box['x'] + x * box['width'], box['y'] + y * box['height'])

    def pose():
        return marker.get_attribute('transform')

    if touch:
        expect(toggle).not_to_be_visible()
        page.touchscreen.tap(*point(.5, .49))
        expect(dialog).to_have_attribute('data-asset', 'ticket')
        dialog.get_by_role('button', name='Close').click()
    else:
        expect(view).to_have_attribute('data-look', 'follow')
        start = pose()
        page.mouse.move(*point(.42, .55))
        page.mouse.move(*point(.58, .55), steps=5)
        expect(marker).not_to_have_attribute('transform', start)
        assert start.split('rotate')[0] == pose().split('rotate')[0]
        lock = stage.locator('[data-view-lock]')
        page.keyboard.press('l')
        expect(view).to_have_attribute('data-look', 'locked')
        expect(toggle).to_be_disabled()
        page.wait_for_timeout(350)
        frozen = pose()
        page.mouse.move(*point(.45, .5), steps=3)
        page.mouse.down()
        page.mouse.move(*point(.61, .5), steps=4)
        page.mouse.up()
        page.keyboard.press('m')
        page.wait_for_timeout(300)
        assert pose() == frozen, 'mouse rotated a locked view'
        expect(view).to_have_attribute('data-look', 'locked')
        lock.click()
        expect(view).to_have_attribute('data-look', 'follow')
        print('L, hover and drag lock OK')
        page.keyboard.press('m')
        expect(view).to_have_attribute('data-look', 'drag')
        page.wait_for_timeout(350)
        # The lock button can scroll the page. Drag on the current canvas, not its old coordinates.
        canvas.scroll_into_view_if_needed()
        box = canvas.bounding_box()
        assert canvas.evaluate('(c, pt) => document.elementFromPoint(...pt) === c', point(.35, .5))
        paused = pose()
        page.mouse.move(*point(.35, .5), steps=3)
        page.wait_for_timeout(300)
        assert paused == pose()
        page.mouse.down()
        page.mouse.move(*point(.62, .5), steps=5)
        page.mouse.up()
        expect(marker).not_to_have_attribute('transform', paused)
        expect(dialog).to_have_count(0)
        toggle.click()
        expect(view).to_have_attribute('data-look', 'follow')
        paused = pose()
        page.mouse.move(*point(.25, .55))
        page.wait_for_timeout(300)
        assert paused == pose(), 'jump on re-entry'
        toggle.click()
        lock.click()
        expect(view).to_have_attribute('data-look', 'locked')
        for station, kind, x, y, path in [
            ('Reception desks', 'checkin', .49, .73, '/verify'),
            ('QR kiosks', 'ticket', .31, .76, '/check-token'),
            ('Waiting hall', 'calls', .235, .46, '/opds'),
            ('Waiting hall', 'seat_bank', .09, .8, '/opds'),
        ]:
            page.get_by_role('button', name=station, exact=True).click()
            canvas.scroll_into_view_if_needed()
            # Wait for the camera, not a fixed wall-clock delay under GPU load.
            spawn = {'Reception desks': '919 902', 'QR kiosks': '814.5 948',
                     'Waiting hall': '365 1006'}[station]
            expect(marker).to_have_attribute('transform', f'translate({spawn}) rotate(0)', timeout=12000)
            page.evaluate('() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done(true))))')
            box = canvas.bounding_box()
            page.mouse.click(*point(x, y))
            expect(dialog).to_have_attribute('data-asset', kind)
            expect(dialog.locator(f'a[href="{path}"]')).to_be_visible()
            before = pose()
            page.keyboard.down('w')
            page.wait_for_timeout(400)
            page.keyboard.up('w')
            assert pose() == before
            page.keyboard.press('Escape')
            expect(dialog).to_have_count(0)
            expect(view).to_have_attribute('data-look', 'locked')
            print(kind, 'OK')
        page.keyboard.press('l')
        expect(view).to_have_attribute('data-look', 'drag')
    assert not errors, errors
    print('touch' if touch else 'mouse', 'OK')


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader',
            '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        for width, height, mobile in [(1280, 920, False), (390, 844, True)]:
            tab = browser.new_page(viewport=dict(width=width, height=height), reduced_motion='reduce',
                                   has_touch=mobile, is_mobile=mobile, locale='en-US')
            check(tab, sys.argv[1].rstrip('/'), mobile)
            tab.close()
        browser.close()
