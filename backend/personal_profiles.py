"""Private, account-level profile. Never edits clinical visits or access grants."""
import base64
import secrets
from contextlib import suppress
from datetime import date

import staff_mfa
from auth import require_patient_or_role
from cryptography.fernet import Fernet, InvalidToken
from database import Base, get_db
from domain.hospital_time import ict_today
from fastapi import APIRouter, Depends, HTTPException, Response
from models.user import User
from pg_otp import digest
from profile_photo import read_photo
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy import BigInteger, Column, Date, ForeignKey, Integer, LargeBinary, String
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, deferred

db_session = Depends(get_db)


router = APIRouter(prefix='/profile')
owner = Depends(require_patient_or_role('admin', 'hospital', 'staff'))


class PersonalProfile(Base):
    __tablename__ = 'personal_profiles'
    owner = Column(String(100), primary_key=True)
    user_id = Column(Integer, ForeignKey('users.id', ondelete='CASCADE'), unique=True)
    version = Column(BigInteger, nullable=False)
    display_name = Column(String(100), nullable=False, default='')
    address = Column(String(300), nullable=False, default='')
    birth_date = Column(Date)
    email_sealed = Column(LargeBinary)
    staff_mailbox = Column(String(64), unique=True)
    login_generation = Column(String(64))
    photo = deferred(Column(LargeBinary))


class Details(BaseModel):
    model_config = ConfigDict(extra='forbid', str_strip_whitespace=True)
    version: int = Field(ge=0, le=2**52, strict=True)
    display_name: str = Field(max_length=100)
    address: str = Field(max_length=300)
    birth_date: date | None

    @field_validator('display_name', 'address')
    @classmethod
    def printable(cls, value, info):
        if info.field_name == 'address':
            value = value.replace('\r\n', '\n')
        if not (value.replace('\n', '') if info.field_name == 'address' else value).isprintable():
            raise ValueError('Invalid text')
        return value

    @field_validator('birth_date')
    @classmethod
    def valid_date(cls, value):
        if value and not date(1900, 1, 1) <= value <= ict_today():
            raise ValueError('Invalid birth date')
        return value


def identity(claims):
    if claims['kind'] == 'staff':
        return 'employee:' + claims['sub']
    return 'patient:' + claims['phone']


def vault(key):
    # Bind ciphertext to this account; never reuse the MFA enrollment key.
    return Fernet(base64.urlsafe_b64encode(bytes.fromhex(digest('profile-mail-v1', key))))


def view(db, claims):
    key = identity(claims)
    user = db.get(User, int(claims['sub'])) if claims['kind'] == 'staff' else None
    row = db.query(PersonalProfile, PersonalProfile.photo.isnot(None)).filter_by(owner=key).first()
    profile, has_photo = row or (PersonalProfile(version=0), False)
    email = None
    if profile.email_sealed:
        # Fail closed on key rotation; require a fresh enrollment.
        with suppress(InvalidToken):
            email = vault(key).decrypt(profile.email_sealed).decode()
    return dict(role=claims.get('role', 'patient'), employee_code=user.employee_code if user else None,
                account_name=user.name if user else None, display_name=profile.display_name or '',
                address=profile.address or '', birth_date=profile.birth_date, email=email,
                has_photo=has_photo, version=profile.version)


def mutate(db, claims, version, changes):
    if not 0 <= version < 2**52 or (not version and not any(v is not None for v in (changes or {}).values())):
        raise HTTPException(409, 'Reload your profile')
    key = identity(claims)
    uid = int(claims['sub']) if claims['kind'] == 'staff' else None
    query = db.query(PersonalProfile).filter_by(owner=key, version=version)
    # Random JS-safe revisions prevent a stale write after delete + recreation.
    try:
        if changes is None:
            changed = query.delete(synchronize_session=False)
        else:
            values = dict(changes, version=secrets.randbelow(2**52 - 1) + 1)
            if not version:
                db.add(PersonalProfile(owner=key, user_id=uid, **values))
                db.flush()
                changed = True
            else:
                changed = query.update(values, synchronize_session=False)
        if not changed:
            raise HTTPException(409, 'Reload your profile')
        if uid and (changes is None or 'email_sealed' in changes):
            db.query(staff_mfa.Challenge).filter_by(user_id=uid, used=0).update({'used': 1})
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, 'Profile changed or address unavailable') from None
    db.expire_all()
    return view(db, claims)


@router.get('/me')
def read(claims: dict = owner, db: Session = db_session):
    return view(db, claims)


@router.put('/me')
def update(payload: Details, claims: dict = owner, db: Session = db_session):
    return mutate(db, claims, payload.version, payload.model_dump(exclude={'version'}))


@router.delete('/me')
def delete(version: int, claims: dict = owner, db: Session = db_session):
    return mutate(db, claims, version, None)


@router.delete('/email')
def unlink(version: int, claims: dict = owner, db: Session = db_session):
    return mutate(db, claims, version, dict(email_sealed=None, staff_mailbox=None, login_generation=None))


@router.get('/photo')
def photo(claims: dict = owner, db: Session = db_session):
    data = db.query(PersonalProfile.photo).filter_by(owner=identity(claims)).scalar()
    if not data:
        raise HTTPException(404, 'No photo')
    return Response(content=data, media_type='image/jpeg')


@router.put('/photo')
def upload(version: int, claims: dict = owner, data: bytes = Depends(read_photo), db: Session = db_session):
    return mutate(db, claims, version, {'photo': data})


@router.delete('/photo')
def remove_photo(version: int, claims: dict = owner, db: Session = db_session):
    return mutate(db, claims, version, {'photo': None})
