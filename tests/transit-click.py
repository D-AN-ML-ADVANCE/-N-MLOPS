"""Run with BASE_URL [width]. Tap or click the lift and stairs directly."""
import os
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
    p.route('**/opds', lambda r: r.fulfill(json=[], headers={'Access-Control-Allow-Origin': '*'}))
    p.goto(base + '/clinic-2d?room=p102', wait_until='domcontentloaded')
    p.locator('.clinic-stage canvas').wait_for()
    p.get_by_role('button', name='Walk', exact=True).click()
    view = p.locator('[data-look]')
    for _ in range(2):
        p.locator('button[data-speed]').click()
    expect(p.locator('button[data-speed]')).to_have_attribute('data-speed', '5')
    p.locator('[data-transit="0"]').click()
    expect(view).to_have_attribute('data-near', '0', timeout=100000)
    expect(view).to_have_attribute('data-guide', 'idle', timeout=15000)

    canvas = view.locator('canvas').first
    picker = p.locator('dialog[data-floor-picker]')

    def open_picker(method, fraction):
        expect(picker).to_be_hidden()
        box = canvas.bounding_box()
        assert box, 'Walk canvas is not visible'
        activate = canvas.tap if width < 500 else canvas.click
        activate(position=dict(x=box['width'] * fraction, y=box['height'] / 2))
        expect(picker).to_be_visible()
        expect(picker).to_have_attribute('data-method', method)
        if os.getenv('JCODE_SCRATCH_DIR'):
            picker.screenshot(path=f"{os.environ['JCODE_SCRATCH_DIR']}/{method}{width}.png")
        print(method, 'direct hit')

    open_picker('lift', 0.30)
    p.keyboard.press('Escape')
    open_picker('stairs', 0.70)
    picker.locator('[data-to-level="2"]').click()
    expect(view).to_have_attribute('data-floor', '2', timeout=12000)
    def room(code, public=True):
        p.locator('[data-directory]').select_option(code)
        p.locator('[data-go-ward]').click()
        expect(view).to_have_attribute('data-at',code,timeout=95000)
        expect(view).to_have_attribute('data-guide','idle',timeout=20000)
        expect(view).to_have_attribute('data-zone','')
        if public:
            p.locator('[data-ward-open]').click()
            p.locator('[data-ward-enter]').click(timeout=20000)
            expect(view).to_have_attribute('data-zone',code,timeout=30000)
            expect(view).to_have_attribute('data-guide','idle',timeout=20000)
            for item in {'B08':['book'],'B12':['computer','bed'],'C08':['window']}[code]:
                for _ in range(2):
                    p.locator(f'[data-ward-item="{item}"]').click()
                    p.locator(f'[data-ward-toggle="{item}"]').click()
                    if item=='bed':
                        expect(view).to_have_attribute('data-resting','true' if _==0 else 'false')
                    else:
                        p.keyboard.press('Escape')
                print(code,item,'toggled twice')
        else:
            expect(p.locator('[data-ward-seat]')).to_have_count(7)
            p.locator('[data-ward-open]').click()
            expect(p.locator('[data-door-card]')).to_be_visible()
            p.keyboard.press('Escape')
            expect(view).to_have_attribute('data-unlocked','')
        expect(view).to_have_attribute('data-zone', code if public else '')
        assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
        if os.getenv('JCODE_SCRATCH_DIR'):
            view.screenshot(path=f"{os.environ['JCODE_SCRATCH_DIR']}/{code}{width}.jpg")
        print(code, 'inside' if public else 'outside')
        if public:
            p.locator('[data-ward-enter]').click()
            expect(view).to_have_attribute('data-zone','',timeout=30000)
            expect(view).to_have_attribute('data-guide','idle',timeout=20000)
    room('B01',False)
    room('B06',False)
    room('B08')
    room('B12')
    p.locator('[data-transit="0"]').click()
    expect(view).to_have_attribute('data-near','0',timeout=110000)
    p.locator('[data-to-level="3"]').click()
    expect(view).to_have_attribute('data-floor','3',timeout=12000)
    room('C05',False)
    room('C07',False)
    room('C08')
    assert not errors, errors
    browser.close()
