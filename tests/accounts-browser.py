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
    def login(p,role,code,pin):
        p.goto(origin+'/login/'+role,wait_until='domcontentloaded')
        expect(p.locator('summary').first).to_contain_text('Lấy mã')
        p.fill('#employee-code',code);p.fill('#pin',pin)
        p.locator('#section-login-form button[type=submit]').click()
        p.wait_for_url(origin+('/admin' if role=='admin' else '/doctor'))
    a=page()
    admin=os.environ['ADMIN_PIN']
    login(a,'admin','QA-ADMIN',admin)
    a.locator('#accounts summary').click()
    a.locator('#accounts button').filter(has_text='Cấp tài khoản').click()
    a.fill('#accounts input[name=name]','Demo')
    a.check('#accounts input[value=P102]')
    def submit():
        a.fill('#accounts input[name=admin_pin]',admin)
        a.locator('#accounts button[type=submit]').click()
        expect(a.locator('#accounts dialog [role=status]')).to_be_visible()
    submit()
    code=a.locator('#accounts dialog .select-all').first.inner_text()
    pin=a.locator('#accounts dialog strong').inner_text()
    a.keyboard.press('Escape')
    row=a.locator('#accounts li').filter(has_text='Demo')
    expect(row).to_have_count(1)
    print('PASS issue and dismiss')
    s=page();login(s,'staff',code,pin)
    s.goto(origin+'/admin');s.wait_for_url(origin+'/doctor')
    for room,allowed in [('p101','false'),('p203','true'),('p102','true')]:
        s.goto(origin+'/clinic-2d?room='+room,wait_until='domcontentloaded')
        expect(s.locator('[data-room-permitted]').first).to_have_attribute('data-room-permitted',allowed)
        print('PASS room',room,allowed)
    def scan(p):
        control=p.locator('[data-door-control]')
        control.wait_for(timeout=45000)
        control.click()
        p.get_by_role('button',name='Mở cửa',exact=True).click()
        p.locator('[data-scan-card]').click()
    scan(s)
    expect(s.locator('[data-room-permitted]').first).to_have_attribute('data-clear','p102',timeout=45000)
    print('PASS staff scan opens assigned door')
    if os.getenv('QA_PATIENT'):
        m=page()
        m.add_init_script("localStorage.setItem('queueless.patient', JSON.stringify({phone:'9000000049',token:'"+os.environ['QA_PATIENT']+"'}))")
        m.goto(origin+'/clinic-2d?room=p202', wait_until='domcontentloaded')
        key=m.locator('[data-card-id]').inner_text()
        assert key.startswith('MB-')
        scan(m)
        expect(m.locator('[data-door-card] [role=alert]')).to_be_visible()
        a.fill('#member-card',key)
        a.get_by_role('button',name='Tra thẻ').click()
        a.locator('[data-preset=lab]').click()
        expect(a.locator('input[value=P202]')).to_be_checked()
        submit()
        a.keyboard.press('Escape')
        m.locator('[data-scan-card]').click()
        expect(m.locator('[data-room-permitted]').first).to_have_attribute('data-clear','p202',timeout=45000)
        a.fill('#member-card',key)
        a.get_by_role('button',name='Tra thẻ').click()
        a.get_by_role('button',name='Xóa quyền bổ sung').click()
        submit()
        a.keyboard.press('Escape')
        m.evaluate("window.dispatchEvent(new Event('online'))")
        expect(m.locator('[data-room-permitted]').first).to_have_attribute('data-clear','')
        m.context.close()
        print('PASS member denied, preset granted, scanned and revoked')
    row.locator('button').filter(has_text='Cấp lại PIN').click()
    a.check('#accounts dialog input[type=checkbox]');submit()
    s.reload(wait_until='domcontentloaded')
    expect(s.locator('[data-room-permitted]').first).to_have_attribute('data-room-permitted','false')
    expect(s.locator('body')).not_to_contain_text(code)
    print('PASS reset and revoke')
    other=a.context.new_page()
    other.goto(origin+'/admin')
    bar='[data-session-bar]'
    expect(other.locator(bar+' button')).to_be_visible()
    if os.getenv('QA_PATIENT'):
        a.evaluate("token => localStorage.setItem('queueless.patient', JSON.stringify({phone:'9000000049',token}))",os.environ['QA_PATIENT'])
        other.evaluate("sessionStorage.setItem('queueless.selectedVisit','45')")
        a.goto(origin+'/clinic-2d',wait_until='domcontentloaded')
        expect(a.locator(bar+' button')).to_have_count(2)
        a.locator(bar+' button').filter(has_text='049').click()
        a.wait_for_url(origin+'/sections')
        other.wait_for_function("sessionStorage.getItem('queueless.selectedVisit') === null")
        expect(a.locator(bar+' button')).to_have_count(1)
        print('PASS isolated patient logout and cross-tab cleanup')
    a.goto(origin+'/opds')
    token=a.evaluate("JSON.parse(localStorage.getItem('queueless.portal')).token")
    a.locator(bar+' button').click()
    a.wait_for_url(origin+'/sections')
    other.wait_for_url(origin+'/login/admin',timeout=15000)
    assert a.request.get(api+'/auth/map-access',headers={'Authorization':'Bearer '+token}).status == 401
    a.goto(origin+'/journey')
    expect(a.locator(bar+' a')).to_have_text('Đăng nhập')
    a.locator(bar+' a').click()
    a.wait_for_url(origin+'/sections')
    print('PASS guest login link, admin logout, other-tab redirect and server revocation')
    browser.close()
