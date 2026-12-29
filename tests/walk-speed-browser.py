"""Usage: python tests/walk-speed-browser.py PORT (server already running)."""

import argparse
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


def check_speed(page, base, mobile):
    def route(request_route):
        url = request_route.request.url
        if url.startswith(base + '/'):
            request_route.continue_()
        elif urlsplit(url).path == '/opds':
            request_route.fulfill(headers={'Access-Control-Allow-Origin': '*'}, json=[{
                'room': 'P102', 'code': 'cardiology', 'current_token': 32,
                'waiting': 3, 'wait_minutes': 24, 'doctor': 'Doctor Example',
                'timing': '09:00 to 13:00', 'status_code': 'available',
            }])
        else:
            request_route.abort()

    page.route('**/*', route)
    page.set_default_timeout(12000)
    page.goto(base + '/clinic-2d?room=p102')
    stage = page.locator('.clinic-stage')
    stage.locator('canvas').wait_for()
    page.get_by_role('button', name='Go to door', exact=True).click()
    speed = page.locator('button[data-speed]')

    def verify(value):
        expect(speed).to_have_attribute('data-speed', str(value))
        overflow = stage.evaluate('''s => Math.max(
            document.documentElement.scrollWidth - innerWidth,
            s.scrollWidth - s.clientWidth
        )''')
        assert overflow <= 0, f'{page.viewport_size}: {overflow}px horizontal overflow at {value}x'

    expect(speed).to_be_visible()
    verify(1)
    for value in (3, 5, 1):
        speed.click()
        verify(value)

    if mobile:
        stick = page.locator('[data-joystick]')
        expect(stick).to_be_visible()
        stick.evaluate('s => s.scrollIntoView({block: "center", behavior: "instant"})')
        box = stick.bounding_box()
        x = box['x'] + box['width'] / 2
        y = box['y'] + box['height'] / 2
        session = page.context.new_cdp_session(page)

        def touch(event, points):
            session.send('Input.dispatchTouchEvent', {'type': event, 'touchPoints': points})

        touch('touchStart', [{'x': x, 'y': y}])
        try:
            touch('touchMove', [{'x': x, 'y': y - 80}])
            verify(5)
        finally:
            touch('touchEnd', [])
    else:
        wrapper = stage.locator('[role="group"][tabindex="0"]:has(canvas)')
        wrapper.focus()
        expect(wrapper).to_be_focused()
        page.keyboard.down('Shift')
        try:
            verify(5)
        finally:
            page.keyboard.up('Shift')
    verify(1)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('port', type=int)
    base = f'http://127.0.0.1:{parser.parse_args().port}'
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(args=[
            '--use-gl=angle', '--use-angle=swiftshader',
            '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
        ])
        for width, height, mobile in [(320, 640, True), (1280, 900, False)]:
            page = browser.new_page(viewport={'width': width, 'height': height},
                                    is_mobile=mobile, has_touch=mobile, reduced_motion='reduce')
            try:
                check_speed(page, base, mobile)
            finally:
                page.close()
        browser.close()


if __name__ == '__main__':
    main()
