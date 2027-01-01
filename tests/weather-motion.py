"""Local Chromium regression: python tests/weather-motion.py http://127.0.0.1:18980"""
import sys
import time
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

base = sys.argv[1].rstrip('/')
assert urlsplit(base).hostname == '127.0.0.1'


def fixture(route):
    url = route.request.url
    if url.startswith(base + '/') and not url.startswith(base + '/api/'):
        return route.continue_()
    data = []
    if url.startswith('https://api.open-meteo.com/'):
        now = int(time.time())
        data = dict(current=dict(time=now, temperature_2m=21, is_day=1, weather_code=63),
                    hourly=dict(time=[now+3600, now+7200, now+10800], temperature_2m=[15, -3, 22],
                                is_day=[0, 1, 1], weather_code=[95, 71, 0]))
    route.fulfill(json=data, headers={'Access-Control-Allow-Origin': '*'})


# Count changes to actual GPU inputs, not just rerenders of the DOM or camera.
probe = '''
const gl = WebGL2RenderingContext.prototype, names = new WeakMap();
const get = gl.getUniformLocation;
gl.getUniformLocation = function(program, name) {
  const location = get.call(this, program, name);
  if (location) names.set(location, name);
  return location;
};
window.samples = {};
for (const key of ['uniform1f','uniform2f']) {
  const send = gl[key];
  gl[key] = function(loc, ...args) {
    const name = names.get(loc);
    if (['weatherSeconds','cloudOffset','leafWind'].includes(name)) {
      const values = window.samples[name] ??= [];
      if (values.at(-1) !== args[0]) values.push(args[0]);
    }
    return send.call(this, loc, ...args);
  };
}
'''


def motion(label):
    page.locator('.clinic-stage canvas').first.scroll_into_view_if_needed()
    page.evaluate('window.samples = {}')
    page.wait_for_function('(samples => (samples.weatherSeconds?.length ?? 0) >= 3 && (samples.cloudOffset?.length ?? 0) >= 3 && (samples.leafWind?.length ?? 0) >= 3)(window.samples)', timeout=15000)
    print(label, page.evaluate('Object.fromEntries(Object.entries(samples).map(([k,v]) => [k,v.length]))'), flush=True)


with sync_playwright() as pw:
    browser = pw.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader',
        '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    page = browser.new_page(viewport=dict(width=1280, height=900), locale='en-US',
                            reduced_motion='no-preference', service_workers='block')
    errors = []
    page.on('pageerror', lambda exc: errors.append(str(exc)))
    page.on('console', lambda msg: errors.append(msg.text) if 'Shader Error' in msg.text else None)
    page.route('**/*', fixture)
    page.route_web_socket('**/*', lambda ws: ws.close())
    page.add_init_script(probe)
    page.goto(base + '/clinic-2d?room=p203', wait_until='domcontentloaded')
    page.locator('[data-weather=rain]').wait_for()
    try:
        motion('overview rain')
        page.locator('[data-exterior]').click()
        motion('building rain')
        page.locator('[data-exterior]').click()
        page.get_by_role('button', name='QR kiosks', exact=True).click()
        page.locator('.clinic-minimap g').first.wait_for(state='attached')
        motion('walk rain')
        for kind in ['storm', 'snow', 'clear']:
            page.locator('[data-hour-slider]').press('ArrowRight')
            page.locator('[data-weather=' + kind + ']').wait_for()
            if kind != 'clear':
                motion('walk ' + kind)
        page.wait_for_timeout(600)
        page.evaluate('window.samples = {}')
        page.wait_for_timeout(800)
        assert not page.evaluate('window.samples'), 'weather continued in clear sky'
        page.emulate_media(reduced_motion='reduce')
        page.locator('[data-hour-slider]').press('Home')
        page.locator('[data-weather=rain]').wait_for()
        page.locator('.clinic-stage canvas').first.scroll_into_view_if_needed()
        page.wait_for_timeout(800)
        page.evaluate('window.samples = {}')
        page.wait_for_timeout(1000)
        assert not page.evaluate('window.samples'), 'motion continued under reduced motion'
        page.emulate_media(reduced_motion='no-preference')
        motion('resumed rain')
        assert not errors, errors
    finally:
        if errors:
            print(errors[:2])
        browser.close()
