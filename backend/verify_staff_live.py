"""Manual MFA smoke test. Run with --help. Never imports application settings."""
import argparse
import http.client
import json
import re
import warnings
from getpass import GetPassWarning, getpass
from urllib.parse import urlsplit


def endpoint(value):
    try:
        url = urlsplit(value)
        local = url.hostname in ('localhost', '127.0.0.1', '::1')
        if (not url.hostname or url.port == 0 or url.username is not None
                or any(c in value for c in '?#\\') or not value.isprintable()
                or ' ' in value or (url.scheme != 'https' and not (local and url.scheme == 'http'))):
            raise ValueError
        return url
    except ValueError:
        raise argparse.ArgumentTypeError('Cần HTTPS (HTTP chỉ cho localhost), không kèm thông tin đăng nhập/query.') from None


def request(url, path, payload=None, token=None):
    # No redirects, retries, proxy credentials or response bodies in diagnostics.
    transport = http.client.HTTPSConnection if url.scheme == 'https' else http.client.HTTPConnection
    conn = transport(url.hostname, url.port, timeout=20)
    try:
        headers = {'Accept': 'application/json'}
        body = None
        if payload is not None:
            headers['Content-Type'] = 'application/json'
            body = json.dumps(payload)
        if token:
            headers['Authorization'] = 'Bearer ' + token
        conn.request('POST' if body else 'GET', url.path.rstrip('/') + path, body, headers)
        response = conn.getresponse()
        if response.status != (202 if path == '/auth/staff-login' else 200):
            raise ValueError
        result = json.loads(response.read(65536))
        if not isinstance(result, dict):
            raise ValueError
        return result
    finally:
        conn.close()


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('base_url', type=endpoint)
    parser.add_argument('--portal', required=True, choices=['staff', 'admin', 'hospital'])
    parser.add_argument('--method', required=True, choices=['sms', 'totp'])
    args = parser.parse_args(argv)
    stage = 'xác nhận'
    try:
        if input('Một lần đăng nhập có thể gửi 1 SMS và 1 email thật. Gõ SEND để tiếp tục: ') != 'SEND':
            return 1
        with warnings.catch_warnings():
            warnings.simplefilter('error', GetPassWarning)
            stage = 'mã và PIN'
            code = getpass('Mã nhân viên: ').strip().upper()
            pin = getpass('PIN: ')
            if not 4 <= len(code) <= 40 or not re.fullmatch('[0-9]{4,8}', pin):
                raise ValueError
            stage = 'staff-login / MFA'
            challenge = request(args.base_url, '/auth/staff-login', {
                'portal': args.portal, 'employee_code': code, 'pin': pin})
            if challenge.get('firebase'):
                print('Firebase SMS yêu cầu reCAPTCHA. Hãy kiểm tra bằng giao diện web, không dùng CLI.')
                return 1
            key = challenge.get('challenge_id')
            if (challenge.get('method') != args.method or 'access_token' in challenge
                    or not re.fullmatch('[0-9a-f]{64}', key)):
                raise ValueError
            stage = 'OTP'
            otp = getpass('OTP: ')
            if not re.fullmatch('[0-9]{6}', otp):
                raise ValueError
        stage = 'staff-verify / JWT'
        session = request(args.base_url, '/auth/staff-verify', {
            'portal': args.portal, 'challenge_id': key, 'otp': otp})
        token = session.get('access_token')
        if (session.get('role') != args.portal or session.get('employee_code') != code
                or session.get('token_type') != 'bearer'
                or not re.fullmatch(r'[\w-]+(?:\.[\w-]+){2}', token, re.ASCII)):
            raise ValueError
        stage = 'map-access'
        access = request(args.base_url, '/auth/map-access', token=token)
        if (access.get('role') != args.portal or access.get('key_id') != code
                or not isinstance(access.get('effective_rooms'), list)):
            raise ValueError
        stage = 'email chưa được xác nhận'
        if input('Đã kiểm tra hộp thư và nhận đúng email cảnh báo lần này? Gõ RECEIVED: ') != 'RECEIVED':
            raise ValueError
    except (Exception, KeyboardInterrupt):
        print('FAIL:', stage)
        return 1
    print('PASS: MFA, JWT /auth/map-access, email do người dùng xác nhận.')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
