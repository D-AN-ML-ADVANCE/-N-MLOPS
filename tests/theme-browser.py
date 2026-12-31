"""Offline static export smoke. THEME_EXPORT points at the Next out/ directory."""
import os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

root = Path(os.environ.get('THEME_EXPORT', 'frontend/out')).resolve()
origin = 'http://127.0.0.1:8842'
files = list(root.rglob('*.html'))
assert files and all('data-session-bar' in f.read_text() and 'ql.theme' in f.read_text() for f in files)
print('Static theme shell:', len(files))


def serve(route):
    url = urlparse(route.request.url)
    file = (root / (url.path.lstrip('/') or 'index.html')).resolve()
    if file.suffix == '':
        file = file.with_suffix('.html')
    if url.netloc != '127.0.0.1:8842' or root not in file.parents or not file.is_file():
        return route.abort()
    route.fulfill(path=file)


def check(page, theme):
    expect(page.locator('html')).to_have_css('color-scheme', theme)
    color = 'rgb(11, 18, 32)' if theme == 'dark' else 'rgb(246, 249, 252)'
    expect(page.locator('body')).to_have_css('background-color', color)


with sync_playwright() as p:
    browser = p.chromium.launch()
    for width in (390, 1280):
        context = browser.new_context(viewport={'width': width, 'height': 844}, color_scheme='dark')
        context.route('**/*', serve)
        a, b = context.new_page(), context.new_page()
        a.goto(origin+'/sections')
        b.goto(origin+'/verify')
        picker = a.locator('[data-session-bar] select').first
        check(a, 'dark')
        a.emulate_media(color_scheme='light')
        check(a, 'light')
        picker.select_option('light')
        check(b, 'light')
        a.emulate_media(color_scheme='dark')
        check(a, 'light')
        picker.select_option('dark')
        check(b, 'dark')
        b.reload()
        expect(b.locator('[data-session-bar] select').first).to_have_value('dark')
        for path in ('login/patient', 'login/staff', 'login/hospital', 'login/admin', 'register', 'check-token', 'privacy', 'clinic-2d/classic'):
            b.goto(origin+'/'+path)
            check(b, 'dark')
            expect(b.locator('[data-session-bar] select').first).to_be_visible()
        picker.select_option('system')
        a.emulate_media(color_scheme='light')
        check(a, 'light')
        check(b, 'dark')
        context.close()
        print('PASS', width)
    browser.close()
