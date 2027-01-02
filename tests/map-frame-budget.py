"""Local-only: python tests/map-frame-budget.py http://127.0.0.1:18970 [--baseline]"""
import sys
import time
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

base = sys.argv[1].rstrip('/')
assert urlsplit(base).hostname == '127.0.0.1'


def intercept(route):
    url = route.request.url
    if url.startswith(base + '/') and not url.startswith(base + '/api/'):
        return route.continue_()
    if url.startswith('https://api.open-meteo.com/'):
        return route.fulfill(json={'current': dict(time=int(time.time()), temperature_2m=26,
                               weather_code=63, is_day=1)}, headers={'Access-Control-Allow-Origin': '*'})
    route.fulfill(json=[], headers={'Access-Control-Allow-Origin': '*'})


def measure(browser, width):
    page = browser.new_page(viewport=dict(width=width, height=844), locale='en-US',
                            is_mobile=width < 500, has_touch=width < 500, service_workers='block')
    errors = []
    page.on('pageerror', lambda exc: errors.append(str(exc)))
    page.route('**/*', intercept)
    page.route_web_socket('**/*', lambda ws: ws.close())
    page.add_init_script('''
      window.clears = 0;
      const proto = WebGL2RenderingContext.prototype;
      const clear = proto.clear;
      proto.clear = function(mask) {
        if (this.canvas.closest?.('.clinic-stage') && (mask & this.COLOR_BUFFER_BIT)
          && !this.getParameter(this.DRAW_FRAMEBUFFER_BINDING)) window.clears++;
        return clear.call(this, mask);
      };
    ''')
    page.goto(base + '/clinic-2d?room=p203', wait_until='domcontentloaded')
    canvas = page.locator('.clinic-stage canvas').first
    canvas.wait_for(timeout=15000)
    page.get_by_role('button', name='QR kiosks', exact=True).click()
    canvas.scroll_into_view_if_needed()
    page.wait_for_timeout(2000)
    samples = []
    marker = page.locator('.clinic-minimap g').first
    marker.wait_for(state='attached')
    pose = marker.get_attribute('transform')
    assert pose
    cycles = 2 if '--repeat' in sys.argv else 1
    for hidden in [False] + [True, False] * cycles:
        # Move the actual canvas without changing its dimensions or unmounting it.
        canvas.evaluate("(el, hide) => el.style.transform = hide ? 'translateY(300vh)' : ''", hidden)
        page.wait_for_timeout(500)
        assert canvas.evaluate('el => el.getBoundingClientRect().top >= innerHeight') == hidden
        start = page.evaluate('window.clears')
        page.wait_for_timeout(1500)
        samples.append(page.evaluate('window.clears') - start)
    assert marker.get_attribute('transform') == pose, 'camera moved across suspension'
    assert page.locator('[data-testid="clinic3d-canvas-host"] canvas').count() == 1
    print(width, 'visible / offscreen / resumed, screen clears per 1.5s:', samples, errors, flush=True)
    page.close()
    assert not errors and all(value > 0 for value in samples[::2])
    if '--baseline' not in sys.argv:
        assert not any(samples[1::2])


with sync_playwright() as pw:
    browser = pw.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader',
        '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    for width in (390, 1280):
        measure(browser, width)
    browser.close()
