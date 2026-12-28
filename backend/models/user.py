from sqlalchemy import DateTime, Boolean, CheckConstraint, Column, ForeignKey, Integer, String
from database import Base


class User(Base):
    __tablename__ = "users"
    # DB-4 additive check: role vocabulary is fixed by PORTAL_SEEDS /
    # PORTAL_ROLES in auth; a typo'd role would create an unusable login
    # that no token can ever match. New tables only (see patient.py note).
    __table_args__ = (
        CheckConstraint(
            "role IN ('admin','hospital','staff')", name="ck_users_role_vocab"
        ),
    )

    id = Column(Integer, primary_key=True, index=True)
    employee_code = Column(String, unique=True, index=True, nullable=False)
    pin_hash = Column(String, nullable=False)
    role = Column(String, nullable=False)  # admin | hospital | staff
    name = Column(String, nullable=False)
    department_id = Column(Integer, ForeignKey("departments.id"), nullable=True)
    # DB-DEEP2: NOT NULL for new DBs (backfill covers old DBs in ensure path).
    is_active = Column(Boolean, default=True, nullable=False)


class PortalAccess(Base):
    """Separate staff specialization keeps existing users.role constraints intact."""
    __tablename__ = "portal_access"
    user_id = Column(Integer, ForeignKey("users.id"), primary_key=True)
    reception = Column(Boolean, nullable=False, default=False)
    version = Column(Integer, nullable=False, default=0)


class AccessAudit(Base):
    __tablename__ = "access_audit"
    id = Column(Integer, primary_key=True)
    actor_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    target_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    action = Column(String, nullable=False)
    created_at = Column(DateTime, nullable=False)
