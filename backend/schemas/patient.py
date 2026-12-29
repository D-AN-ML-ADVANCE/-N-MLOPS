from pydantic import BaseModel, Field

from enum import Enum

from phone_numbers import PatientPhone


class Department(str, Enum):
    dental = "dental"
    cardiology = "cardiology"
    gastro = "gastro"
    orthopedics = "orthopedics"
    neurology = "neurology"
    general = "general"
    emergency = "emergency"
    surgery = "surgery"
    general_medicine = "general_medicine"
    icu = "icu"

class Priority(str, Enum):
    emergency = "emergency"
    elderly = "elderly"
    pregnant = "pregnant"
    follow_up = "follow_up"
    regular = "regular"

class PatientCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    age: int = Field(..., ge=1, le=120)
    phone: PatientPhone
    department: Department
    symptoms: str | None = Field(default=None, max_length=1000)
    priority: Priority | None = None


# Mirrors the PIN rules enforced by the login endpoint in main.py
# (StaffLoginRequest: ^[0-9]{4,8}$). Centralised here so any future
# user-creation schema reuses the same constraint instead of drifting.
class StaffPinMixin(BaseModel):
    pin: str = Field(..., pattern=r"^[0-9]{4,8}$")
