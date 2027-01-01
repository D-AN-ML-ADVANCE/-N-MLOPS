"""Run with Python Playwright and Chromium against the local static export."""
import os
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

BASE = 'http://127.0.0.1:' + str(int(os.getenv('QA_SITE_PORT','8794')))
EMAIL_ONLY = os.getenv('QA_EMAIL_ONLY') == '1'


def local_only(route):
    request = route.request
    path = urlsplit(request.url).path
    # Next static navigation uses fetch for .txt route payloads.
    if (request.url.startswith(BASE + '/') and request.method == 'GET'
            and not path.startswith('/api/')
            and (request.resource_type in {'document', 'script', 'stylesheet', 'font', 'image'}
                 or path.endswith('.txt'))):
        route.continue_()
    else:
        route.abort()


def check_page(page, path, title):
    expect(page).to_have_url(BASE + path)
    expect(page.get_by_role('heading', name=title, exact=True)).to_be_visible()
    if not page.evaluate('document.documentElement.scrollWidth <= innerWidth'):
        raise AssertionError(f'Horizontal overflow: {path} at {page.viewport_size}')


def smoke(browser, mobile):
    context = browser.new_context(viewport={'width': 390 if mobile else 1280, 'height': 844},
                                  locale='en-US', is_mobile=mobile, has_touch=mobile,
                                  service_workers='block')
    context.route('**/*', local_only)
    context.route_web_socket('**/*', lambda socket: socket.close())
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    for role in ('patient', 'staff', 'hospital', 'admin'):
        page.goto(BASE + '/')
        check_page(page, '/', 'Open your portal')
        path = '/login/' + role
        link = page.locator(f'a[href="{path}"]')
        expect(link).to_be_visible()
        if mobile:
            link.tap()
        else:
            link.press('Enter')
        check_page(page, path, role.title() + ' Sign In')
        if role == 'patient':
            expect(page.locator('a[href="/check-token"]')).to_be_visible()
            page.locator('a[href="/verify"]').press('Enter')
            if EMAIL_ONLY:
                check_page(page, '/verify', 'Sign in by email')
                page.goto(BASE + '/check-token')
                expect(page).to_have_url(BASE + '/verify?next=/check-token')
                expect(page.locator('input[type=email]')).to_be_editable()
                expect(page.locator('input[type=tel]')).to_have_count(0)
            else:
                check_page(page, '/verify', 'Verify Your Mobile')
                expect(page.get_by_role("button", name="Retry")).to_be_visible()
                page.goto(BASE + "/check-token")
                check_page(page, "/check-token", "Check Your Token")
                expect(page.locator('input[type=tel]')).to_be_editable()
        else:
            expect(page.locator('#staff-email')).to_have_count(0)
            modes = page.locator('#section-login-form button[aria-pressed]')
            modes.nth(1).click()
            expect(page.locator('#staff-email')).to_be_editable()
            modes.first.click()
            expect(page.locator('#staff-email')).to_have_count(0)
            code = page.locator('#employee-code')
            pin = page.locator('#pin')
            code.fill('smoke')
            expect(code).to_have_value('SMOKE')
            code.press('Tab')
            expect(pin).to_be_focused()
            expect(pin).to_have_attribute('type', 'password')
            pin.fill('1a2')
            expect(pin).to_have_value('12')
            pin.press('Tab')
            page.keyboard.press('Space')
            expect(pin).to_have_attribute('type', 'text')
            page.keyboard.press('Space')
            expect(pin).to_have_attribute('type', 'password')
        expect(page.locator('button[type=submit]')).to_be_visible()
        print('mobile' if mobile else 'desktop', role, 'OK', flush=True)
    context.close()
    if errors:
        raise AssertionError(errors)


if __name__ == '__main__':
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        smoke(browser, False)
        smoke(browser, True)
        browser.close()
