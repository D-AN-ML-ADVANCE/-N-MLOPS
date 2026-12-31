"""Local only: export on 8794, throwaway API on 8796 with ADMIN_PIN from the test runner."""
import os
from playwright.sync_api import sync_playwright, expect

origin='http://127.0.0.1:8794'
api='http://127.0.0.1:8796'
with sync_playwright() as pw:
    browser=pw.chromium.launch(args=['--enable-unsafe-swiftshader'])
    def page():
        p=browser.new_context(viewport=dict(width=390,height=844),service_workers='block').new_page()
        p.set_default_timeout(10000)
        p.add_init_script("localStorage.setItem('queueless.locale','vi')")
        def route(r):
            url=r.request.url
            if url.startswith(origin+'/') and not url.startswith(origin+'/api/'):
                return r.continue_()
            for base in (origin+'/api/', 'https://queueless-api-tpwt.onrender.com/'):
                if url.startswith(base):
                    response=r.fetch(url=api+'/'+url[len(base):],max_redirects=0)
                    return r.fulfill(response=response,headers={**response.headers,'access-control-allow-origin':origin,'access-control-allow-headers':'*','access-control-allow-methods':'GET, POST, OPTIONS'})
            r.abort()
        p.context.route('**/*',route)
        return p
    import json
    import pyotp
    import time
    p = page()
    gen = pyotp.TOTP(json.loads(os.environ['STAFF_MFA_JSON'])['QA-ADMIN']['totp'])
    p.goto(origin+'/login/admin', wait_until='domcontentloaded')
    expect(p.locator('summary').first).to_contain_text('Lấy mã')
    p.fill('#employee-code', 'QA-ADMIN')
    p.fill('#pin', os.environ['ADMIN_PIN'])
    submit = p.locator('#section-login-form button[type=submit]')
    def post(endpoint):
        with p.expect_response(lambda r: r.url.endswith(endpoint) and r.request.method == 'POST') as response:
            submit.click()
        return response.value
    first = post('/auth/staff-login')
    assert first.status == 202 and 'access_token' not in first.json()
    otp = p.locator('#staff-otp')
    expect(otp).to_be_visible()
    expect(p.locator('#pin')).to_have_count(0)
    if time.time() % 30 > 25:
        time.sleep(31-time.time()%30)
    otp.fill(str((int(gen.now())+1)%1000000).zfill(6))
    assert post('/auth/staff-verify').status == 401
    expect(otp).to_have_value('')
    otp.fill(gen.now())
    assert post('/auth/staff-verify').status == 200
    p.wait_for_url(origin+'/admin')
    expect(p.locator('#accounts summary')).to_be_visible()
    print('PASS admin: challenge, rejected invalid OTP, real TOTP, accounts')
    p.context.unroute_all(behavior='wait')
    browser.close()
