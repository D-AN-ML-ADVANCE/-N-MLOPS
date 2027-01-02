"""Run with ~/.jcode/scratch/usertest/venv/bin/python tests/verify-browser.py PORT."""
import argparse
import re
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

PHONE = '9876543210'
TOKEN = 'mock-patient-token'
SEND = 'request-otp'
VERIFY = 'verify-otp'
SENT = (200, {'message': 'OTP sent', 'delivery': 'sms', 'expires_in_seconds': 300, 'dev_code': None})
SHOTS = Path.home() / '.jcode/scratch/usertest/verify-browser'


def paste(field, text):
    field.focus()
    field.page.evaluate('text => navigator.clipboard.writeText(text)', text)
    field.press('Control+v')


def burst(field):
    field.evaluate('el => { for (let i = 0; i < 3; i++) el.form.requestSubmit() }')


def run(context, origin, case, locale):
    calls = []
    reply = SENT
    probes = []
    options = {'debug': False, 'prefixes': ['+91', '+84']}
    if case == 'trial-restricted':
        options['sms_trial'] = True
        reply = (503, {'detail': 'SMS_TRIAL_RESTRICTED'})
    if case in ('sms-firebase', 'firebase-only', 'trial-restricted'):
        options['firebase'] = {'prefixes': ['+91'], 'apiKey': 'mock', 'projectId': 'mock',
                               'authDomain': 'mock.invalid', 'appId': 'mock'}
        if case == 'firebase-only':
            options['prefixes'] = []

    def intercept(route):
        req = route.request
        path = urlsplit(req.url).path.rstrip('/')
        if path.endswith('/auth/otp-options') and req.method == 'GET':
            probes.append(req.url)
            if case == 'probe-retry' and len(probes) == 1:
                return route.abort('internetdisconnected')
            return route.fulfill(json=options,
                                 headers={'Access-Control-Allow-Origin': origin})
        if path.endswith(('/auth/request-otp', '/auth/verify-otp')) and req.method == 'POST':
            calls.append((path.split('/')[-1], req.post_data_json))
            status, body = reply
            if not status:
                return route.abort('internetdisconnected')
            return route.fulfill(status=status, json=body, headers={'Access-Control-Allow-Origin': origin})
        if req.method == 'GET' and req.url.startswith(origin + '/') and not path.startswith('/api/'):
            return route.continue_()
        return route.abort()

    context.route('**/*', intercept)
    context.add_init_script(f"localStorage.setItem('queueless.locale', '{locale}')")
    page = context.new_page()
    page.set_default_timeout(5000)
    page.goto(origin + '/verify?department=dental', wait_until='domcontentloaded')
    country = page.locator('select:has(option[value=VN])')
    phone = page.locator('#phone')
    otp = page.locator('#otp')
    alert = page.locator('main [role=alert]')
    submit = page.locator('main form button[type=submit]')

    def session():
        return page.evaluate("JSON.parse(localStorage.getItem('queueless.patient'))")

    def shot(name):
        page.screenshot(path=SHOTS / f'{name}.png', full_page=True)

    if case == 'probe-retry':
        expect(page.get_by_role('status').filter(has_text='SMS')).to_be_visible()
        expect(phone).to_have_count(0)
        expect(submit).to_have_count(0)
        page.get_by_role('button', name='Retry').click()
        expect(phone).to_be_visible()
        assert len(probes) == 2 and not calls
        country.select_option('FR')
        expect(phone).to_have_count(0)
        expect(page.locator('a[href*="room=p203"]')).to_be_visible()
        assert all(url.endswith('/auth/otp-options') for url in probes)
        return
    expect(phone).to_be_visible()
    expect(country).to_have_value('IN')
    if case == 'trial-restricted':
        phone.fill(PHONE)
        expect(page.get_by_text('Infobip trial SMS', exact=False)).to_be_visible()
        with page.expect_response('**/auth/request-otp'):
            submit.click()
        expect(submit).to_be_enabled()
        firebase = page.locator('input[name=channel][value=firebase]')
        expect(firebase).not_to_be_checked()
        firebase.check()
        expect(submit).to_be_enabled()
        assert calls == [(SEND, {'phone': PHONE})], calls
        return
    if case in ('sms-firebase', 'firebase-only'):
        sms = page.locator('input[name=channel][value=sms]')
        firebase = page.locator('input[name=channel][value=firebase]')

        def expect_default():
            expect(firebase).not_to_be_checked()
            if case == 'sms-firebase':
                expect(sms).to_be_checked()
                expect(submit).to_be_enabled()
            else:
                expect(sms).to_have_count(0)
                expect(submit).to_be_disabled()

        expect(firebase).to_be_visible()
        expect_default()
        phone.fill(PHONE)
        expect_default()
        firebase.check()
        expect(firebase).to_be_checked()
        expect(submit).to_be_enabled()
        phone.fill('9876543211')
        expect_default()
        assert not calls, calls
        return
    if case in ('country', 'prefix'):
        region = page.evaluate("localStorage.getItem('queueless.region')")
        expect(page.locator('html')).to_have_attribute('lang', locale)
        if case == 'prefix':
            paste(phone, '+84 912 345 678')
        else:
            country.select_option('VN')
        expect(country).to_have_value('VN')
        expect(phone).to_be_visible()
        expect(submit).to_be_enabled()
        if case == 'country':
            phone.fill('0912 345 678')
        link = page.locator('main a[href]').filter(has_text=re.compile('P203', re.I)).first
        expect(link).to_be_visible()
        expect(link).to_have_attribute('href', '/clinic-2d?room=p203')
        link.click(trial=True)
        shot(f'{case}-{locale}')
        assert page.evaluate("localStorage.getItem('queueless.region')") == region
        assert not calls, calls
        burst(phone)
        expect(otp).to_be_visible()
        expect(page.locator('main')).to_contain_text('+84')
        expect(page.locator('main')).not_to_contain_text('912345678')
        assert calls == [(SEND, {'phone': '+84912345678'})], calls
        return

    if case == 'rate':
        reply = (429, {'detail': 'private server detail'})
    elif case == 'offline':
        reply = (0, None)
    elif case == 'bad-send':
        reply = (200, {})
    elif case == 'legacy-send':
        reply = (200, {'expires_in_seconds': 300, 'dev_code': None})
    elif case == 'no-sms':
        reply = (503, {'detail': 'unavailable'})
    phone.fill('+91 98765 43210')
    burst(phone)
    expected = [(SEND, {'phone': PHONE})]
    if case in ('rate', 'offline', 'bad-send', 'legacy-send', 'no-sms'):
        expect(alert).to_be_visible()
        expect(phone).to_be_visible()
        expect(otp).to_be_hidden()
        assert calls == expected and session() is None, calls
        if case == 'rate':
            expect(alert).to_contain_text('Too many attempts')
            expect(alert).not_to_contain_text('private server detail')
            return
        if case in ('bad-send', 'legacy-send', 'no-sms'):
            expect(alert).to_contain_text('SMS')
            return
        reply = SENT
        alert.get_by_role('button').click()
        expected.append((SEND, {'phone': PHONE}))
    expect(otp).to_be_visible()
    assert calls == expected, calls
    if case == 'offline':
        return
    if case == 'resend':
        expect(page.locator('main')).not_to_contain_text(PHONE)
        otp.fill('123')
        page.clock.install()
        page.clock.fast_forward(31000)
        page.get_by_role('button', name=re.compile('Resend', re.I)).click()
        expect(otp).to_have_value('')
        assert calls == expected * 2, calls
        return
    if case == 'valid':
        reply = (200, {'patient_token': TOKEN, 'verified': True, 'phone': PHONE})
    elif case == 'bad-token':
        reply = (200, {'patient_token': '   ', 'verified': True, 'phone': PHONE})
    elif case == 'wrong-phone':
        reply = (200, {'patient_token': TOKEN, 'verified': True, 'phone': '0000000000'})
    elif case == 'missing-token':
        reply = (200, {})
    else:
        reply = (400, {'detail': 'wrong'})
    code = '000000' if case == 'wrong' else '123456'
    if case == 'paste':
        paste(otp, '123 456')
        expect(otp).to_have_value(code)
        return
    otp.fill(code)
    burst(otp)
    expected.append((VERIFY, {'phone': PHONE, 'code': code}))
    if case == 'valid':
        expect(page).to_have_url(re.compile(r'/register/?\?department=dental$'))
        assert session() == {'phone': PHONE, 'token': TOKEN}
    else:
        expect(alert).to_be_visible()
        expect(otp).to_be_visible()
        assert session() is None
        if case == 'wrong':
            expect(alert).to_contain_text('Verification failed')
            shot('wrong-code')
            page.get_by_role('button', name='Change Mobile Number').click()
            expect(phone).to_be_focused()
            expect(otp).to_be_hidden()
    assert calls == expected, calls


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('port', type=int)
    origin = f'http://127.0.0.1:{parser.parse_args().port}'
    cases = [(case, 'en') for case in ('wrong', 'valid', 'rate', 'offline', 'paste',
                                        'bad-send', 'missing-token', 'bad-token', 'wrong-phone', 'resend', 'legacy-send', 'no-sms', 'probe-retry',
                                        'sms-firebase', 'firebase-only', 'trial-restricted')]
    cases += [('country', lang) for lang in ('en', 'hi', 'vi', 'es', 'zh', 'fr')]
    cases.append(('prefix', 'vi'))
    failures = []
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        for case, locale in cases:
            context = browser.new_context(service_workers='block', viewport={'width': 390, 'height': 844},
                                          permissions=['clipboard-read', 'clipboard-write'])
            try:
                run(context, origin, case, locale)
                print('PASS', case, locale, flush=True)
            except Exception as exc:
                failures.append(f'{case}/{locale}')
                print('FAIL', case, locale, str(exc)[:450], flush=True)
                if context.pages:
                    context.pages[0].screenshot(path=SHOTS / f'failed-{case}-{locale}.png')
            finally:
                context.close()
        browser.close()
    if failures:
        raise SystemExit('Failed: ' + ', '.join(failures))


if __name__ == '__main__':
    main()
