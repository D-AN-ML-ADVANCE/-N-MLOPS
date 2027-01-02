"""Run with BASE_URL [width]. Check owner matching and revoked calls via intercepted API."""
import re
from urllib.parse import urlparse
import sys
from playwright.sync_api import sync_playwright, expect

base = sys.argv[1].rstrip('/')
width = int(sys.argv[2]) if len(sys.argv) > 2 else 390
with sync_playwright() as pw:
    browser = pw.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader',
                                       '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    p = browser.new_page(viewport=dict(width=width, height=940), has_touch=width < 500, is_mobile=width < 500)
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    phone = '9876543210'
    p.add_init_script("localStorage.setItem('queueless.patient',JSON.stringify({phone:'9876543210',token:'fixture'}))")
    entry=dict(id=42,age=30,name='Example',token_number=17,status='called')
    visit=dict(**entry,patient_id=42,phone=phone,service='general')
    permit=dict(patient_id=43,token_number=17,status='called',room_code='P102')
    headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type'}
    def api(r):
        path=urlparse(r.request.url).path
        data={'/auth/map-access':dict(role='member',key_id='MB-TEST',effective_rooms=[],default_rooms=[]),
              '/patients/mine/active':[entry],'/patients/42/queue-status':visit,
              '/rooms/visits/42/journey':dict(visit=visit,current_room_code='P102'),
              '/rooms/visits/42/map-access':permit}.get(path,[])
        r.fulfill(json=data,headers=headers)
    p.route('**/*.onrender.com/**',api)
    p.goto(base+'/clinic-2d?room=p102',wait_until='domcontentloaded')
    p.locator('.clinic-stage canvas').wait_for(timeout=60000)
    view=p.locator('[data-look]')
    expect(p.locator('[data-access=clinical]')).to_be_visible(timeout=30000)
    def refresh():
        with p.expect_response('**/42/map-access'):
            p.evaluate("window.dispatchEvent(new Event('online'))")
    refresh()
    expect(view).to_have_attribute('data-granted','')
    permit['patient_id']=42
    refresh()
    expect(view).to_have_attribute('data-granted','P102',timeout=15000)
    p.get_by_role('button',name='Go to door',exact=True).click()
    p.get_by_role('button',name='Open door',exact=True).click()
    p.locator('[data-scan-card]').click()
    expect(view).to_have_attribute('data-clear','p102',timeout=45000)
    permit['room_code']='P101'
    refresh()
    expect(view).to_have_attribute('data-granted','',timeout=12000)
    expect(view).to_have_attribute('data-clear','')
    expect(p.locator('[data-access=clinical]')).to_be_visible()
    assert not errors,errors
    print('Sibling denied, invited owner admitted, changed room revoked')
    browser.close()
