"""Offline staff PIN rotation. Run: python rotate_staff_pin.py EMPLOYEE_CODE"""

import argparse
import getpass
import re
import sys
import warnings

from sqlalchemy.exc import SQLAlchemyError

from database import SessionLocal
from auth import hash_pin, verify_pin
from models.user import PortalAccess, User


def main(argv=None):
    parser = argparse.ArgumentParser(description='Đổi PIN và thu hồi phiên của một nhân viên.')
    parser.add_argument('employee_code')
    code = parser.parse_args(argv).employee_code.strip().upper()
    try:
        with warnings.catch_warnings():
            # Never allow getpass to fall back to visible input.
            warnings.simplefilter('error', getpass.GetPassWarning)
            pin = getpass.getpass('PIN mới (8 chữ số): ')
            if not re.fullmatch('[0-9]{8}', pin):
                print('PIN phải gồm đúng 8 chữ số 0-9.', file=sys.stderr)
                return 1
            if pin != getpass.getpass('Xác nhận PIN mới: '):
                print('PIN xác nhận không khớp.', file=sys.stderr)
                return 1
    except (getpass.GetPassWarning, EOFError, KeyboardInterrupt, OSError):
        print('Đã hủy nhập PIN.', file=sys.stderr)
        return 1

    try:
        with SessionLocal.begin() as db:
            user = db.query(User).filter_by(employee_code=code).with_for_update().one_or_none()
            if user is None:
                print('Không tìm thấy nhân viên.', file=sys.stderr)
                return 1
            if verify_pin(pin, user.pin_hash):
                print('PIN mới phải khác PIN hiện tại.', file=sys.stderr)
                return 1
            user.pin_hash = hash_pin(pin)
            grant = db.get(PortalAccess, user.id)
            if grant is None:
                db.add(PortalAccess(user_id=user.id, revision=1))
            else:
                grant.revision = PortalAccess.revision + 1
    except SQLAlchemyError:
        print('Không thể cập nhật cơ sở dữ liệu.', file=sys.stderr)
        return 1
    print('Đã đổi PIN và thu hồi phiên cũ.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
