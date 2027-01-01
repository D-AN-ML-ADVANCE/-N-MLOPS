"""python tests/call-auto-browser.py BASE_URL [--tour]. All API responses simulated."""
from playwright.sync_api import sync_playwright, expect
from urllib.parse import urlsplit
import os, sys
base=sys.argv[1].rstrip('/')
tour='--tour' in sys.argv
with sync_playwright() as pw:
    b=pw.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    p=b.new_page(viewport={'width':390,'height':900},is_mobile=True,has_touch=True)
    p.set_default_timeout(15000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    phase='waiting'
    room='P404'
    target='p202'
    phone='em_'+'a'*64 if os.getenv('QA_EMAIL_ONLY') == '1' else '9000000001'
    def api(r):
        # Static builds can proxy the API under the page origin. Never send
        # fixture visit requests to that proxy, even when BASE_URL is remote.
        if r.request.url.startswith(base + '/') and not r.request.url.startswith(base + '/api/'):
            return r.continue_()
        path = urlsplit(r.request.url).path
        if path.startswith('/api/'):
            path = path[4:]
        assert r.request.method in ('GET','OPTIONS')
        data=[]
        status='completed' if phase in ('pending','dispensed','no-rx') else phase
        if path=='/opds':
            data=[dict(room='Room 202',code='general',current_token=9,waiting=4,wait_minutes=32,room_calls=[dict(room='P101',token=8),dict(room='P102',token=9)])]
        if path=='/patients/mine/active' and status!='completed':
            data=[dict(id=7,age=40,name='Fixture',status=status,token_number=9)]
        if path.endswith('/journey'):
            data=dict(visit=dict(patient_id=7,phone=phone,token_number=9,status=status),current_room_code=room,care_target=target if phase=='care' else None)
        if path.endswith('/queue-status'): data=dict(patient_id=7,status=status)
        if path=='/aftercare/visits/7':
            if phase=='no-rx':
                return r.fulfill(body='null',content_type='application/json',headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type'})
            data=dict(patient_id=7,token_number=9,rx_ref='fixture',pharmacy_status=phase)
        r.fulfill(json=data,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type'})
    p.route('**/*',api)
    p.add_init_script('''localStorage.setItem('ql.map.weather.city','off');localStorage.setItem('queueless.clinic.settings.v1',JSON.stringify({gear:5,quality:'low'}))''')
    if not tour: p.add_init_script('''localStorage.setItem('queueless.patient',JSON.stringify({phone:''' + repr(phone) + ''',token:'fixture'}))''')
    p.goto(base+'/clinic-2d',wait_until='domcontentloaded')
    view=p.locator('[data-look]'); auto=p.locator('[data-automation]'); board=p.locator('[data-ticker]')
    expect(board).to_contain_text('P101');expect(board).to_contain_text('P102');expect(board).not_to_contain_text('Fixture')
    if tour:
        referral='--referral' in sys.argv
        if referral: p.locator('[data-sample-mode]').select_option('13')
        p.locator('[data-sample-details]').click()
        p.locator('[data-auto-sample]').click()
        expect(p.locator('[data-sample-plan]')).to_be_hidden()
        stops=['P404','P203','P303','P101','P303','P102'] if referral else ['P404','P203','P204','P303','P101','P202','P101','P405']
        for stop in stops:
            expect(view).to_have_attribute('data-room',stop.lower(),timeout=115000)
            expect(auto).to_have_attribute('data-automation','wait',timeout=115000)
            print('arrived',stop)
        expect(auto).to_contain_text('Finished',timeout=9000)
    else:
        board.get_by_role('button',name='Pause').click()
        expect(board.get_by_role('list')).to_be_visible()
        board.get_by_role('button',name='Resume').click()
        p.locator('[data-map-settings]').click()
        p.locator('[data-manual-toggle]').click()
        expect(p.locator('[data-manual]')).to_be_visible()
        assert p.locator('[data-manual] tr').count()>=9
        p.keyboard.press('Escape')
        p.locator('[aria-controls="clinic3d-journey-steps"]').click()
        modes=p.locator('[data-sample-mode]')
        expect(modes.locator('option')).to_have_count(16)
        steps=p.locator('#clinic3d-journey-steps li')
        details=p.locator('[data-sample-details]')
        plan=p.locator('[data-sample-plan]')
        original_counts=[8,4,6,5]
        for choice in range(16):
            modes.select_option(str(choice))
            expect(modes).to_have_value(str(choice))
            expect(auto).to_have_attribute('data-automation','off')
            if choice<len(original_counts):
                expect(steps).to_have_count(original_counts[choice])
                chain=expect(p.locator('#clinic3d-journey-steps'))
                if choice in (0,3): chain.to_contain_text('P405')
                else: chain.not_to_contain_text('P405')
            codes=steps.locator('button > span:first-child').all_inner_texts()
            assert codes and len(codes)==steps.count() and all(codes), (choice,codes)
            expect(plan).to_be_hidden()
            details.click()
            expect(plan).to_be_visible()
            rows=plan.locator('li')
            expect(rows).to_have_count(len(codes))
            expect(rows).to_contain_text(codes,use_inner_text=True)
            expect(auto).to_have_attribute('data-automation','off')
            details.click()
            expect(plan).to_be_hidden()
            expect(auto).to_have_attribute('data-automation','off')
        modes.select_option('0')
        p.locator('[aria-controls="clinic3d-journey-steps"]').click()
        p.locator('[data-auto-patient]').click()
        expect(auto).to_have_attribute('data-automation','wait',timeout=30000)
        phase='awaiting_assignment'
        p.evaluate('window.dispatchEvent(new Event("online"))')
        expect(auto).to_have_attribute('data-automation','pending')
        phase='waiting'
        room='P101'
        p.evaluate('window.dispatchEvent(new CustomEvent("ql:room-moved",{detail:{visit:7,target:"P101"}}))')
        expect(auto).to_have_attribute('data-automation','confirm')
        expect(view).to_have_attribute('data-room','p404')
        p.locator('[data-confirm-room]').click()
        expect(view).to_have_attribute('data-room','p101')
        expect(auto).to_have_attribute('data-automation','moving')
        print('ticker, manual, wait and confirmation OK')
        for phase,room,code in [('care',None,'p202'),('waiting',None,'p303'),('called','P101','p101'),('care',None,'p205'),('waiting','P101','p101'),('pending',None,'p405')]:
            p.evaluate('window.dispatchEvent(new Event("online"))')
            expect(view).to_have_attribute('data-room',code,timeout=25000)
            expect(auto).to_have_attribute('data-automation','moving')
            print(phase,code)
            if phase=='care': target='p205'
        phase='dispensed'
        p.evaluate('window.dispatchEvent(new Event("online"))')
        expect(auto).to_contain_text('Finished',timeout=25000)
        expect(auto).to_have_attribute('data-automation','off')
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
        print('verified end')
        phase='awaiting_assignment'
        room=None
        p.reload(wait_until='domcontentloaded')
        expect(p.locator('[data-auto-patient]')).to_contain_text('P203', timeout=20000)
        p.locator('[data-auto-patient]').click()
        expect(view).to_have_attribute('data-room','p203')
        for phase,room in [('waiting',None),('called','P102'),('consulting','P102')]:
            p.evaluate('window.dispatchEvent(new Event("online"))')
            expect(view).to_have_attribute('data-room',(room or 'P303').lower())
            if phase=='consulting': expect(auto).to_contain_text('Consultation in progress')
        phase='no-rx'
        p.evaluate('window.dispatchEvent(new Event("online"))')
        expect(auto).to_contain_text('Finished')
        expect(view).to_have_attribute('data-room','p102')
        print('desk, lounge, clinic, no prescription OK')
    assert not errors,errors
    b.close()
