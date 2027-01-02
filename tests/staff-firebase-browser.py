"""Offline Firebase challenge UI. No contact with Google or any phone."""
from playwright.sync_api import sync_playwright, expect

origin = 'http://127.0.0.1:8794'
with sync_playwright() as pw:
    browser = pw.chromium.launch()
    page = browser.new_page(viewport={'width':390,'height':844}, service_workers='block')
    page.add_init_script("localStorage.setItem('queueless.locale','vi')")
    def route(r):
        if r.request.url.endswith('/auth/staff-login'):
            return r.fulfill(status=202, headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'},
                             json={'challenge_id':'a'*64, 'method':'sms', 'expires_in':300,
                                   'firebase':{'prefixes':['+84'],'projectId':'demo','apiKey':'fake','appId':'demo'}})
        if r.request.url.startswith(origin+'/'):
            return r.continue_()
        r.abort()
    page.route('**/*', route)
    page.goto(origin+'/login/staff',wait_until='domcontentloaded')
    expect(page.locator('summary').first).to_contain_text('Lấy mã')
    page.fill('#employee-code','QA-STAFF')
    page.fill('#pin','12345678')
    submit = page.locator('#section-login-form button[type=submit]')
    submit.click()
    expect(page.locator('#staff-phone')).to_be_visible()
    expect(page.locator('#pin')).to_have_count(0)
    expect(page.locator('#staff-otp')).to_have_count(0)
    page.fill('#staff-phone','123')
    submit.click()
    expect(page.locator('#staff-phone')).to_be_visible()
    page.get_by_role('button',name='Quay lại đăng nhập').click()
    expect(page.locator('#pin')).to_have_value('')
    expect(page.locator('#staff-phone')).to_have_count(0)
    print('PASS Firebase challenge, phone validation and reset without SMS')
    browser.close()
