"""Trusted IT console, not an employee self-service flow. Requires existing DB user."""
import argparse
import getpass
import hashlib
import hmac
import json
import os
import secrets
import time
import warnings

import pyotp
from email_validator import validate_email

import auth
import resend_mail
import staff_mfa as mfa
from database import SessionLocal
from models.user import PortalAccess, User
from verify_sdk import mobile_destination


def enroll(code, method, value, email, read):
    if os.environ.get('STAFF_MFA_STORE') != 'database':
        raise ValueError
    vault = mfa.vault()
    email = validate_email(email, check_deliverability=False, allow_smtputf8=False).normalized
    if method in ('sms', 'firebase'):
        if not value.startswith('+'):
            raise ValueError
        value = mobile_destination(value)
    with SessionLocal() as db:
        user = db.query(User).filter_by(employee_code=code, is_active=True).one()
        uid, role = user.id, user.role
        access = db.get(PortalAccess, uid)
        previous = access.revision if access else 0
    entry = {method: value, 'email': email, 'version': secrets.token_hex(16)}
    factor = mfa.parse_entries(code, role, {code: entry})
    proof = str(secrets.randbelow(900000) + 100000)
    start = time.monotonic()
    if not resend_mail.send(email, proof) or not hmac.compare_digest(read('Email OTP: '), proof):
        raise ValueError
    if time.monotonic() - start >= 300:
        raise ValueError
    if factor.method == 'sms':
        sms_code = str(secrets.randbelow(900000) + 100000)
        mfa.send_staff_sms(value, sms_code)
        if not hmac.compare_digest(read('SMS OTP: '), sms_code):
            raise ValueError
    elif factor.method == 'firebase':
        # IT binds an HR-verified number. Only the web SDK can do the reCAPTCHA step.
        if not value.startswith(tuple(mfa.firebase_phone.prefixes())):
            raise ValueError
    elif not pyotp.TOTP(value).verify(read('Authenticator OTP: ')):
        raise ValueError
    if time.monotonic() - start >= 300:
        raise ValueError
    sealed = vault.encrypt(json.dumps(dict(id=uid, code=code, role=role, entry=entry)).encode()).decode()
    channel = 'sms' if method == 'firebase' else method
    fingerprint = hmac.new(auth._SECRET.encode(), ('enroll:'+channel+':'+value).encode(), hashlib.sha256).hexdigest()
    with SessionLocal.begin() as db:
        db.query(User).filter_by(id=uid, employee_code=code, role=role, is_active=True).with_for_update().one()
        access = db.get(PortalAccess, uid, with_for_update=True)
        if (access.revision if access else 0) != previous:
            raise ValueError
        if access:
            access.revision += 1
        else:
            db.add(PortalAccess(user_id=uid, revision=1))
        db.merge(mfa.Enrollment(user_id=uid, sealed=sealed, fingerprint=fingerprint))
        db.query(mfa.Challenge).filter_by(user_id=uid).delete()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('method', choices=['totp', 'sms'])
    args = parser.parse_args()
    try:
        with warnings.catch_warnings():
            warnings.simplefilter('error', getpass.GetPassWarning)
            read = getpass.getpass
            code = read('Mã nhân viên: ').strip().upper()
            email = read('Email đã đối chiếu với nhân sự: ').strip()
            value = read('Số di động E.164: ' if args.method != 'totp' else 'Seed riêng từ kho bí mật (32 Base32): ').strip()
            if input('Đã xác minh danh tính trực tiếp, gửi email/SMS thật và thay MFA? Gõ ENROLL: ') != 'ENROLL':
                return 1
            enroll(code, args.method, value, email, read)
        if args.method == 'firebase':
            print('Số đã được gắn theo hồ sơ IT. Cần xác minh SMS trên web mỗi lần đăng nhập.')
    except (Exception, KeyboardInterrupt):
        print('Không cấp được MFA. Kiểm tra tài khoản, cấu hình, mã xác nhận và trạng thái dịch vụ.')
        return 1
    print('Đã cấp MFA và thu hồi các phiên cũ.')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
