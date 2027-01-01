import unicodedata
from typing import Annotated, Literal
from fastapi import HTTPException
from pydantic import BaseModel, Field, StrictBool

from enum import Enum

from phone_numbers import PatientPhone, email_only
from pydantic import model_validator


class Department(str, Enum):
    dental = "dental"
    cardiology = "cardiology"
    gastro = "gastro"
    orthopedics = "orthopedics"
    neurology = "neurology"
    general = "general"


class Priority(str, Enum):
    emergency = "emergency"
    elderly = "elderly"
    pregnant = "pregnant"
    follow_up = "follow_up"
    regular = "regular"

def member_name(name: str) -> str:
    return unicodedata.normalize("NFC", " ".join(name.split()).casefold())


def check_family_intake(visits, name: str, age: int, additional_member: bool):
    normalized = member_name(name)
    for visit in visits:
        if member_name(visit.name) == normalized:
            detail = {"message": f"You already have token #{visit.token_number} for {visit.department} ({visit.status})."}
            if visit.age == age and not additional_member:
                detail["patient_id"] = visit.id
            raise HTTPException(409, detail)
    if len(visits) >= 5:
        raise HTTPException(409, {"message": "This number already has five active visits today."})
    if visits and not additional_member:
        raise HTTPException(409, {"message": "Confirm registration of an additional family member."})


class PatientCreate(BaseModel):
    additional_member: StrictBool = False
    name: str = Field(..., min_length=1, max_length=120)
    age: int = Field(..., ge=1, le=120)
    phone: PatientPhone | Annotated[str, Field(pattern=r"^em_[a-f0-9]{64}$")] | None = None

    @model_validator(mode="after")
    def legacy_owner(self):
        if not email_only() and (not self.phone or self.phone.startswith("em_")):
            raise ValueError("Missing or invalid mobile number")
        return self
    department: Department
    symptoms: str | None = Field(default=None, max_length=1000)
    priority: Literal["regular"] | None = None


class PriorityUpdate(BaseModel):
    model_config = {"extra": "forbid"}

    priority: Priority
    expected_priority: Priority


# Mirrors the PIN rules enforced by the login endpoint in main.py
# (StaffLoginRequest: ^[0-9]{4,8}$). Centralised here so any future
# user-creation schema reuses the same constraint instead of drifting.
class StaffPinMixin(BaseModel):
    pin: str = Field(..., pattern=r"^[0-9]{4,8}$")
