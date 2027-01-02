from sqlalchemy import Column, Index, Integer, String, Boolean, ForeignKey
from sqlalchemy.orm import relationship
from database import Base


class OPDSchedule(Base):
    __tablename__ = "opd_schedules"
    # main.py filters schedules by department_id (+ is_active) on the hot
    # OPD-status path; the prefix also serves department-only lookups.
    __table_args__ = (
        Index("ix_opd_schedules_department_active", "department_id", "is_active"),
    )

    id = Column(Integer, primary_key=True, index=True)
    department_id = Column(Integer, ForeignKey("departments.id"), nullable=False, index=True)
    doctor_id = Column(Integer, ForeignKey("doctors.id"), nullable=False, index=True)
    timing = Column(String, nullable=False)
    # DB-DEEP2: NOT NULL for new DBs (backfill covers old DBs in ensure path).
    is_active = Column(Boolean, default=True, nullable=False)

    department = relationship("Department", back_populates="schedules")
    doctor = relationship("Doctor", back_populates="schedules")
