"""Local Playwright. Verify anonymous deep links without contacting external services."""
from playwright.sync_api import expect, sync_playwright

BASE = 'http://127.0.0.1:8794'
GUARDS = {'admin': 'admin', 'admin/rooms': 'admin', 'hospital': 'hospital',
          'doctor': 'staff', 'doctor/room': 'staff', 'reception': 'staff', 'reception/twin': 'staff'}


def local(route):
    req = route.request
    if req.url.startswith(BASE + '/') and req.method == 'GET' and not req.url.startswith(BASE + '/api/'):
        return route.continue_()
    route.abort()


with sync_playwright() as pw:
    browser = pw.chromium.launch()
    page = browser.new_page(viewport={'width': 390, 'height': 844}, service_workers='block')
    page.route('**/*', local)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    for path in [*GUARDS, 'register', 'queue/active', 'sections', 'privacy', 'journey', 'opds']:
        response = page.goto(BASE + '/' + path, wait_until='domcontentloaded')
        assert response and response.ok, path
        if path in GUARDS:
            expect(page).to_have_url(BASE + '/login/' + GUARDS[path], timeout=15000)
            expect(page.locator('#employee-code')).to_be_editable()
        elif path == 'register':
            expect(page).to_have_url(BASE + '/verify', timeout=15000)
            expect(page.get_by_role('button', name='Retry')).to_be_visible()
        elif path == 'queue/active':
            expect(page.locator('main a[href="/verify"]').first).to_be_visible()
        else:
            expect(page.locator('main h1')).to_be_visible()
            expect(page).to_have_url(BASE + '/' + path)
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), path
        print('PASS', path)
    assert not errors, errors
    browser.close()
