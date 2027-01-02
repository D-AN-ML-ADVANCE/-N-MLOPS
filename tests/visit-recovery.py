"""Local static site on 8794, isolated QA API on 8796. No production traffic."""
import os
import re
from playwright.sync_api import sync_playwright, expect

origin = 'http://127.0.0.1:8794'
api = 'http://127.0.0.1:8796'
headers = {'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': '*',
           'Access-Control-Allow-Methods': 'GET, POST, OPTIONS, PUT'}
fail = set()
created = []
with sync_playwright() as pw:
    browser = pw.chromium.launch()
    p = browser.new_page(viewport={'width': 390, 'height': 860}, service_workers='block')
    p.set_default_timeout(15000)
    p.add_init_script("localStorage.setItem('queueless.locale','vi');localStorage.setItem('queueless.patient',JSON.stringify({phone:'9000000049',token:'"+os.environ['QA_PATIENT']+"'}))")
    def proxy(route):
        url = route.request.url
        if url.startswith(origin+'/') and not url.startswith(origin+'/api/'):
            return route.continue_()
        for prefix in [origin+'/api/', 'https://queueless-api-tpwt.onrender.com/']:
            if url.startswith(prefix):
                path = url[len(prefix):]
                if route.request.method == 'OPTIONS':
                    return route.fulfill(status=204,headers=headers)
                if path.split('?')[0] in fail:
                    return route.fulfill(status=503,json={},headers=headers)
                response = route.fetch(url=api+'/'+path,max_redirects=0)
                if path=='patients' and route.request.method=='POST':
                    assert response.status==201
                    created.append(response.json()['id'])
                    return route.abort('failed')  # committed, response lost
                return route.fulfill(response=response, headers={**response.headers, **headers})
        route.abort()
    p.route('**/*',proxy)
    fail.add('patients/mine/active')
    p.goto(origin+'/register')
    expect(p.locator('main [role=alert]').first).to_be_visible()
    expect(p.locator('#register-form')).to_have_count(0)
    print('PASS 503 is not an empty queue')
    fail.clear()
    p.goto(origin+'/register')
    p.fill('input[name=name]','QA Visit')
    p.fill('input[name=age]','29')
    p.locator('#register-form button[type=submit]').click()
    p.wait_for_url(re.compile(r'/queue/[0-9]+$'))
    assert len(created)==1
    ticket = '/queue/'+str(created[0])
    assert p.url==origin+ticket
    print('PASS response lost after commit, recovered single ticket')
    p.evaluate('sessionStorage.clear()')
    p.goto(origin+'/register')
    p.wait_for_url(origin+ticket)
    print('PASS ticket reopened without tab storage')
    fail.add('rooms/visits/'+str(created[0])+'/journey')
    p.goto(origin+'/')
    expect(p.locator('[data-visit-recovery] a')).to_have_attribute('href',ticket)
    fail.clear()
    print('PASS partial journey error retains ticket link')
    auth = {'Authorization':'Bearer '+os.environ['QA_PATIENT']}
    mine = api+'/patients/mine/active'
    assert [row['id'] for row in p.request.get(mine,headers=auth).json()]==created
    assert p.request.put(api+'/patients/'+str(created[0])+'/cancel',headers=auth).ok
    p.goto(origin+'/register')
    p.locator('[data-visit-history]').click()
    expect(p.locator('[data-history-rows]')).to_contain_text('QA Visit')
    assert not p.request.get(mine,headers=auth).json()
    print('PASS history remains visible after cancellation, no phantom active ticket')
    browser.close()
