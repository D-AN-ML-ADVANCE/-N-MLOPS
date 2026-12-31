"""python tests/environment-browser.py BASE_URL [--live]"""
import os, sys, time
from pathlib import Path
from io import BytesIO
from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright, expect

base = sys.argv[1].rstrip('/')
with sync_playwright() as pw:
    b = pw.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    for width in (390,1280):
        p=b.new_page(viewport=dict(width=width,height=940),has_touch=width<500,is_mobile=width<500)
        errors=[]
        p.on('pageerror',lambda e: errors.append(str(e)))
        p.on('console',lambda m: errors.append(m.text[:300]) if 'Shader Error' in m.text else None)
        p.route('**/opds',lambda r:r.fulfill(json=[],headers={'Access-Control-Allow-Origin':'*'}))
        p.add_init_script("localStorage.setItem('queueless.region','VN')")
        def access(route):
            grant = dict(role='member', key_id='MB-TEST', effective_rooms=['P702'], default_rooms=[])
            data = grant if route.request.url.endswith('/auth/map-access') else []
            route.fulfill(json=data, headers={'Access-Control-Allow-Origin':'*', 'Access-Control-Allow-Headers':'authorization,content-type'})
        p.route('**/*.onrender.com/**', access)
        p.add_init_script("localStorage.setItem('queueless.patient',JSON.stringify({phone:'9876543210',token:'fixture'}))")
        code=1
        def fixture(r):
            if code<0: return r.abort()
            r.fulfill(json={'current':dict(weather_code=code,is_day=int(code==1),temperature_2m=26,time=int(time.time()))},headers={'Access-Control-Allow-Origin':'*'})
        if '--live' not in sys.argv: p.route('https://api.open-meteo.com/**',fixture)
        p.goto(base+'/clinic-2d?room=p102',wait_until='domcontentloaded')
        city=p.locator('[data-city]')
        status=p.locator('[data-weather]')
        stage=p.locator('.clinic-stage')
        def shot(name):
            p.wait_for_timeout(1100)
            image=Image.open(BytesIO(stage.screenshot())).convert('RGB')
            image.thumbnail((640,520))
            if 'JCODE_SCRATCH_DIR' in os.environ: image.save(Path(os.environ['JCODE_SCRATCH_DIR'])/'r19'/f'{name}{width}.jpg',quality=90)
            return image
        stage.locator('canvas').wait_for()
        expect(city).to_have_value('VN')
        expect(status).to_contain_text('°C',timeout=12000)
        print(width,status.inner_text().replace('\n',' '))
        shell=p.locator('[data-exterior]')
        shell.click()
        expect(shell).to_have_attribute('aria-pressed','true')
        facade=shot('hospital')
        central=facade.crop((facade.width//5,facade.height//3,4*facade.width//5,2*facade.height//3))
        assert len(set(central.convert('L').tobytes())) > 45, 'camera inside roof'
        if '--live' not in sys.argv:
            for code,place,kind in [(61,'HN','rain'),(71,'CA','snow'),(45,'GB','fog'),(95,'DN','storm'),(3,'HP','cloud'),(-1,'CT','failed')]:
                city.select_option(place)
                expect(status).to_have_attribute('data-weather',kind)
                if code==61: shot('night')
            code=1
            status.get_by_role('button').click()
            expect(status).to_have_attribute('data-weather','clear')
        p.locator('[data-shutter]').click()
        expect(p.locator('[data-look]')).to_have_attribute('data-room','p702')
        closed=shot('closed')
        p.get_by_role('button',name='Open door',exact=True).click()
        p.locator('[data-scan-card]').click()
        expect(p.locator('[data-look]')).to_have_attribute('data-clear','p702',timeout=45000)
        opened=shot('opened')
        diff=ImageChops.difference(closed,opened)
        assert diff.crop((diff.width//3,diff.height//3,2*diff.width//3,2*diff.height//3)).getbbox(), 'static shutter'
        p.get_by_role('button',name='Close door',exact=True).click()
        city.select_option('off')
        expect(status).to_have_count(0)
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
        assert not errors,errors
        print(width,'building, weather, shutter OK')
        p.close()
    b.close()
