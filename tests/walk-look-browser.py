"""Run with python tests/walk-look-browser.py http://127.0.0.1:8794"""
import sys
from playwright.sync_api import sync_playwright, expect


def check(page, base, touch):
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    from urllib.parse import urlsplit
    offline = False
    number = 47

    def local(route):
        req = route.request
        if req.url.startswith(base + '/') and not urlsplit(req.url).path.startswith('/api/'):
            return route.continue_()
        path = urlsplit(req.url).path.removeprefix('/api')
        data = []
        if req.method != 'OPTIONS':
            if path == '/auth/email/login/request':
                data = dict(delivery='email', expires_in_seconds=300)
            elif path == '/auth/email/login/verify':
                data = dict(verified=True, phone='em_' + 'a'*64, patient_token='test-session')
            elif path == '/patients/mine/active' and req.headers.get('authorization') == 'Bearer test-session':
                if offline:
                    return route.abort('internetdisconnected')
                data = [dict(id=17, token_number=number, department='general', status='waiting')]
        route.fulfill(json=data, headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET, POST, OPTIONS'})
    page.route('**/*', local)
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
        url, location = page.url, pose()
        expect(dialog.locator('figure svg')).to_be_visible()
        expect(dialog.locator('a[href="/verify"]')).to_have_count(1)
        dialog.get_by_role('button', name='Check My Token', exact=True).tap()
        dialog.locator('[name=email]').fill('fixture@example.org')
        dialog.locator('[type=submit]').tap()
        dialog.locator('[name=code]').fill('123456')
        dialog.locator('[type=submit]').tap()
        expect(dialog).to_contain_text(f'#{number}', timeout=12000)
        assert page.url == url and pose() == location
        dialog.get_by_role('button', name='Close').tap()
        preview = page.locator('[data-station-actions]')
        preview.get_by_role('button', name='Check My Token', exact=True).tap()
        lookup = page.locator('dialog[data-map-ticket]')
        expect(lookup).to_contain_text(f'#{number}', timeout=12000)
        lookup.get_by_role('button', name='Close').tap()
        expect(lookup).to_have_count(0)
        assert page.url == url and pose() == location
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
            ('Reception desks', 'checkin', .49, .73, None),
            ('QR kiosks', 'ticket', .31, .76, None),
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
            if path:
                expect(dialog.locator(f'a[href="{path}"]')).to_be_visible()
            else:
                url, location = page.url, pose()
                expect(dialog.locator('a[href="/check-token"],a[href^="/queue/"]')).to_have_count(0)
                dialog.get_by_role('button', name='Check My Token', exact=True).click()
                if kind == 'checkin':
                    dialog.locator('[name=email]').fill('fixture@example.org')
                    dialog.locator('[type=submit]').click()
                    dialog.locator('[name=code]').fill('123456')
                    dialog.locator('[type=submit]').click()
                expect(dialog).to_contain_text(f'#{number}', timeout=12000)
                offline = True
                dialog.get_by_text('Refresh', exact=False).click()
                expect(dialog.get_by_role('alert')).to_be_visible()
                expect(dialog).not_to_contain_text(f'#{number}')
                offline = False
                number += 1
                dialog.get_by_role('button', name='Retry').click()
                expect(dialog).to_contain_text(f'#{number}', timeout=12000)
                assert page.url == url and pose() == location
                print('In-map lookup, authenticated refresh, position OK', kind, flush=True)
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
