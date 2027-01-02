"""Browser regression: optional languages, persistence, cross-tab sync. Local export only."""
import sys
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

base = sys.argv[1].rstrip('/')
assert urlsplit(base).hostname in ('localhost', '127.0.0.1')
with sync_playwright() as pw:
    browser = pw.chromium.launch()
    ctx = browser.new_context()
    ctx.route('**/*', lambda r: r.continue_() if r.request.url.startswith(base + '/') else r.abort())
    p = ctx.new_page()
    errors = []
    p.on('pageerror', lambda error: errors.append(str(error)))
    p.goto(base + '/')
    picker = p.locator('select:has(option[value="zh"])').first
    html = p.locator('html')
    titles = set()
    for lang in ['vi', 'hi', 'es', 'fr', 'zh', 'en']:
        picker.select_option(lang)
        expect(html).to_have_attribute('lang', lang)
        expect(picker).to_have_value(lang)
        titles.add(p.locator('h1').first.inner_text())
    assert len(titles) == 6, titles
    assert p.evaluate('''async () => (await document.fonts.load('600 16px Geist', 'Đặt lượt khám')).length > 0''')
    other = ctx.new_page()
    other.goto(base + '/sections')
    picker.select_option('fr')
    expect(other.locator('html')).to_have_attribute('lang', 'fr')
    p.reload()
    expect(html).to_have_attribute('lang', 'fr')
    assert not errors, errors
    print('PASS 6 locales, cross-tab and reload')
    browser.close()
