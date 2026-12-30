"""Usage: python tests/map-settings.py BASE_URL (server already running)."""

import argparse
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


def check_settings(page, base, mobile):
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
    toolbar = page.locator('[data-map-settings]')
    dialog = page.locator('dialog[data-settings]')
    sensitivity = dialog.locator('[name=sensitivity]')
    minimap = dialog.locator('[name=minimap]')
    gear = dialog.locator('[name=gear][value="3"]')

    def activate(control):
        if mobile:
            control.tap()
        else:
            control.click()

    def open_settings():
        activate(toolbar)
        expect(dialog).to_be_visible()

    def save():
        activate(dialog.locator('[data-save-settings]'))
        expect(dialog).to_be_hidden()

    open_settings()
    expect(sensitivity).to_have_value('1')
    expect(minimap).to_be_checked()
    gear.click()
    activate(minimap)
    for _ in range(5):
        sensitivity.press('ArrowRight')
    expect(sensitivity).to_have_value('1.5')
    save()

    def verify_walk(speed, look, visible):
        page.reload()
        stage.locator('canvas').wait_for()
        activate(page.get_by_role('button', name='Go to door', exact=True))
        expect(stage.locator('[data-look]')).to_have_attribute('data-sensitivity', look)
        expect(page.locator('button[data-speed]')).to_have_attribute('data-speed', speed)
        expect(stage.locator('.clinic-minimap')).to_be_visible(visible=visible)

    verify_walk('3', '1.5', False)
    page.reload()
    open_settings()
    activate(minimap)
    sensitivity.press('ArrowLeft')
    expect(sensitivity).to_have_value('1.4')
    page.keyboard.press('Escape')
    expect(dialog).to_be_hidden()
    open_settings()
    expect(gear).to_be_checked()
    expect(minimap).not_to_be_checked()
    expect(sensitivity).to_have_value('1.5')
    activate(dialog.locator('[data-reset-settings]'))
    expect(dialog.locator('[name=gear][value="1"]')).to_be_checked()
    expect(minimap).to_be_checked()
    expect(sensitivity).to_have_value('1')
    save()
    verify_walk('1', '1', True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('base_url')
    base = parser.parse_args().base_url.rstrip('/')
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(args=[
            '--use-gl=angle', '--use-angle=swiftshader',
            '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
        ])
        for width, height, mobile in [(320, 640, True), (1280, 900, False)]:
            page = browser.new_page(viewport={'width': width, 'height': height},
                                    is_mobile=mobile, has_touch=mobile, reduced_motion='reduce')
            try:
                check_settings(page, base, mobile)
            finally:
                page.close()
        browser.close()


if __name__ == '__main__':
    main()
