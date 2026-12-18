from pydantic import BaseModel, ConfigDict, Field


class DoctorBase(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    specialization: str | None = Field(default=None, max_length=120)
    room_number: str = Field(..., min_length=1, max_length=30)
    is_available: bool = True
    department_id: int


class DoctorCreate(DoctorBase):
    pass


class DoctorOut(DoctorBase):
    id: int
    model_config = ConfigDict(from_attributes=True)
