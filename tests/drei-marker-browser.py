"""Local static build + Chromium SwiftShader. Requires Playwright and Pillow."""
from io import BytesIO
import sys
import time
from urllib.parse import urlsplit

from PIL import Image
from playwright.sync_api import sync_playwright, expect

base = sys.argv[1].rstrip('/')
assert urlsplit(base).hostname in ('127.0.0.1', 'localhost')


def ring(view):
    # Check the mint annulus in CSS pixels, not DPR-dependent drawing buffer pixels.
    image = Image.open(BytesIO(view.screenshot(scale='css'))).convert('RGB')
    pixels = [(i % image.width, i // image.width) for i, (r,g,b) in enumerate(image.get_flattened_data() if hasattr(image, "get_flattened_data") else image.getdata())
              if abs(r-86) < 5 and abs(g-255) < 5 and abs(b-205) < 5]
    if not pixels:
        return 0, 0
    xs, ys = zip(*pixels)
    return max(xs)-min(xs)+1, max(ys)-min(ys)+1


def check_marker(view, visible, width):
    deadline = time.monotonic() + 10
    while True:
        size = ring(view)
        matches = all(15 <= value <= 19 for value in size) if visible else size == (0, 0)
        if matches:
            print(width, visible, size, flush=True)
            return
        assert time.monotonic() < deadline, (width, visible, size)


with sync_playwright() as pw:
    browser = pw.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    for width in (390, 1280):
        p = browser.new_page(viewport={'width':width,'height':900}, is_mobile=width<500, has_touch=width<500)
        p.set_default_timeout(45000)
        errors = []
        p.on('pageerror', lambda error: errors.append(str(error)))
        p.route('**/*',lambda r: r.continue_() if r.request.url.startswith(base+'/') else r.fulfill(json=[],headers={'Access-Control-Allow-Origin':'*'}))
        p.add_init_script("localStorage.setItem('ql.map.weather.city','off');localStorage.setItem('queueless.clinic.settings.v1',JSON.stringify({quality:'medium',density:0,shadows:false}))")
        p.goto(base+'/clinic-2d?room=p203', wait_until='domcontentloaded')
        p.locator('[data-interactions] summary').click()
        p.locator('[data-station=chair]').click()
        action = p.locator('[data-interact=seat_bank]')
        action.wait_for()
        view = p.locator('[data-look]')
        for index, visible in enumerate((True, False, True)):
            if index:
                p.locator('[data-map-settings]').click()
                hints = p.locator('input[name=hints]')
                hints.locator('xpath=ancestor::details/summary').click()
                hints.set_checked(visible)
                p.locator('[data-save-settings]').click()
                action.wait_for()
            check_marker(view, visible, width)
        p.locator('[data-sit]').click()
        expect(view).to_have_attribute('data-seated','true')
        check_marker(view, False, width)
        p.locator('[data-sit]').click()
        expect(view).to_have_attribute('data-seated','false')
        action.wait_for()
        check_marker(view, True, width)
        assert not errors, errors
        p.close()
    browser.close()
