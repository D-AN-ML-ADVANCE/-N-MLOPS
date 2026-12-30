"""Run with BASE_URL [width]. Simulate a member grant without a clinical session."""
import sys
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as pw:
    browser = pw.chromium.launch(args=['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    p = browser.new_page(viewport=dict(width=int(sys.argv[2]) if len(sys.argv)>2 else 390, height=940))
    errors = []
    p.on('pageerror', lambda error: errors.append(str(error)))
    p.add_init_script("localStorage.setItem('queueless.patient',JSON.stringify({phone:'9876543210',token:'fixture'}))")
    grants = []
    def api(route):
        body = dict(role='member',key_id='MB-TEST',effective_rooms=grants,default_rooms=[]) if route.request.url.endswith('/auth/map-access') else []
        route.fulfill(json=body,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type'})
    p.route('**/*.onrender.com/**', api)
    p.goto(sys.argv[1].rstrip('/')+'/clinic-2d',wait_until='domcontentloaded')
    p.locator('.clinic-stage canvas').wait_for(timeout=60000)
    p.get_by_role('button', name='Walk', exact=True).click()
    view = p.locator('[data-look]')
    for _ in range(2):
        p.locator('button[data-speed]').click()
    p.locator('[data-quick-floor]').click()
    p.locator('[data-floor-picker] [data-to-level="3"]').click()
    expect(view).to_have_attribute('data-floor','3',timeout=180000)
    p.locator('[data-directory]').select_option('C05')
    p.locator('[data-go-ward]').click()
    expect(view).to_have_attribute('data-at','C05',timeout=120000)
    expect(view).to_have_attribute('data-guide','idle',timeout=30000)
    expect(view).to_have_attribute('data-room-permitted','false')
    canvas = view.locator('canvas').first
    box = canvas.bounding_box()
    p.wait_for_timeout(500)
    canvas.click(position=dict(x=box['width']*.31,y=box['height']*.66))
    expect(view).to_have_attribute('data-bench-room','C05')
    expect(view).to_have_attribute('data-bench','3')
    expect(view).to_have_attribute('data-seated','true')
    expect(p.locator('[data-door-card]')).to_have_count(0)
    p.locator('[data-rise-in-view]').click()
    expect(view).to_have_attribute('data-seated','false')
    print('C05 direct canvas click and rise OK')
    for n in '1234567':
        p.locator(f'[data-ward-seat="{n}"]').click()
        expect(view).to_have_attribute('data-bench',n)
        expect(view).to_have_attribute('data-zone','')
        p.locator('[data-rise-ward]').click()
    print('C05 all seven seats available without grant')
    p.locator('[data-ward-open]').click()
    grants.append('C05')
    p.locator('[data-scan-card]').click()
    p.locator('[data-ward-enter]').click(timeout=30000)
    expect(view).to_have_attribute('data-zone','C05',timeout=30000)
    expect(view).to_have_attribute('data-guide','idle',timeout=30000)
    for item, index in [('bed','1'),('bed2','2'),('bed2','')]:
        p.locator(f'[data-ward-item="{item}"]').click()
        p.locator(f'[data-ward-toggle="{item}"]').click()
        expect(view).to_have_attribute('data-bed',index)
        expect(view).to_have_attribute('data-resting','true' if index else 'false')
        if index:
            expect(p.locator('[data-ward-enter]')).to_be_disabled()
    p.locator('[data-ward-enter]').click()
    expect(view).to_have_attribute('data-zone','',timeout=30000)
    assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
    assert not errors,errors
    print('C05 card, both beds, rise and exit OK')
    browser.close()
