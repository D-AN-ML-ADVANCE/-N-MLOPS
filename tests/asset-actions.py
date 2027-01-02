"""Run with a Pages URL. Virtual objects only; no patient requests."""
import os
import sys
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as pw:
    b = pw.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    errors = []
    for width in (390,1280):
        p = b.new_page(viewport=dict(width=width,height=900), has_touch=width<500,is_mobile=width<500)
        p.on('pageerror',lambda e: errors.append(str(e)))
        p.add_init_script("localStorage.setItem('queueless.locale','vi')")
        p.route('**/opds',lambda r:r.fulfill(json=[],headers={'Access-Control-Allow-Origin':'*'}))
        p.goto(sys.argv[1].rstrip('/')+'/clinic-2d?room=p203',wait_until='domcontentloaded')
        p.set_default_timeout(17000)
        expect.set_options(timeout=12000)
        view=p.locator('[data-look]')
        p.locator('[data-interactions] summary').click()
        def hit(selector):
            obj=p.locator(selector)
            obj.tap() if width<500 else obj.click()
        def station(name,kind):
            hit('[data-station='+name+']')
            interact(kind)
        def interact(kind):
            expect(p.locator('[data-interact]')).to_have_attribute('data-interact',kind)
            if kind=='ambulance': shot('truck',view)
            view.focus()
            if width<500: hit('[data-interact]')
            else: p.keyboard.press('e')
            expect(p.locator('dialog[data-asset]')).to_have_attribute('data-asset',kind)
            print(width,kind,flush=True)
        def shot(name,obj):
            if width==390 and os.getenv('ASSET_SHOTS'):
                obj.screenshot(path=os.path.join(os.environ['ASSET_SHOTS'],name+'52.png'))
        station('ambulance','ambulance')
        p.locator('[data-ride-stage] select').select_option(index=1)
        shot('ride',p.locator('dialog[open]'))
        hit('[data-ride-next]'); hit('[data-ride-next]')
        expect(p.locator('[data-ride-stage]')).to_have_attribute('data-ride-stage','3')
        hit('[data-ride-next]'); hit('[data-ride-next]')
        expect(p.locator('dialog[open]')).to_have_count(0)
        station('locker','personal_locker')
        hit('[data-locker-action=store]'); hit('[data-locker-action=lock]')
        p.keyboard.press('Escape')
        station('locker','personal_locker')
        expect(p.locator('[data-locker-action=retrieve]')).to_be_disabled()
        hit('[data-locker-action=unlock]'); hit('[data-locker-action=retrieve]')
        p.keyboard.press('Escape')
        # Ground-floor recovery bed, not the upper-floor ward controls.
        expect(p.locator('[data-station=bed]')).to_have_count(0)
        def member_api(route):
            data = dict(role='member', key_id='MB-TEST', effective_rooms=['P603'], default_rooms=[]) if route.request.url.endswith('/auth/map-access') else []
            route.fulfill(json=data, headers={'Access-Control-Allow-Origin':'*', 'Access-Control-Allow-Headers':'authorization,content-type'})
        p.route('**/*.onrender.com/**', member_api)
        p.evaluate("localStorage.setItem('queueless.patient',JSON.stringify({phone:'9876543210',token:'fixture'}))")
        p.goto(sys.argv[1].rstrip('/')+'/clinic-2d?room=p603',wait_until='domcontentloaded')
        p.locator('[data-door-control]').wait_for(timeout=90000)
        hit('[data-door-control]')
        p.get_by_role('button',name='Mở cửa',exact=True).click()
        hit('[data-scan-card]')
        expect(view).to_have_attribute('data-clear','p603',timeout=45000)
        p.get_by_role('button',name='Xem bên trong phòng P603',exact=True).click()
        view.focus()
        p.keyboard.down('w')
        try:
            p.locator('[data-interact=bed]').wait_for(timeout=30000)
        finally:
            p.keyboard.up('w')
        interact('bed')
        hit('[data-rest]')
        expect(view).to_have_attribute('data-seated','true')
        hit('[data-camera-toggle]')
        expect(view).to_have_attribute('data-third','true')
        p.wait_for_timeout(550)
        shot('bed',view)
        view.focus(); p.keyboard.press('f')
        expect(view).to_have_attribute('data-seated','false')
        p.locator('[data-interactions] summary').click()
        hit('[data-station=chair]')
        expect(p.locator('[data-interact]')).to_have_attribute('data-interact','seat_bank')
        hit('[data-sit]')
        expect(view).to_have_attribute('data-seated','true')
        hit('[data-sit]'); expect(view).to_have_attribute('data-seated','false')
        assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
        p.close()
    assert not errors, errors
    b.close()
