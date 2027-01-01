"""Check the email-only build without sending mail. Pass the frontend origin as argv[1]."""
import sys
from playwright.sync_api import expect, sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    page = browser.new_page(viewport={'width': 390, 'height': 844}, service_workers='block')
    page.add_init_script("localStorage.setItem('queueless.locale', 'vi')")
    headers = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*',
               'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Retry-After': '30'}

    def respond(route):
        if route.request.method == 'OPTIONS':
            return route.fulfill(status=204, headers=headers)
        route.fulfill(status=status, json=body, headers=headers)

    page.route('**/auth/email/login/request', respond)
    page.goto(sys.argv[1].rstrip('/') + '/verify', wait_until='domcontentloaded')
    email = page.locator('input[type=email]')
    email.fill('fixture@example.org')
    send = page.locator('form button[type=submit]')
    for status, message in [(503, 'Dịch vụ email'), (429, 'Bạn đã thử quá nhiều lần'),
                            (422, 'Không gửi được mã'), (200, 'Không gửi được mã')]:
        body = {}
        with page.expect_response('**/auth/email/login/request'):
            send.click()
        expect(page.get_by_text(message)).to_be_visible()
        expect(send).to_have_text('Gửi mã OTP')
        expect(send).to_be_enabled()
        expect(page.locator('input[name=code]')).to_have_count(0)
        print(status, 'no countdown OK')
    email.fill('another@example.org')
    status, body = 200, {'delivery': 'email', 'expires_in_seconds': 300}
    send.click()
    expect(page.locator('input[name=code]')).to_be_visible()
    expect(page.get_by_text('Gửi lại mã OTP sau')).to_be_disabled()
    page.get_by_text('Đổi email', exact=True).click()
    expect(send).to_have_text('Gửi mã OTP')
    expect(send).to_be_enabled()
    print('Countdown on accepted request only; change email OK')
    browser.close()
