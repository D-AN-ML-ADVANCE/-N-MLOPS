"""Run: python tests/clinic-stations.py BASE_URL. No visit writes or private data."""
from io import BytesIO
from pathlib import Path
import re
import subprocess
import sys
from PIL import Image
from playwright.sync_api import sync_playwright, expect

base = sys.argv[1].rstrip('/')
frontend = Path(__file__).resolve().parents[1] / 'frontend'


def decode(locator):
    image = Image.open(BytesIO(locator.screenshot())).convert('RGBA')
    return subprocess.check_output(['node', '-e', '''
const bytes = require('fs').readFileSync(0);
const qr = require('jsqr')(new Uint8ClampedArray(bytes), +process.argv[1], +process.argv[2]);
process.stdout.write(qr?.data ?? '');''', *map(str, image.size)], cwd=frontend, input=image.tobytes()).decode()


with sync_playwright() as pw:
    browser = pw.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader',
        '--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    p = browser.new_page(viewport=dict(width=1280, height=920), locale='en-US')
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    rows = []
    p.route('**/opds', lambda r: r.fulfill(json=rows, headers={'Access-Control-Allow-Origin':'*'})
            if r.request.resource_type == 'fetch' else r.continue_())
    stage = p.locator('.clinic-stage')
    canvas = stage.locator('canvas').first
    marker = stage.locator('.clinic-minimap g')
    dialog = p.locator('dialog[data-asset]')

    def button(name):
        return p.get_by_role('button', name=name, exact=True)

    def position():
        return float(re.search(r'translate[(][^ ]+ ([^)]*)', marker.get_attribute('transform')).group(1))

    view = stage.locator('[data-look]')
    p102 = base + '/clinic-2d?room=p102'
    p.goto(p102, wait_until='domcontentloaded')
    button('Go to door').click(timeout=90000)
    button('Open door').click()
    expect(p.locator('[data-door-card="P102"]')).to_be_visible()
    expect(p.locator('[data-scan-card]')).to_have_count(0)
    expect(view).to_have_attribute('data-clear', '')
    expect(view).to_have_attribute('data-room-permitted', 'false')
    print('P102 blocked without card')

    def member_api(route):
        data = dict(role='member', key_id='MB-TEST', effective_rooms=['P102'], default_rooms=[]) if route.request.url.endswith('/auth/map-access') else []
        route.fulfill(json=data, headers={'Access-Control-Allow-Origin':'*', 'Access-Control-Allow-Headers':'authorization,content-type'})

    p.route('**/*.onrender.com/**', member_api)
    p.evaluate("localStorage.setItem('queueless.patient',JSON.stringify({phone:'9876543210',token:'fixture'}))")
    p.goto(p102, wait_until='domcontentloaded')
    button('Go to door').click(timeout=90000)
    button('Open door').click()
    p.locator('[data-scan-card]').click()
    expect(view).to_have_attribute('data-clear', 'p102', timeout=45000)
    marker.wait_for(state='attached')
    stage.locator('[data-view-lock]').click()
    speed = stage.locator('[data-speed]')
    speed.click()
    speed.click()
    expect(speed).to_have_attribute('data-speed','5')
    stage.locator('[data-look]').focus()
    start = position()
    for key, sign in [('w', -1), ('s', 1)]:
        p.keyboard.down(key)
        try:
            p.wait_for_function('''([start,sign]) => {
              const y = document.querySelector('.clinic-minimap g').transform.baseVal[0].matrix.f;
              return sign * (y - start + 25) > 9;
            }''', arg=[start, sign], timeout=10000)
        finally:
            p.keyboard.up(key)
        print('5x crossing',key, start, position())

    p.evaluate("localStorage.removeItem('queueless.patient')")
    p.unroute('**/*.onrender.com/**', member_api)
    p.goto(base + '/clinic-2d?room=p203', wait_until='domcontentloaded')
    button('QR kiosks').click()
    stage.locator('[data-view-lock]').click()

    def hit(x,y):
        canvas.scroll_into_view_if_needed()
        p.wait_for_timeout(650)
        b = canvas.bounding_box()
        p.mouse.click(b['x'] + b['width'] * x, b['y'] + b['height'] * y)

    hit(.31,.76)
    expect(dialog).to_have_attribute('data-asset','ticket')
    assert decode(dialog.locator('figure svg')) == base + '/verify'
    print('Public kiosk QR decoded, no personal data')
    p.keyboard.press('Escape')
    button('Waiting hall').click()
    hit(.235,.46)
    status = dialog.get_by_role('status')
    expect(status).to_have_text('No numbers are being called')
    rows.append(dict(room='P102', code='cardiology', current_token=32, waiting=3, wait_minutes=24))
    p.context.set_offline(True)
    expect(status).to_have_text('Queue unavailable')
    p.context.set_offline(False)
    expect(status).to_have_text('Now calling')
    call = dialog.get_by_role('button', name=re.compile('P102.*32'))
    expect(call).to_be_visible()
    p.context.set_offline(True)
    expect(call).to_have_count(0)
    p.context.set_offline(False)
    call.click()
    expect(dialog).to_have_count(0)
    expect(p).to_have_url(re.compile('room=p102'))
    print('Fixture: empty, offline, live, stale removal, reconnect and P102 navigation OK')
    assert not errors, errors
    browser.close()
