"""Run with BASE_URL. No patient data or mutations."""
import os
import sys
from playwright.sync_api import sync_playwright, expect

base = sys.argv[1].rstrip('/')
with sync_playwright() as pw:
    browser = pw.chromium.launch(args=['--enable-unsafe-swiftshader'])
    for path in ('/clinic-2d', '/clinic-2d/classic'):
        for width in (320, 1280):
            page = browser.new_page(viewport={'width': width, 'height': 640 if width == 320 else 840},
                                    has_touch=width == 320, service_workers='block')
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.add_init_script("localStorage.setItem('queueless.locale','vi')")
            page.goto(base + path + '?room=p102', wait_until='domcontentloaded')
            trigger = page.locator('header button[aria-controls="clinic-room-list"]')
            expect(trigger).to_have_text('Danh sách phòng', timeout=15000)
            assert trigger.bounding_box()['y'] < 250
            trigger.click()
            modal = page.locator('#clinic-room-list')
            expect(modal).to_be_visible()
            expect(modal.locator('li')).to_have_count(48)
            assert modal.locator('select').evaluate_all('els => els.length === 2 && els.every(e=>e.clientWidth > 110)')
            expect(modal.get_by_role('checkbox')).to_be_in_viewport()
            assert modal.evaluate('e=>e.scrollWidth<=e.clientWidth')
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
            if folder := os.getenv('JCODE_SCRATCH_DIR'):
                page.screenshot(path=f'{folder}/dir{width}.png')
            page.keyboard.press('Escape')
            expect(trigger).to_be_focused()
            trigger.click()
            field = modal.get_by_role('searchbox')
            field.fill('xxxxxx')
            expect(modal.locator('li')).to_have_count(0)
            field.fill('P105')
            expect(modal.locator('li')).to_have_count(1)
            field.press('Enter')
            expect(modal).to_be_hidden()
            page.wait_for_url('**/*room=p105*', timeout=5000)
            assert not errors, errors
            print('PASS', path, width)
            page.close()
    browser.close()
