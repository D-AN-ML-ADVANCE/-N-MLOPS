from sqlalchemy import Column, Integer, String, Boolean, ForeignKey
from sqlalchemy.orm import relationship
from database import Base


class Doctor(Base):
    __tablename__ = "doctors"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    specialization = Column(String, nullable=True)
    room_number = Column(String, nullable=False, index=True)
    # DB-DEEP2: NOT NULL for new DBs (backfill covers old DBs in ensure path).
    is_available = Column(Boolean, default=True, nullable=False, index=True)
    availability_version = Column(Integer, default=0, server_default="0", nullable=False)
    # Queried by department in main.py (department_id == / .in_(...)).
    department_id = Column(Integer, ForeignKey("departments.id"), nullable=False, index=True)

    department = relationship("Department", back_populates="doctors")
    schedules = relationship("OPDSchedule", back_populates="doctor")
